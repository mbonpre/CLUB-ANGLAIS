import argparse

from app.database import SessionLocal
from app.models.user import User
from app.services.auth_utils import hash_password


def main():
    parser = argparse.ArgumentParser(description="Réinitialiser le mot de passe d'un Super Admin.")
    parser.add_argument("--email", required=True, help="Adresse e-mail du compte Super Admin")
    parser.add_argument("--password", required=True, help="Nouveau mot de passe (6 caractères min.)")
    args = parser.parse_args()

    if len(args.password) < 6:
        raise SystemExit("Erreur : le mot de passe doit contenir au moins 6 caractères.")

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == args.email.strip()).first()
        if not user:
            raise SystemExit(f"Aucun utilisateur trouvé avec l'e-mail : {args.email}")
        if not user.is_super_admin:
            raise SystemExit(f"Le compte {user.email} n'est pas un Super Admin.")

        user.hashed_password = hash_password(args.password)
        db.commit()
        print(f"Mot de passe mis à jour avec succès pour le Super Admin : {user.email}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
