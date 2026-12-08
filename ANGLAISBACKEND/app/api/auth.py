from datetime import datetime
import secrets
from fastapi import APIRouter, Depends, HTTPException, status, Form
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr
from app.models.section import Section

from app.database import get_db
from app.models.user import User, UserRole
from app.services.auth_utils import (
    hash_password, verify_password, create_access_token, get_current_user
)
from app.services.email_service import send_new_password_email, validate_deliverable_email

router = APIRouter(prefix="/auth", tags=["Authentification"])


class UserRegister(BaseModel):
    full_name: str
    email: EmailStr
    password: str
    english_level: str = "B1"


class PasswordResetRequest(BaseModel):
    email: EmailStr
    new_password: str


class PasswordChangeRequest(BaseModel):
    current_password: str
    new_password: str


class ForgotPasswordRequest(BaseModel):
    email: str


class SuperAdminCreate(BaseModel):
    full_name: str
    email: EmailStr
    password: str


def _generate_temp_password(length: int = 12) -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#$%"
    return "".join(secrets.choice(alphabet) for _ in range(length))


def _can_reset_password(actor: User, target: User) -> bool:
    if actor.is_super_admin:
        return True
    if target.is_super_admin or target.role == UserRole.ADMIN:
        return False
    if actor.role == UserRole.ADMIN:
        return actor.section is not None and target.section == actor.section
    if actor.role == UserRole.COMMUNITY_MANAGER:
        return target.role == UserRole.MEMBER
    return False


@router.post("/forgot-password")
def forgot_password(data: ForgotPasswordRequest, db: Session = Depends(get_db)):
    try:
        normalized_email = validate_deliverable_email(data.email)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    user = db.query(User).filter(User.email == normalized_email).first()
    if user and user.is_active:
        new_password = _generate_temp_password(12)
        try:
            send_new_password_email(
                to_email=user.email,
                full_name=user.full_name,
                new_password=new_password,
            )
            user.hashed_password = hash_password(new_password)
            db.commit()
        except Exception as exc:
            db.rollback()
            print(f">>> ERREUR SMTP forgot_password : {type(exc).__name__}: {exc}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Erreur lors de l'envoi de l'e-mail. Réessaie plus tard.",
            ) from exc

    return {
        "message": (
            "Si cette adresse e-mail correspond à un compte actif, un nouveau mot de passe "
            "vient d'être envoyé par e-mail."
        )
    }


@router.post("/reset-password")
def reset_password(data: PasswordResetRequest, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if current_user.role not in [UserRole.ADMIN, UserRole.COMMUNITY_MANAGER]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Seuls les Admins et Community Managers peuvent réinitialiser un mot de passe.")
    if len(data.new_password) < 6:
        raise HTTPException(status_code=400, detail="Le mot de passe doit contenir au moins 6 caractères.")
    user = db.query(User).filter(User.email == data.email).first()
    if not user:
        raise HTTPException(status_code=404, detail="Aucun compte associé à cet e-mail.")
    if not _can_reset_password(current_user, user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Vous ne pouvez pas réinitialiser le mot de passe de ce compte.")
    user.hashed_password = hash_password(data.new_password)
    db.commit()
    return {"message": "Mot de passe réinitialisé avec succès."}


@router.post("/change-password")
def change_password(data: PasswordChangeRequest, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if not verify_password(data.current_password, current_user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Mot de passe actuel incorrect.")
    current_user.hashed_password = hash_password(data.new_password)
    db.commit()
    return {"message": "Mot de passe mis à jour avec succès."}


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(user_data: UserRegister, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if current_user.role not in [UserRole.ADMIN, UserRole.COMMUNITY_MANAGER]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Seuls les Admins et Community Managers peuvent créer un compte membre.")
    try:
        clean_email = validate_deliverable_email(user_data.email)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    if db.query(User).filter(User.email == clean_email).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Un utilisateur avec cet email existe déjà.")
    new_user = User(
        full_name=user_data.full_name, email=clean_email,
        hashed_password=hash_password(user_data.password),
        role=UserRole.MEMBER, english_level=user_data.english_level, is_active=True
    )
    db.add(new_user); db.commit(); db.refresh(new_user)
    return {"message": "Utilisateur créé avec succès", "user_id": new_user.id}


@router.post("/login")
def login(
    username: str = Form(...),
    password: str = Form(...),
    section: str = Form(...),
    db: Session = Depends(get_db),
):
    clean_username = username.strip().lower()
    user = db.query(User).filter(User.email == clean_username).first()
    if not user or not verify_password(password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Email ou mot de passe incorrect")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Ce compte a été suspendu par un administrateur.")

    if user.is_super_admin:
        if section not in [s.value for s in Section]:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Section invalide.")
        active_section = section
    else:
        if not user.section or section != user.section.value:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Section incorrecte. Vérifiez votre section actuelle ou contactez un administrateur si elle a changé.",
            )
        active_section = section

    user.last_login_at = datetime.now()
    db.commit()
    access_token = create_access_token(data={"sub": str(user.id), "active_section": active_section})
    return {"access_token": access_token, "token_type": "bearer", "active_section": active_section}


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    return {
        "id": current_user.id, "full_name": current_user.full_name, "email": current_user.email,
        "role": current_user.role, "english_level": current_user.english_level,
        "is_super_admin": current_user.is_super_admin,
        "section": current_user.section.value if current_user.section else None,
        "active_section": getattr(current_user, "active_section", None),
        "profile_image": current_user.profile_image,
    }


@router.put("/users/{user_id}/promote")
def promote_user(user_id: int, new_role: str, section: str = None, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    try:
        role = UserRole(new_role)
    except ValueError:
        raise HTTPException(status_code=400, detail="Rôle invalide.")

    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable.")

    if current_user.is_super_admin:
        if target.is_super_admin:
            raise HTTPException(status_code=403, detail="Le rôle d'un Super Admin ne peut pas être modifié ici.")
        if role == UserRole.ADMIN and (not section or section not in [s.value for s in Section]):
            raise HTTPException(status_code=400, detail="Une section valide est requise pour promouvoir un Admin.")
    elif current_user.role == UserRole.ADMIN:
        if role == UserRole.ADMIN:
            raise HTTPException(status_code=403, detail="Seul le Super Admin peut créer d'autres Admins.")
        if target.is_super_admin or target.role == UserRole.ADMIN:
            raise HTTPException(status_code=403, detail="Vous ne pouvez pas modifier un Admin.")
        if current_user.section is None or target.section != current_user.section:
            raise HTTPException(status_code=403, detail="Cet utilisateur n'est pas dans votre section.")
    elif current_user.role == UserRole.COMMUNITY_MANAGER:
        if role != UserRole.COMMUNITY_MANAGER or target.is_super_admin or target.role == UserRole.ADMIN:
            raise HTTPException(status_code=403, detail="Un Community Manager peut uniquement promouvoir un membre en Community Manager.")
    else:
        raise HTTPException(status_code=403, detail="Vous n'avez pas les droits pour promouvoir un utilisateur.")

    target.role = role
    if role == UserRole.ADMIN:
        target.section = Section(section)

    db.commit()
    db.refresh(target)
    return {
        "message": f"{target.full_name} promu {target.role}",
        "user_id": target.id, "new_role": target.role,
        "section": target.section.value if target.section else None,
    }


@router.post("/create-super-admin", status_code=status.HTTP_201_CREATED)
def create_super_admin(
    data: SuperAdminCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not current_user.is_super_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Seul un Super Admin peut créer un autre Super Admin.")

    try:
        clean_email = validate_deliverable_email(data.email)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    if db.query(User).filter(User.email == clean_email).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Un compte existe déjà avec cet email.")

    new_admin = User(
        full_name=data.full_name,
        email=clean_email,
        hashed_password=hash_password(data.password),
        role=UserRole.ADMIN,
        is_super_admin=True,
        english_level="C2",
        is_active=True,
    )
    db.add(new_admin)
    db.commit()
    db.refresh(new_admin)
    return {"message": f"{new_admin.full_name} est maintenant Super Admin.", "user_id": new_admin.id}