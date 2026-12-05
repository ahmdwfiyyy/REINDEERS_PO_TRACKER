"""Create demo accounts, vendors and POs in every stage of the delivery flow (app/services/demo.py).

    docker compose exec backend python seed.py           # only if the database is empty
    docker compose exec backend python seed.py --reset   # wipe ALL data first, then seed
    docker compose exec backend python seed.py --clear-pos   # delete all POs, keep users and vendors

Every demo account uses the password in SEED_PASSWORD (default: Password123!).
To seed a hosted database (e.g. Neon), pass its URL: see "Deploy to Vercel + Neon" in the README.
"""
import sys

from sqlalchemy import select

from app.db import SessionLocal
from app.models import User
from app.services.demo import DEMO_ACCOUNTS, clear_pos, reset_demo, seed_demo


def main() -> None:
    db = SessionLocal()
    try:
        if "--clear-pos" in sys.argv:
            files = clear_pos(db)
            db.commit()
            print(f"All POs, shipments, receipts, discrepancies, notifications and {files} uploaded file(s) deleted.")
            print("Users and vendors were kept.")
            return
        if "--reset" in sys.argv:
            reset_demo(db)
        elif db.scalar(select(User.id).limit(1)):
            # Any existing account means the database is already set up (old demo emails included)
            print("The database already has accounts - nothing to do. Use --reset to start over.")
            return
        else:
            seed_demo(db)
        db.commit()
        print("Demo data created. Sign in with any of these (password: SEED_PASSWORD):")
        for account in DEMO_ACCOUNTS:
            print(f"  {account.email}  ({account.label})")
    finally:
        db.close()


if __name__ == "__main__":
    main()
