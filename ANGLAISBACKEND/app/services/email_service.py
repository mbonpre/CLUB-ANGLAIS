import logging
import os
import requests
from email_validator import EmailNotValidError, validate_email

logger = logging.getLogger(__name__)

BREVO_API_URL = "https://api.brevo.com/v3/smtp/email"


def validate_deliverable_email(raw_email: str) -> str:
    """Valide la syntaxe de l'e-mail et vérifie l'existence du domaine (MX/DNS)."""
    cleaned = raw_email.strip().lower()
    try:
        info = validate_email(cleaned, check_deliverability=True)
        return info.normalized.lower()
    except EmailNotValidError as exc:
        raise ValueError(f"Adresse e-mail invalide ou domaine introuvable : {exc}") from exc


def send_new_password_email(to_email: str, full_name: str, new_password: str) -> bool:
    """Envoie le nouveau mot de passe généré via l'API HTTP Brevo."""
    api_key = os.getenv("BREVO_API_KEY", "").strip()
    sender_email = os.getenv("MAIL_FROM", os.getenv("SMTP_USER", "")).strip()
    sender_name = os.getenv("MAIL_FROM_NAME", "Young Eagles of English").strip()

    subject = "Nouveau mot de passe - Young Eagles of English"
    body = (
        f"Bonjour {full_name},\n\n"
        f"Un nouveau mot de passe a été généré suite à ta demande de réinitialisation :\n\n"
        f"Nouveau mot de passe : {new_password}\n\n"
        f"Connecte-toi puis change-le dès que possible depuis ton profil.\n"
        f"Si tu n'es pas à l'origine de cette demande, contacte un administrateur.\n\n"
        f"— Young Eagles of English"
    )

    if not api_key or not sender_email:
        logger.warning(
            "API mail non configurée (BREVO_API_KEY ou MAIL_FROM manquants). Mot de passe généré pour %s : %s",
            to_email,
            new_password,
        )
        return False

    payload = {
        "sender": {
            "name": sender_name,
            "email": sender_email,
        },
        "to": [
            {
                "email": to_email,
                "name": full_name or to_email,
            }
        ],
        "subject": subject,
        "textContent": body,
    }

    response = requests.post(
        BREVO_API_URL,
        json=payload,
        headers={
            "api-key": api_key,
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        timeout=15,
    )

    if response.status_code not in (200, 201, 202):
        raise RuntimeError(f"Erreur API Brevo ({response.status_code}) : {response.text}")

    return True