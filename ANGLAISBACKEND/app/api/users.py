import traceback

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import jwt
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User, UserRole
from app.schemas.user import ProfileImageUpdate, ProfileUpdate, UserResponse
from app.services.auth_utils import ALGORITHM, SECRET_KEY, get_current_user
from app.services.email_service import validate_deliverable_email

router = APIRouter(prefix="/users", tags=["Gestion du Profil & Annuaire"])

# Même schéma OAuth2 que get_current_user, mais sans erreur si aucun token n'est fourni
# (l'annuaire reste consultable par les visiteurs non connectés).
optional_oauth2 = OAuth2PasswordBearer(tokenUrl="auth/login", auto_error=False)


def get_optional_user(
    token: str | None = Depends(optional_oauth2),
    db: Session = Depends(get_db),
) -> User | None:
    if not token:
        return None
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("sub")
        if user_id is None:
            return None
        user = db.query(User).filter(User.id == int(user_id)).first()
    except Exception:
        return None
    if user is None or not user.is_active:
        return None
    return user


@router.get("/me", response_model=UserResponse)
def read_user_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.put("/me", response_model=UserResponse)
def update_user_me(
    profile_data: ProfileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if profile_data.full_name is not None:
        cleaned_name = profile_data.full_name.strip()
        if not cleaned_name:
            raise HTTPException(status_code=400, detail="Le nom ne peut pas être vide.")
        if any(char.isdigit() for char in cleaned_name):
            raise HTTPException(status_code=400, detail="Le nom ne doit pas contenir de chiffres.")
        current_user.full_name = cleaned_name
    if profile_data.bio is not None:
        current_user.bio = profile_data.bio
    if profile_data.skills is not None:
        current_user.skills = profile_data.skills
    db.commit()
    db.refresh(current_user)
    return current_user


class EmailUpdate(BaseModel):
    email: str


@router.patch("/me/email", response_model=UserResponse)
def update_my_email(
    data: EmailUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        clean_email = validate_deliverable_email(data.email)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    if clean_email == current_user.email:
        return current_user

    existing = (
        db.query(User).filter(User.email == clean_email, User.id != current_user.id).first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cette adresse e-mail est déjà utilisée par un autre compte.",
        )

    current_user.email = clean_email
    db.commit()
    db.refresh(current_user)
    return current_user


@router.patch("/me/profile-image", response_model=UserResponse)
def update_profile_image(
    data: ProfileImageUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    current_user.profile_image = data.profile_image
    db.commit()
    db.refresh(current_user)
    return current_user


def _enum_value(v):
    return v.value if hasattr(v, "value") else v


# Annuaire des membres — l'email n'est renvoyé qu'au staff (Admin / Community Manager).
# Le staff voit aussi les comptes désactivés (pour pouvoir les réactiver).
@router.get("/")
def get_all_users(
    db: Session = Depends(get_db),
    viewer: User | None = Depends(get_optional_user),
):
    try:
        is_staff = viewer is not None and viewer.role in [
            UserRole.ADMIN,
            UserRole.COMMUNITY_MANAGER,
        ]
        query = db.query(User)
        if not is_staff:
            query = query.filter(User.is_active == True)  # noqa: E712
        users = query.all()

        result = []
        for u in users:
            item = {
                "id": u.id,
                "full_name": u.full_name,
                "english_level": u.english_level,
                "profile_image": u.profile_image,
                "role": _enum_value(u.role),
                "section": _enum_value(u.section) if u.section is not None else None,
                "is_active": u.is_active,
                "bio": u.bio,
                "skills": u.skills,
            }
            if is_staff:
                item["email"] = u.email
            result.append(item)
        return result
    except Exception as exc:
        db.rollback()
        print("GET /users/ ERROR:", repr(exc), flush=True)
        traceback.print_exc()
        raise
class RoleUpdate(BaseModel):
    role: str


def _require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != UserRole.ADMIN and not getattr(current_user, "is_super_admin", False):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Action réservée aux administrateurs.",
        )
    return current_user


@router.patch("/{user_id}/role")
def update_user_role(
    user_id: int,
    data: RoleUpdate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(_require_admin),
):
    normalized = data.role.strip().upper()
    allowed_roles = {r.value.upper(): r for r in UserRole}

    if normalized not in allowed_roles:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Rôle invalide. Rôles disponibles : {', '.join(allowed_roles.keys())}",
        )

    new_role = allowed_roles[normalized]

    if admin_user.id == user_id and new_role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tu ne peux pas retirer ton propre rôle d'administrateur.",
        )

    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Utilisateur introuvable.",
        )

    target_user.role = new_role
    db.commit()
    db.refresh(target_user)

    return {
        "id": target_user.id,
        "full_name": target_user.full_name,
        "email": target_user.email,
        "role": _enum_value(target_user.role),
    }