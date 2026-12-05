"""Scheduled jobs, called by Vercel Cron (backend/vercel.json) once a day.

Vercel sends "Authorization: Bearer <CRON_SECRET>"; anything else gets 401. With no CRON_SECRET
set (e.g. local Docker, which has its own background loop) the endpoint doesn't exist.
"""
import hmac

from fastapi import APIRouter, Header, HTTPException

from app.core.config import get_settings, today
from app.core.deps import DB
from app.services.demo import reset_demo
from app.services.overdue import check_overdue

router = APIRouter(prefix="/cron", tags=["cron"])


@router.get("/daily")
def daily(db: DB, authorization: str | None = Header(default=None)):
    """Nightly: reset the demo data (DEMO_MODE only), then send any new overdue alerts."""
    settings = get_settings()
    if not settings.cron_secret:
        raise HTTPException(status_code=404, detail="Not Found")
    if not hmac.compare_digest((authorization or "").encode(), f"Bearer {settings.cron_secret}".encode()):
        raise HTTPException(status_code=401, detail="Unauthorized")

    if settings.demo_mode:
        reset_demo(db)
    po_alerts, shipment_alerts = check_overdue(db, today())
    db.commit()
    return {"demo_reset": settings.demo_mode, "po_alerts": po_alerts, "shipment_alerts": shipment_alerts}
