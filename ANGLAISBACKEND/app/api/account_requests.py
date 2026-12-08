from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime

from app.database import get_db
from app.models.account_request import AccountRequest, RequestStatus
from app.models.user import User, UserRole
from app.models.section import Section
from app.schemas.account_request import AccountRequestCreate, AccountRequestResponse
from app.services.auth_utils import get_current_user, hash_password
from app.services.email_service import validate_deliverable_email

router = APIRouter(prefix="/account-requests", tags=["Demandes de compte"])
VALID_SECTIONS = {s.value for s in Section}


def _require_admin_or_cm(current_user: User):
    if current_user.role not in [UserRole.ADMIN, UserRole.COMMUNITY_MANAGER]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Seuls les Admins et Community Managers peuvent gérer les demandes de compte.",
        )


def _check_section_scope(current_user: User, section: Optional[str]):
    """Super Admin : toutes les sections. Admin / CM : uniquement leur propre section."""
    if current_user.is_super_admin:
        return
    if current_user.section is None or section is None or current_user.section.value != section:
        raise HTTPException(status_code=403, detail="Vous ne pouvez gérer que les demandes de votre propre section.")


# Route publique : n'importe quel visiteur peut soumettre une demande
# (aucun compte créé ici)
@router.post("/", response_model=AccountRequestResponse, status_code=status.HTTP_201_CREATED)
def create_account_request(
    data: AccountRequestCreate,
    db: Session = Depends(get_db)
):
    # Vérification de la section
    if data.section not in VALID_SECTIONS:
        raise HTTPException(status_code=400, detail="Section invalide.")

    # Vérification du nom : aucun chiffre autorisé
    if any(char.isdigit() for char in data.full_name):
        raise HTTPException(status_code=400, detail="Le nom ne doit pas contenir de chiffres.")

    try:
        clean_email = validate_deliverable_email(data.email)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    if len(data.password) < 6:
        raise HTTPException(status_code=400, detail="Le mot de passe doit contenir au moins 6 caractères.")
    if data.message and len(data.message) > 1000:
        raise HTTPException(status_code=400, detail="Le message est trop long (1000 caractères max).")

    existing_user = db.query(User).filter(User.email == clean_email).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Un compte existe déjà avec cet email.",
        )

    existing_request = (
        db.query(AccountRequest)
        .filter(
            AccountRequest.email == clean_email,
            AccountRequest.status == RequestStatus.PENDING
        )
        .first()
    )
    if existing_request:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Une demande est déjà en attente pour cet email.",
        )

    new_request = AccountRequest(
        full_name=data.full_name,
        email=clean_email,
        hashed_password=hash_password(data.password),
        section=Section(data.section),
        message=data.message,
    )

    db.add(new_request)
    db.commit()
    db.refresh(new_request)

    return new_request


# Liste des demandes — réservée aux Admins/Community Managers, scopée par section
@router.get("/", response_model=List[AccountRequestResponse])
def list_account_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin_or_cm(current_user)
    query = db.query(AccountRequest)
    if not current_user.is_super_admin:
        if current_user.section is None:
            return []
        query = query.filter(AccountRequest.section == current_user.section)
    return query.order_by(AccountRequest.created_at.desc()).all()


@router.post("/{request_id}/approve", status_code=status.HTTP_201_CREATED)
def approve_account_request(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin_or_cm(current_user)

    req = db.query(AccountRequest).filter(AccountRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Demande introuvable.")
    _check_section_scope(current_user, req.section.value if req.section else None)
    if req.section is None:
        raise HTTPException(status_code=400, detail="Cette demande n'a pas de section : impossible de créer le compte.")
    if req.status != RequestStatus.PENDING:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cette demande a déjà été traitée.")

    if db.query(User).filter(User.email == req.email).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Un compte existe déjà avec cet email.")

    new_user = User(
        full_name=req.full_name,
        email=req.email,
        hashed_password=req.hashed_password,  # déjà haché à la demande
        role=UserRole.MEMBER,
        section=req.section,
        english_level="A1",
        is_active=True,
    )
    db.add(new_user)

    req.status = RequestStatus.APPROVED
    req.reviewed_at = datetime.now()

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Un compte existe déjà avec cet email.")
    db.refresh(new_user)
    return {"message": f"Compte créé pour {new_user.full_name}.", "user_id": new_user.id}


@router.post("/{request_id}/reject")
def reject_account_request(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin_or_cm(current_user)

    req = db.query(AccountRequest).filter(AccountRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Demande introuvable.")
    _check_section_scope(current_user, req.section.value if req.section else None)
    if req.status != RequestStatus.PENDING:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cette demande a déjà été traitée.")

    req.status = RequestStatus.REJECTED
    req.reviewed_at = datetime.now()
    db.commit()
    return {"message": "Demande refusée."}