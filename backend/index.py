"""Entry point for Vercel, which looks for a FastAPI `app` in a file like this one (index.py).
Locally and in Docker the app is started with `uvicorn app.main:app` instead."""
from app.main import app

__all__ = ["app"]
