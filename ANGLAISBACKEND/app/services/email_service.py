import logging
import os
import smtplib
from email.message import EmailMessage
from email_validator import EmailNotValidError, validate_email

logger = logging.getLogger(__name__)


def validate_deliverable_email(raw_email: str) -> str:
    """Valide la syntaxe de l'e-mail et vérifie l'existence du domaine (MX/DNS)."""
    cleaned = raw_email.strip().lower()
    try:
        info = validate_email(cleaned, check_deliverability=True)
        return info.normalized.lower()
    except EmailNotValidError as exc:
        raise ValueError(f"Adresse e-mail invalide ou domaine introuvable : {exc}") from exc


def send_new_password_email(to_email: str, full_name: str, new_password: str) -> bool:
    """Envoie le nouveau mot de passe généré par SMTP (STARTTLS ou SSL)."""
    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com").strip()
    smtp_port = int(os.getenv("SMTP_PORT", "587").strip())
    smtp_user = os.getenv("SMTP_USER", "").strip()
    smtp_password = os.getenv("SMTP_PASSWORD", "").strip()
    mail_from = os.getenv("MAIL_FROM", smtp_user or "no-reply@internationalyee.com").strip()

    subject = "Nouveau mot de passe - Young Eagles of English"
    body = (
        f"Bonjour {full_name},\n\n"
        f"Un nouveau mot de passe a été généré suite à ta demande de réinitialisation :\n\n"
        f"Nouveau mot de passe : {new_password}\n\n"
        f"Connecte-toi puis change-le dès que possible depuis ton profil.\n"
        f"Si tu n'es pas à l'origine de cette demande, contacte un administrateur.\n\n"
        f"— Young Eagles of English"
    )

    if not smtp_user or not smtp_password:
        logger.warning(
            "SMTP non configuré (SMTP_USER/SMTP_PASSWORD manquants). Mot de passe généré pour %s : %s",
            to_email,
            new_password,
        )
        return False

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = mail_from
    msg["To"] = to_email
    msg.set_content(body)

    if smtp_port == 465:
        with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=15) as server:
            server.login(smtp_user, smtp_password)
            server.send_message(msg)
    else:
        with smtplib.SMTP(smtp_host, smtp_port, timeout=15) as server:
            server.ehlo()
            server.starttls()
            server.ehlo()
            server.login(smtp_user, smtp_password)
            server.send_message(msg)

    return True