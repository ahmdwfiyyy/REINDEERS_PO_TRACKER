from fastapi import APIRouter, HTTPException
from sqlalchemy import func, select

from app.core.config import get_settings
from app.core.deps import DB, CurrentUser
from app.core.security import (
    clear_failures,
    create_token,
    hash_password,
    is_locked,
    record_failure,
    verify_password,
)
from app.models import User
from app.schemas.users import ChangePasswordRequest, DemoLoginRequest, LoginRequest, LoginResponse, UserOut
from app.services.demo import DEMO_EMAILS, is_demo_account
from app.services.users import check_password_rules

router = APIRouter(prefix="/auth", tags=["auth"])


def to_user_out(user: User) -> UserOut:
    out = UserOut.model_validate(user)
    out.vendor_name = user.vendor.name if user.vendor else None
    out.is_demo = is_demo_account(user)
    return out


@router.post("/login", response_model=LoginResponse)
def login(body: LoginRequest, db: DB):
    if is_locked(body.email):
        raise HTTPException(status_code=429, detail="Too many failed attempts. Please wait 5 minutes and try again.")
    user = db.scalar(select(User).where(func.lower(User.email) == body.email))
    if user is None or not verify_password(body.password, user.password_hash):
        record_failure(body.email)
        raise HTTPException(status_code=401, detail="Wrong email or password")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="This account has been deactivated. Please contact Purchasing.")
    clear_failures(body.email)
    token = create_token(user.id, user.role, user.name, user.vendor_id)
    return LoginResponse(token=token, user=to_user_out(user))


@router.post("/demo-login", response_model=LoginResponse)
def demo_login(body: DemoLoginRequest, db: DB):
    """"Try the demo": sign in as one of the shared demo accounts, no password. Only on a site with
    DEMO_MODE on (the public portfolio demo, whose data is wiped nightly), and only for those accounts."""
    if not get_settings().demo_mode:
        raise HTTPException(status_code=404, detail="The demo is not available on this site")
    email = body.email.strip().lower()
    if email not in DEMO_EMAILS:
        raise HTTPException(status_code=403, detail="Only the demo accounts can be used without a password")
    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if user is None or not user.is_active:
        raise HTTPException(status_code=503, detail="The demo is being reset. Please try again in a minute.")
    token = create_token(user.id, user.role, user.name, user.vendor_id)
    return LoginResponse(token=token, user=to_user_out(user))


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser):
    return to_user_out(user)


@router.post("/change-password", status_code=204)
def change_password(body: ChangePasswordRequest, user: CurrentUser, db: DB):
    if is_demo_account(user):
        raise HTTPException(
            status_code=403,
            detail="Demo accounts are shared, so their password can't be changed. "
            "To try this, create your own account on the Vendors & users page and sign in with it.",
        )
    if not verify_password(body.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Your current password is not correct")
    check_password_rules(body.new_password)
    user.password_hash = hash_password(body.new_password)
    db.commit()
