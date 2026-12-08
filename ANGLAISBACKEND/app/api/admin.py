from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.level_history import LevelHistory
from app.models.section import Section
from app.models.section_history import SectionHistory
from app.models.user import User, UserRole
from app.services.auth_utils import get_current_user
from app.services.email_service import validate_deliverable_email

router = APIRouter(prefix="/admin", tags=["Administration"])

VALID_LEVELS = {"A1", "A2", "B1", "B2", "C1", "C2"}


def _require_admin_or_cm(current_user: User):
    if current_user.role not in [UserRole.ADMIN, UserRole.COMMUNITY_MANAGER]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Réservé aux Admins et Community Managers.",
        )


def _can_manage_user(actor: User, target: User) -> bool:
    """Super Admin : tout le monde. Admin / CM : membres non-Admin de sa propre section."""
    if actor.is_super_admin:
        return True
    if target.is_super_admin or target.role == UserRole.ADMIN:
        return False
    return actor.section is not None and target.section == actor.section


def _get_manageable_user(db: Session, user_id: int, actor: User) -> User:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Membre introuvable.")
    if not _can_manage_user(actor, user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Vous ne pouvez gérer que les membres de votre section.",
        )
    return user


class LevelUpdate(BaseModel):
    english_level: str


@router.patch("/users/{user_id}/level")
def update_member_level(
    user_id: int,
    data: LevelUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin_or_cm(current_user)

    normalized_level = (data.english_level or "").strip().upper()
    if normalized_level not in VALID_LEVELS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Niveau invalide (A1 à C2 attendu).",
        )

    user = _get_manageable_user(db, user_id, current_user)

    old_level = user.english_level
    has_history = db.query(LevelHistory.id).filter(LevelHistory.user_id == user.id).first() is not None
    user.english_level = normalized_level

    if old_level != normalized_level or not has_history:
        db.add(
            LevelHistory(
                user_id=user.id,
                previous_level=old_level or "UNSET",
                new_level=normalized_level,
            )
        )

    db.commit()
    db.refresh(user)
    return {
        "message": f"Niveau de {user.full_name} mis à jour : {user.english_level}",
        "user_id": user.id,
        "english_level": user.english_level,
    }


class UserEmailUpdate(BaseModel):
    email: str


@router.patch("/users/{user_id}/email")
def update_user_email(
    user_id: int,
    data: UserEmailUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin_or_cm(current_user)
    user = _get_manageable_user(db, user_id, current_user)

    try:
        clean_email = validate_deliverable_email(data.email)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    existing = db.query(User).filter(User.email == clean_email, User.id != user.id).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cette adresse e-mail est déjà utilisée par un autre compte.",
        )

    user.email = clean_email
    db.commit()
    db.refresh(user)
    return {
        "message": f"E-mail de {user.full_name} mis à jour.",
        "user_id": user.id,
        "email": user.email,
    }


@router.patch("/users/{user_id}/toggle-active")
def toggle_member_active(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin_or_cm(current_user)

    if user_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vous ne pouvez pas désactiver votre propre compte.",
        )

    user = _get_manageable_user(db, user_id, current_user)

    user.is_active = not user.is_active
    db.commit()
    db.refresh(user)
    return {
        "message": f"{user.full_name} est maintenant {'actif' if user.is_active else 'désactivé'}.",
        "is_active": user.is_active,
    }


class SectionUpdate(BaseModel):
    section: str


@router.patch("/users/{user_id}/section")
def update_user_section(
    user_id: int,
    data: SectionUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not current_user.is_super_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Seul le Super Admin peut changer la section d'un utilisateur.",
        )

    normalized_section = (data.section or "").strip()
    if normalized_section not in [s.value for s in Section]:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Section invalide.")

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Utilisateur introuvable.")

    previous_section = user.section.value if user.section else None
    if previous_section == normalized_section:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cet utilisateur est déjà dans cette section.",
        )

    user.section = Section(normalized_section)
    db.add(
        SectionHistory(
            user_id=user.id,
            changed_by_id=current_user.id,
            previous_section=previous_section,
            new_section=normalized_section,
        )
    )
    db.commit()
    db.refresh(user)
    return {
        "message": f"{user.full_name} est maintenant dans la section {user.section.value}.",
        "user_id": user.id,
        "section": user.section.value,
    }


@router.delete("/users/{user_id}")
def delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not current_user.is_super_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Seul le Super Admin peut supprimer un compte.",
        )
    if user_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vous ne pouvez pas supprimer votre propre compte.",
        )

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Utilisateur introuvable.")

    full_name = user.full_name
    try:
        db.delete(user)
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Impossible de supprimer {full_name} : il a des données liées "
                "(publications, messages...). Bannissez-le plutôt si vous ne pouvez pas le supprimer."
            ),
        )
    return {"message": f"{full_name} a été supprimé définitivement."}