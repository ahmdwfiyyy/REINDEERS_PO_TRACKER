"""App settings, read from environment variables (see .env.example)."""
from datetime import date, datetime
from functools import lru_cache
from zoneinfo import ZoneInfo

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

MIN_SECRET_LENGTH = 32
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
    max_upload_mb: int = 10
    # Used to build links in (mock) emails
    app_url: str = "http://localhost"
    # Background overdue check interval; 0 turns the loop off (the dashboard still checks on load)
    overdue_check_minutes: int = 60
    min_password_length: int = 8
    # Business timezone: decides what "today" is for overdue checks
    app_timezone: str = "Asia/Kuala_Lumpur"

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
