"""App settings, read from environment variables (see .env.example)."""
import os
from datetime import date, datetime
from functools import lru_cache
from typing import Literal
from zoneinfo import ZoneInfo

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

MIN_SECRET_LENGTH = 32
# Vercel sets VERCEL=1 in every deployment. Serverless functions keep no files and run only during a
# request, so a few defaults differ there (each can still be overridden with its env variable).
ON_VERCEL = bool(os.environ.get("VERCEL"))
# Placeholders that have appeared in this project's examples; never accept them as a real key
_KNOWN_PLACEHOLDERS = {"change-me", "put-a-long-random-string-here"}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Reindeers PO Tracker"
    # Signs login tokens. Required: there is deliberately no default, so the app refuses to start
    # with a guessable key (anyone who knows it could forge a token for any account).
    secret_key: str
    token_hours: int = 8
    database_url: str = "postgresql+psycopg://po_tracker:po_tracker@localhost:5432/po_tracker"
    test_database_url: str = "postgresql+psycopg://po_tracker:po_tracker@localhost:5432/po_tracker_test"
    seed_password: str = "Password123!"
    upload_dir: str = "uploads"
    # Where uploaded files are kept: a local folder (Docker volume) or a table in Postgres (Vercel,
    # whose disk is thrown away after each request)
    storage: Literal["local", "database"] = Field(default_factory=lambda: "database" if ON_VERCEL else "local")
    # Vercel refuses request bodies over 4.5 MB, so uploads are capped below that there
    max_upload_mb: int = Field(default_factory=lambda: 4 if ON_VERCEL else 10)
    # Used to build links in (mock) emails
    app_url: str = "http://localhost"
    # Background overdue check interval; 0 turns the loop off (the dashboard still checks on load).
    # Off on Vercel, where nothing runs between requests: the daily cron job does it there.
    overdue_check_minutes: int = Field(default_factory=lambda: 0 if ON_VERCEL else 60)
    # Public portfolio demo: the demo logins are shown on the login page, can't be changed, and
    # the daily cron job wipes and reseeds all data (see services/demo.py)
    demo_mode: bool = False
    # Shared secret for /api/cron/daily (Vercel Cron sends it as "Authorization: Bearer ...").
    # Not set = the endpoint is switched off.
    cron_secret: str | None = None
    min_password_length: int = 8
    # Business timezone: decides what "today" is for overdue checks
    app_timezone: str = "Asia/Kuala_Lumpur"

    @field_validator("database_url", "test_database_url")
    @classmethod
    def _psycopg_driver(cls, value: str) -> str:
        # Neon (and most hosts) hand out postgres:// or postgresql:// URLs; SQLAlchemy needs to be told
        # to use psycopg 3, the driver this app installs
        for prefix in ("postgres://", "postgresql://"):
            if value.startswith(prefix):
                return "postgresql+psycopg://" + value[len(prefix):]
        return value

    @field_validator("secret_key")
    @classmethod
    def _strong_secret(cls, value: str) -> str:
        if value in _KNOWN_PLACEHOLDERS or len(value) < MIN_SECRET_LENGTH:
            raise ValueError(
                f"SECRET_KEY must be a random string of at least {MIN_SECRET_LENGTH} characters "
                "(not the example value). Generate one with: "
                "python -c \"import secrets; print(secrets.token_urlsafe(48))\""
            )
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()


def today() -> date:
    """Today's date in the business timezone (not the server's)."""
    return datetime.now(ZoneInfo(get_settings().app_timezone)).date()
