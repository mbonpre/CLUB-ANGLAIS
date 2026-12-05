from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.exercise import Exercise, ExerciseSubmission, utcnow
from app.models.section import Section
from app.models.user import User, UserRole
from app.schemas.exercise import (
    ExerciseAdminDetail, ExerciseAdminItem, ExerciseCreate, ExerciseForMember,
    MissingMember, SubmissionAdmin, TextSubmission, iso_utc,
)
from app.services.auth_utils import get_current_user

router = APIRouter(prefix="/exercises", tags=["Exercices"])

# Qui est tenu de rendre les exercices de sa section
PARTICIPANT_ROLES = [UserRole.MEMBER]

MAX_AUDIO_BYTES = 5 * 1024 * 1024
MAX_TEXT_CHARS = 10000
VALID_TYPES = ("text", "audio")


# ---------- Outils ----------

def _require_admin(u: User):
    if u.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Réservé aux Admins.")


def _forced_section(u: User) -> Optional[str]:
    """None pour un Super Admin (toutes les sections), sinon la section de l'Admin."""
    if u.is_super_admin:
        return None
    if u.section is None:
        raise HTTPException(status_code=403, detail="Aucune section n'est attribuée à votre compte Admin.")
    return u.section.value


def _can_manage(u: User, ex: Exercise) -> bool:
    return u.role == UserRole.ADMIN and (
        u.is_super_admin or (u.section is not None and u.section.value == ex.section)
    )


def _to_naive_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt
    return dt.astimezone(timezone.utc).replace(tzinfo=None)


def _participants(db: Session, ex: Exercise):
    return db.query(User).filter(
        User.section == Section(ex.section),
        User.role.in_(PARTICIPANT_ROLES),
        User.is_active == True,  # noqa: E712
    )


def _admin_item(db: Session, ex: Exercise) -> ExerciseAdminItem:
    expected = _participants(db, ex).count()
    submitted = db.query(ExerciseSubmission).filter(ExerciseSubmission.exercise_id == ex.id).count()
    return ExerciseAdminItem(
        id=ex.id, title=ex.title, instructions=ex.instructions, response_type=ex.response_type,
        section=ex.section, deadline=ex.deadline, created_at=ex.created_at,
        created_by_name=ex.author.full_name if ex.author else None,
        is_open=utcnow() < ex.deadline,
        submitted_count=submitted, expected_count=expected,
    )


def _member_item(ex: Exercise, sub: Optional[ExerciseSubmission]) -> ExerciseForMember:
    return ExerciseForMember(
        id=ex.id, title=ex.title, instructions=ex.instructions, response_type=ex.response_type,
        section=ex.section, deadline=ex.deadline, created_at=ex.created_at,
        is_open=utcnow() < ex.deadline,
        submitted=sub is not None,
        submitted_at=sub.submitted_at if sub else None,
        my_text=sub.text_content if sub else None,
        has_audio=bool(sub and sub.audio_mime),
    )


def _get_open_exercise_for_member(db: Session, exercise_id: int, user: User, expected_type: str) -> Exercise:
    ex = db.query(Exercise).filter(Exercise.id == exercise_id).first()
    if not ex:
        raise HTTPException(status_code=404, detail="Exercice introuvable.")
    if user.role not in PARTICIPANT_ROLES:
        raise HTTPException(status_code=403, detail="Seuls les membres peuvent rendre un exercice.")
    if user.section is None or user.section.value != ex.section:
        raise HTTPException(status_code=403, detail="Cet exercice ne concerne pas ta section.")
    if utcnow() >= ex.deadline:
        raise HTTPException(status_code=400, detail="La date limite est dépassée : cet exercice n'est plus accepté.")
    if ex.response_type != expected_type:
        attendu = "un texte" if ex.response_type == "text" else "un enregistrement audio"
        raise HTTPException(status_code=400, detail=f"Cet exercice attend {attendu}.")
    return ex


def _upsert_submission(db: Session, exercise_id: int, user_id: int) -> ExerciseSubmission:
    sub = db.query(ExerciseSubmission).filter(
        ExerciseSubmission.exercise_id == exercise_id,
        ExerciseSubmission.user_id == user_id,
    ).first()
    if sub is None:
        sub = ExerciseSubmission(exercise_id=exercise_id, user_id=user_id)
        db.add(sub)
    return sub


def _commit(db: Session):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Un envoi est déjà en cours, réessaie dans un instant.")


# ---------- Admin : créer / lister ----------

@router.post("/", response_model=ExerciseAdminItem, status_code=201)
def create_exercise(
    data: ExerciseCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)
    section_value = _forced_section(current_user) or (data.section or "")
    if section_value not in [s.value for s in Section]:
        raise HTTPException(status_code=400, detail="Section invalide ou manquante.")

    title = data.title.strip()
    instructions = data.instructions.strip()
    if not title or not instructions:
        raise HTTPException(status_code=400, detail="Le titre et la consigne sont obligatoires.")
    if len(title) > 200 or len(instructions) > 5000:
        raise HTTPException(status_code=400, detail="Titre (200 caractères max) ou consigne (5000 max) trop long.")
    if data.response_type not in VALID_TYPES:
        raise HTTPException(status_code=400, detail="Le type de réponse doit être 'text' ou 'audio'.")

    deadline = _to_naive_utc(data.deadline)
    if deadline <= utcnow():
        raise HTTPException(status_code=400, detail="La date limite doit être dans le futur.")

    ex = Exercise(
        title=title, instructions=instructions, response_type=data.response_type,
        section=section_value, deadline=deadline, created_by=current_user.id,
    )
    db.add(ex)
    db.commit()
    db.refresh(ex)
    return _admin_item(db, ex)


@router.get("/", response_model=List[ExerciseAdminItem])
def list_exercises(
    section: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)
    forced = _forced_section(current_user)
    query = db.query(Exercise)
    if forced:
        query = query.filter(Exercise.section == forced)
    elif section:
        query = query.filter(Exercise.section == section)
    exercises = query.order_by(Exercise.created_at.desc()).limit(100).all()
    return [_admin_item(db, e) for e in exercises]


# ---------- Membre : voir et rendre (déclaré AVANT /{exercise_id}) ----------

@router.get("/mine", response_model=List[ExerciseForMember])
def my_exercises(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.section is None:
        return []
    exercises = (
        db.query(Exercise)
        .filter(Exercise.section == current_user.section.value)
        .order_by(Exercise.created_at.desc())
        .limit(50)
        .all()
    )
    if not exercises:
        return []
    subs = db.query(ExerciseSubmission).filter(
        ExerciseSubmission.user_id == current_user.id,
        ExerciseSubmission.exercise_id.in_([e.id for e in exercises]),
    ).all()
    by_exercise = {s.exercise_id: s for s in subs}
    items = [_member_item(e, by_exercise.get(e.id)) for e in exercises]
    open_items = sorted([i for i in items if i.is_open], key=lambda i: i.deadline)
    closed_items = [i for i in items if not i.is_open]
    return open_items + closed_items


@router.post("/{exercise_id}/submit-text")
def submit_text(
    exercise_id: int,
    data: TextSubmission,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ex = _get_open_exercise_for_member(db, exercise_id, current_user, "text")
    text = data.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Ton texte est vide.")
    if len(text) > MAX_TEXT_CHARS:
        raise HTTPException(status_code=400, detail=f"Ton texte est trop long ({MAX_TEXT_CHARS} caractères max).")

    now = utcnow()
    sub = _upsert_submission(db, ex.id, current_user.id)
    sub.text_content = text
    sub.audio_data = None
    sub.audio_mime = None
    sub.submitted_at = now
    _commit(db)
    return {"message": "Ton exercice a bien été enregistré.", "submitted_at": iso_utc(now)}


@router.post("/{exercise_id}/submit-audio")
def submit_audio(
    exercise_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ex = _get_open_exercise_for_member(db, exercise_id, current_user, "audio")
    mime = (file.content_type or "").split(";")[0].strip().lower()
    if not mime.startswith("audio/"):
        raise HTTPException(status_code=400, detail="Le fichier doit être un enregistrement audio.")

    data = file.file.read(MAX_AUDIO_BYTES + 1)
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Enregistrement trop long ou trop lourd (5 Mo max).")
    if len(data) < 200:
        raise HTTPException(status_code=400, detail="Enregistrement vide, réessaie.")

    now = utcnow()
    sub = _upsert_submission(db, ex.id, current_user.id)
    sub.text_content = None
    sub.audio_data = data
    sub.audio_mime = mime
    sub.submitted_at = now
    _commit(db)
    return {"message": "Ton enregistrement a bien été envoyé.", "submitted_at": iso_utc(now)}


# ---------- Admin : consulter les rendus ----------

@router.get("/submissions/{submission_id}/audio")
def get_submission_audio(
    submission_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)
    sub = db.query(ExerciseSubmission).filter(ExerciseSubmission.id == submission_id).first()
    if not sub or not sub.audio_data:
        raise HTTPException(status_code=404, detail="Audio introuvable.")
    if not _can_manage(current_user, sub.exercise):
        raise HTTPException(status_code=403, detail="Cet exercice n'est pas dans votre section.")
    return Response(content=bytes(sub.audio_data), media_type=sub.audio_mime or "audio/webm")


@router.get("/{exercise_id}", response_model=ExerciseAdminDetail)
def exercise_detail(
    exercise_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)
    ex = db.query(Exercise).filter(Exercise.id == exercise_id).first()
    if not ex:
        raise HTTPException(status_code=404, detail="Exercice introuvable.")
    if not _can_manage(current_user, ex):
        raise HTTPException(status_code=403, detail="Cet exercice n'est pas dans votre section.")

    subs = (
        db.query(ExerciseSubmission)
        .options(joinedload(ExerciseSubmission.user))
        .filter(ExerciseSubmission.exercise_id == ex.id)
        .order_by(ExerciseSubmission.submitted_at.asc())
        .all()
    )
    submitted_ids = {s.user_id for s in subs}
    participants = _participants(db, ex).order_by(User.full_name).all()

    return ExerciseAdminDetail(
        exercise=_admin_item(db, ex),
        submissions=[
            SubmissionAdmin(
                id=s.id, user_id=s.user_id, full_name=s.user.full_name, email=s.user.email,
                text_content=s.text_content, has_audio=bool(s.audio_mime), submitted_at=s.submitted_at,
            )
            for s in subs
        ],
        missing=[
            MissingMember(user_id=u.id, full_name=u.full_name, email=u.email)
            for u in participants if u.id not in submitted_ids
        ],
    )


@router.delete("/{exercise_id}")
def delete_exercise(
    exercise_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)
    ex = db.query(Exercise).filter(Exercise.id == exercise_id).first()
    if not ex:
        raise HTTPException(status_code=404, detail="Exercice introuvable.")
    if not _can_manage(current_user, ex):
        raise HTTPException(status_code=403, detail="Cet exercice n'est pas dans votre section.")
    db.delete(ex)
    db.commit()
    return {"message": "Exercice supprimé."}