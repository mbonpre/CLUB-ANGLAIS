import json
import os
import re
from datetime import datetime, timedelta
from typing import List, Optional

import httpx
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.assessment_question import AssessmentQuestion
from app.models.level_assessment import LevelAssessment
from app.models.level_history import LevelHistory
from app.models.section import Section
from app.models.user import User, UserRole
from app.schemas.level_assessment import (
    AssessmentResult,
    PendingAssessmentResponse,
    QuestionAdmin,
    QuestionCreate,
    QuestionPublic,
    QuestionUpdate,
    SubmitAnswers,
    ValidateAssessment,
)
from app.services.auth_utils import get_current_user

router = APIRouter(prefix="/assessment", tags=["Évaluation de niveau"])
LEVEL_ORDER = ["A1", "A2", "B1", "B2", "C1", "C2"]
DEFAULT_TEST_URL = "https://getnivelo.com"
RETAKE_COOLDOWN_DAYS = 30

OCR_SPACE_API_KEY = os.getenv("OCR_SPACE_API_KEY", "helloworld")
OCR_SPACE_URL = "https://api.ocr.space/parse/image"

# Normalise les résultats hybrides (ex: "A2-B1" -> "A2" selon "Most likely: A2")
LEVEL_ALIASES = {
    "A1-A2": "A2",
    "A2-B1": "A2",
    "B1-B2": "B1",
    "B2-C1": "B2",
    "C1-C2": "C1",
}


class SetLevelRequest(BaseModel):
    level: str
    source: Optional[str] = "external_link"


def _require_admin_or_cm(u: User):
    if u.role not in [UserRole.ADMIN, UserRole.COMMUNITY_MANAGER]:
        raise HTTPException(status_code=403, detail="Réservé aux Admins et Community Managers.")


def _section_scoped(u: User) -> bool:
    """True si cet utilisateur doit être limité à sa propre section (Admin non-super-admin)."""
    return u.role == UserRole.ADMIN and not u.is_super_admin and u.section is not None


def _score_to_level(score: int, total: int) -> str:
    if total == 0:
        return "A1"
    ratio = score / total
    if ratio < 0.20:
        return "A1"
    if ratio < 0.35:
        return "A2"
    if ratio < 0.55:
        return "B1"
    if ratio < 0.70:
        return "B2"
    if ratio < 0.90:
        return "C1"
    return "C2"


def _normalize_level(raw_value: str) -> str:
    """Extrait et normalise un niveau CEFR (y compris 'A2-B1' ou 'Most likely: A2')."""
    if not raw_value:
        raise HTTPException(status_code=400, detail="Niveau invalide (A1 à C2).")

    cleaned = raw_value.strip().upper()

    # Priorité à une mention explicite 'MOST LIKELY: XX' si présente dans le texte ou l'OCR
    likely_match = re.search(r"MOST\s+LIKELY\s*[:\-]?\s*(A1|A2|B1|B2|C1|C2)", cleaned)
    if likely_match:
        return likely_match.group(1)

    normalized_pair = cleaned.replace("/", "-")
    pair_match = re.search(r"\b(A1|A2|B1|B2|C1|C2)\s*-\s*(A1|A2|B1|B2|C1|C2)\b", normalized_pair)
    if pair_match:
        pair_key = f"{pair_match[1]}-{pair_match[2]}"
        if pair_key in LEVEL_ALIASES:
            return LEVEL_ALIASES[pair_key]
        return pair_match[1]

    if normalized_pair in LEVEL_ALIASES:
        return LEVEL_ALIASES[normalized_pair]

    single_match = re.search(r"\b(A1|A2|B1|B2|C1|C2)\b", cleaned)
    if single_match:
        return single_match.group(1)

    raise HTTPException(status_code=400, detail="Niveau invalide (A1 à C2).")


def _get_last_level_record(db: Session, user_id: int) -> Optional[LevelHistory]:
    """Récupère le dernier enregistrement d'historique de niveau de l'utilisateur."""
    return (
        db.query(LevelHistory)
        .filter(LevelHistory.user_id == user_id)
        .order_by(LevelHistory.changed_at.desc(), LevelHistory.id.desc())
        .first()
    )


def _get_lock_status(db: Session, user_id: int, cooldown_days: int = RETAKE_COOLDOWN_DAYS) -> dict:
    """Calcule si le niveau est verrouillé pour la période mensuelle (30 jours)."""
    last_record = _get_last_level_record(db, user_id)
    if not last_record:
        return {
            "is_locked": False,
            "last_recorded_at": None,
            "next_allowed_at": None,
            "cooldown_days": cooldown_days,
        }

    recorded_at = last_record.changed_at
    if recorded_at is None:
        return {
            "is_locked": True,
            "last_recorded_at": None,
            "next_allowed_at": None,
            "cooldown_days": cooldown_days,
        }

    next_allowed_at = recorded_at + timedelta(days=cooldown_days)
    now = datetime.now(recorded_at.tzinfo) if getattr(recorded_at, "tzinfo", None) else datetime.now()
    is_locked = now < next_allowed_at

    return {
        "is_locked": is_locked,
        "last_recorded_at": recorded_at.isoformat(),
        "next_allowed_at": next_allowed_at.isoformat(),
        "cooldown_days": cooldown_days,
    }


def _has_recorded_level(db: Session, user_id: int) -> bool:
    """Indique si l'utilisateur est actuellement dans sa période de verrouillage mensuel."""
    return _get_lock_status(db, user_id)["is_locked"]


def _enforce_monthly_retake_rule(db: Session, user: User):
    """Bloque la mise à jour si le membre a déjà validé son niveau depuis moins de 30 jours."""
    is_privileged = user.role in [UserRole.ADMIN, UserRole.COMMUNITY_MANAGER]
    if is_privileged:
        return

    lock_status = _get_lock_status(db, user.id, RETAKE_COOLDOWN_DAYS)
    if lock_status["is_locked"]:
        next_date_str = ""
        if lock_status["next_allowed_at"]:
            try:
                dt = datetime.fromisoformat(lock_status["next_allowed_at"])
                next_date_str = f" à partir du {dt.strftime('%d/%m/%Y à %H:%M')}"
            except ValueError:
                next_date_str = ""
        raise HTTPException(
            status_code=403,
            detail=(
                f"Ton niveau est verrouillé pour {RETAKE_COOLDOWN_DAYS} jours après ton dernier test. "
                f"Tu pourras repasser le test{next_date_str}."
            ),
        )


def _apply_user_level(db: Session, user: User, new_level: str, force_record: bool = False) -> bool:
    """Met à jour le niveau du membre et trace l'historique (y compris si force_record=True)."""
    normalized = _normalize_level(new_level)
    if normalized not in LEVEL_ORDER:
        raise HTTPException(status_code=400, detail="Niveau invalide (A1 à C2).")

    previous = user.english_level
    changed = previous != normalized

    if changed or force_record:
        db.add(
            LevelHistory(
                user_id=user.id,
                previous_level=previous or "UNSET",
                new_level=normalized,
            )
        )

    user.english_level = normalized
    return changed


async def _extract_text_from_image_bytes(image_bytes: bytes, filename: str, content_type: str) -> str:
    """Extrait le texte d'une capture d'écran via l'API externe OCR.space."""
    api_key = os.getenv("OCR_SPACE_API_KEY", OCR_SPACE_API_KEY).strip() or "helloworld"
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                OCR_SPACE_URL,
                data={
                    "apikey": api_key,
                    "language": "eng",
                    "isOverlayRequired": "false",
                },
                files={
                    "file": (filename or "screenshot.png", image_bytes, content_type or "image/png"),
                },
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Impossible de contacter le service OCR externe.") from exc

    if response.status_code != 200:
        raise HTTPException(status_code=502, detail="Erreur HTTP retournée par le service OCR externe.")

    payload = response.json()
    if payload.get("IsErroredOnProcessing"):
        errors = payload.get("ErrorMessage") or ["Erreur lors de l'analyse OCR."]
        msg = ", ".join(errors) if isinstance(errors, list) else str(errors)
        raise HTTPException(status_code=422, detail=f"OCR : {msg}")

    parsed_results = payload.get("ParsedResults") or []
    return "\n".join(item.get("ParsedText", "").strip() for item in parsed_results).strip()


def _level_update_payload(
    db: Session,
    user: User,
    changed: bool,
    message: str,
    detected_level: Optional[str] = None,
) -> dict:
    lock_info = _get_lock_status(db, user.id, RETAKE_COOLDOWN_DAYS)
    payload = {
        "message": message,
        "changed": changed,
        "is_locked": lock_info["is_locked"],
        "next_allowed_at": lock_info["next_allowed_at"],
        "cooldown_days": lock_info["cooldown_days"],
        "english_level": user.english_level,
        "section": user.section.value if user.section else None,
        "user": {
            "id": user.id,
            "full_name": user.full_name,
            "english_level": user.english_level,
            "section": user.section.value if user.section else None,
        },
    }
    if detected_level:
        payload["detected_level"] = detected_level
    return payload


# --- Lien externe, capture d'écran OCR & mise à jour automatique du niveau (membre) ---

@router.get("/config")
def get_assessment_config(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    test_url = os.getenv("LEVEL_TEST_URL", DEFAULT_TEST_URL).strip() or DEFAULT_TEST_URL
    lock_info = _get_lock_status(db, current_user.id, RETAKE_COOLDOWN_DAYS)
    return {
        "test_url": test_url,
        "levels": LEVEL_ORDER,
        "current_level": current_user.english_level or "A1",
        "is_locked": lock_info["is_locked"],
        "last_recorded_at": lock_info["last_recorded_at"],
        "next_allowed_at": lock_info["next_allowed_at"],
        "cooldown_days": lock_info["cooldown_days"],
    }


@router.post("/set-level")
def set_user_level(
    data: SetLevelRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Applique le niveau obtenu après le test externe puis le verrouille pour 30 jours."""
    _enforce_monthly_retake_rule(db, current_user)

    changed = _apply_user_level(db, current_user, data.level, force_record=True)
    db.commit()
    db.refresh(current_user)

    msg = (
        f"Niveau détecté et verrouillé pour {RETAKE_COOLDOWN_DAYS} jours."
        if changed
        else f"Niveau confirmé et verrouillé pour {RETAKE_COOLDOWN_DAYS} jours."
    )
    return _level_update_payload(db, current_user, changed, msg)


@router.post("/upload-screenshot")
async def upload_nivelo_screenshot(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Analyse une capture d'écran Nivelo via OCR externe, met à jour le niveau et ne stocke pas l'image."""
    _enforce_monthly_retake_rule(db, current_user)

    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Veuillez envoyer une image valide (PNG, JPG, WEBP).")

    try:
        content = await file.read()
        if not content:
            raise HTTPException(status_code=400, detail="L'image envoyée est vide.")

        extracted_text = await _extract_text_from_image_bytes(
            image_bytes=content,
            filename=file.filename or "screenshot.png",
            content_type=file.content_type,
        )
        detected_level = _normalize_level(extracted_text)

        changed = _apply_user_level(db, current_user, detected_level, force_record=True)
        db.commit()
        db.refresh(current_user)

        msg = (
            f"Capture lue, niveau mis à jour et verrouillé pour {RETAKE_COOLDOWN_DAYS} jours."
            if changed
            else f"Capture lue, niveau confirmé et verrouillé pour {RETAKE_COOLDOWN_DAYS} jours."
        )
        return _level_update_payload(db, current_user, changed, msg, detected_level=detected_level)
    finally:
        await file.close()


# --- Passage du test interne (conservé pour compatibilité) ---

@router.get("/questions", response_model=List[QuestionPublic])
def get_questions(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    questions = db.query(AssessmentQuestion).filter(
        AssessmentQuestion.is_active == True,
        AssessmentQuestion.section == current_user.section,
    ).all()
    return [QuestionPublic(id=q.id, text=q.text, options=json.loads(q.options)) for q in questions]


@router.post("/submit", response_model=AssessmentResult)
def submit_assessment(
    data: SubmitAnswers,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    questions = db.query(AssessmentQuestion).filter(
        AssessmentQuestion.is_active == True,
        AssessmentQuestion.section == current_user.section,
    ).all()
    if not questions:
        raise HTTPException(status_code=400, detail="Aucune question disponible pour le moment.")

    score = sum(1 for q in questions if data.answers.get(q.id) == q.correct_index)
    suggested = _score_to_level(score, len(questions))

    assessment = LevelAssessment(
        user_id=current_user.id, score=score, total_questions=len(questions), suggested_level=suggested,
    )
    db.add(assessment)
    db.commit()
    db.refresh(assessment)

    return AssessmentResult(
        id=assessment.id, score=score, total_questions=len(questions),
        suggested_level=suggested, is_validated=False, final_level=None,
    )


# --- Revue admin ---

@router.get("/pending", response_model=List[PendingAssessmentResponse])
def list_pending(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    _require_admin_or_cm(current_user)
    query = db.query(LevelAssessment).join(User, LevelAssessment.user_id == User.id).filter(
        LevelAssessment.is_validated == False
    )
    if _section_scoped(current_user):
        query = query.filter(User.section == current_user.section)
    return query.order_by(LevelAssessment.created_at.desc()).all()


@router.post("/{assessment_id}/validate")
def validate_assessment(
    assessment_id: int,
    data: ValidateAssessment,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin_or_cm(current_user)
    if data.final_level not in LEVEL_ORDER:
        raise HTTPException(status_code=400, detail="Niveau invalide.")

    assessment = db.query(LevelAssessment).filter(LevelAssessment.id == assessment_id).first()
    if not assessment:
        raise HTTPException(status_code=404, detail="Évaluation introuvable.")
    if assessment.is_validated:
        raise HTTPException(status_code=400, detail="Déjà traitée.")

    user = db.query(User).filter(User.id == assessment.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Membre introuvable.")

    if _section_scoped(current_user) and user.section != current_user.section:
        raise HTTPException(status_code=403, detail="Vous ne pouvez valider que les évaluations de votre section.")

    _apply_user_level(db, user, data.final_level, force_record=True)

    assessment.final_level = data.final_level
    assessment.is_validated = True
    assessment.reviewed_by = current_user.id
    assessment.reviewed_at = datetime.now()

    db.commit()
    return {"message": f"Niveau de {user.full_name} confirmé : {data.final_level}"}


# --- Gestion des questions (scopée par section) ---

@router.get("/admin/questions", response_model=List[QuestionAdmin])
def admin_list_questions(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    _require_admin_or_cm(current_user)
    query = db.query(AssessmentQuestion)
    if _section_scoped(current_user):
        query = query.filter(AssessmentQuestion.section == current_user.section)
    questions = query.order_by(AssessmentQuestion.id).all()
    return [
        QuestionAdmin(
            id=q.id, text=q.text, options=json.loads(q.options), correct_index=q.correct_index,
            level=q.level, is_active=q.is_active, section=q.section.value if q.section else None,
        ) for q in questions
    ]


@router.post("/admin/questions", response_model=QuestionAdmin, status_code=201)
def admin_create_question(data: QuestionCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    _require_admin_or_cm(current_user)
    if len(data.options) != 4:
        raise HTTPException(status_code=400, detail="Il faut exactement 4 options.")

    section_value = current_user.section.value if _section_scoped(current_user) else data.section
    if section_value not in [s.value for s in Section]:
        raise HTTPException(status_code=400, detail="Section invalide.")

    q = AssessmentQuestion(
        text=data.text, options=json.dumps(data.options), correct_index=data.correct_index,
        level=data.level, is_active=data.is_active, section=section_value,
    )
    db.add(q)
    db.commit()
    db.refresh(q)
    return QuestionAdmin(
        id=q.id, text=q.text, options=data.options, correct_index=q.correct_index,
        level=q.level, is_active=q.is_active, section=q.section.value if q.section else None,
    )


@router.put("/admin/questions/{question_id}", response_model=QuestionAdmin)
def admin_update_question(question_id: int, data: QuestionUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    _require_admin_or_cm(current_user)
    q = db.query(AssessmentQuestion).filter(AssessmentQuestion.id == question_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="Question introuvable.")
    if _section_scoped(current_user) and q.section != current_user.section:
        raise HTTPException(status_code=403, detail="Vous ne pouvez modifier que les questions de votre section.")
    if len(data.options) != 4:
        raise HTTPException(status_code=400, detail="Il faut exactement 4 options.")

    section_value = current_user.section.value if _section_scoped(current_user) else data.section
    q.text = data.text
    q.options = json.dumps(data.options)
    q.correct_index = data.correct_index
    q.level = data.level
    q.is_active = data.is_active
    q.section = section_value
    db.commit()
    return QuestionAdmin(
        id=q.id, text=q.text, options=data.options, correct_index=q.correct_index,
        level=q.level, is_active=q.is_active, section=q.section.value if q.section else None,
    )


@router.delete("/admin/questions/{question_id}")
def admin_delete_question(question_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    _require_admin_or_cm(current_user)
    q = db.query(AssessmentQuestion).filter(AssessmentQuestion.id == question_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="Question introuvable.")
    if _section_scoped(current_user) and q.section != current_user.section:
        raise HTTPException(status_code=403, detail="Vous ne pouvez supprimer que les questions de votre section.")
    db.delete(q)
    db.commit()
    return {"message": "Question supprimée."}