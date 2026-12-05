"""Where uploaded files live, chosen by the STORAGE setting:

- local:    a folder on disk (the `uploads` Docker volume). The default.
- database: the `stored_files` table in Postgres. Used on Vercel, whose disk is thrown away after
            each request. Fine for a demo with a 4 MB upload limit; a busy real deployment would use
            object storage (S3, R2...) behind this same interface instead.

File names are always generated here; the user's original file name is never used in a path or key.
"""
import re
import uuid
from pathlib import Path
from typing import Protocol

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import StoredFile

_NAME = re.compile(r"^[0-9a-f]{32}\.(pdf|jpg|png)$")


def _new_name(suffix: str) -> str:
    return f"{uuid.uuid4().hex}{suffix}"


def _check(stored_name: str) -> str:
    if not _NAME.match(stored_name):
        raise ValueError("Invalid stored file name")
    return stored_name


class Storage(Protocol):
    def save(self, data: bytes, suffix: str) -> str: ...
    def read(self, stored_name: str) -> bytes | None: ...  # None when the file is missing
    def delete(self, stored_name: str) -> None: ...


class LocalStorage:
    def __init__(self, root: Path):
        self.root = root

    def save(self, data: bytes, suffix: str) -> str:
        self.root.mkdir(parents=True, exist_ok=True)
        name = _new_name(suffix)
        (self.root / name).write_bytes(data)
        return name

    def path(self, stored_name: str) -> Path:
        return self.root / _check(stored_name)

    def read(self, stored_name: str) -> bytes | None:
        path = self.path(stored_name)
        return path.read_bytes() if path.is_file() else None

    def delete(self, stored_name: str) -> None:
        self.path(stored_name).unlink(missing_ok=True)


class DatabaseStorage:
    """Files as rows in the caller's session, so a file and its Attachment row commit (or roll back) together."""

    def __init__(self, db: Session):
        self.db = db

    def save(self, data: bytes, suffix: str) -> str:
        name = _new_name(suffix)
        self.db.add(StoredFile(name=name, data=data))
        return name

    def read(self, stored_name: str) -> bytes | None:
        row = self.db.get(StoredFile, _check(stored_name))
        return row.data if row else None

    def delete(self, stored_name: str) -> None:
        row = self.db.get(StoredFile, _check(stored_name))
        if row:
            self.db.delete(row)


def get_storage(db: Session) -> Storage:
    settings = get_settings()
    if settings.storage == "database":
        return DatabaseStorage(db)
    return LocalStorage(Path(settings.upload_dir))
