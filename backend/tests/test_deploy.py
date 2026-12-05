"""Vercel + Neon deployment: files stored in Postgres, demo mode, the daily cron job, DATABASE_URL handling."""
import pytest
from sqlalchemy import func, select

from app.core.config import Settings, get_settings
from app.models import Attachment, PurchaseOrder, StoredFile, User, Vendor
from app.services.demo import DEMO_ACCOUNTS, clear_pos, reset_demo
from tests.conftest import login
from tests.test_attachments import PDF, PNG, upload
from tests.test_flow import acknowledge, new_po, ship

SECRET = "cron-secret-for-tests"


def count(db, model) -> int:
    db.expire_all()
    return db.scalar(select(func.count()).select_from(model))


# --------------------------------------------------------------------------- files in Postgres
@pytest.fixture
def db_storage(monkeypatch, tmp_path):
    settings = get_settings()
    monkeypatch.setattr(settings, "storage", "database")
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))  # must stay empty
    return tmp_path


def test_database_storage_round_trip(client, world, db, db_storage):
    po = acknowledge(client, world, new_po(client, world)).json()
    shipment = ship(client, world, po, {1: 10}).json()["shipments"][0]

    res = upload(client, world.vendor_a, "shipment", shipment["id"], PDF, "DO-123.pdf")
    assert res.status_code == 201, res.text
    assert list(db_storage.iterdir()) == []  # nothing written to disk
    assert count(db, StoredFile) == 1

    got = client.get(f"/api/attachments/{res.json()['id']}", headers=world.purchasing)
    assert got.status_code == 200
    assert got.content == PDF
    assert got.headers["content-type"] == "application/pdf"
    assert got.headers["content-disposition"] == 'attachment; filename="DO-123.pdf"'
    # Same access rule as before: the other vendor can't see it
    assert client.get(f"/api/attachments/{res.json()['id']}", headers=world.vendor_b).status_code == 404


def test_non_ascii_file_names_download_with_rfc5987_header(client, world, db_storage):
    po = new_po(client, world)
    res = upload(client, world.purchasing, "po", po["id"], PNG, "gambar kilang é.png")
    got = client.get(f"/api/attachments/{res.json()['id']}", headers=world.purchasing)
    assert got.headers["content-disposition"] == "attachment; filename*=utf-8''gambar%20kilang%20%C3%A9.png"


def test_clearing_pos_removes_their_stored_files(client, world, db, db_storage):
    po = new_po(client, world)
    upload(client, world.purchasing, "po", po["id"])
    assert count(db, StoredFile) == 1
    assert clear_pos(db) == 1
    db.commit()
    assert count(db, StoredFile) == 0 and count(db, Attachment) == 0 and count(db, PurchaseOrder) == 0
    assert count(db, User) == 4  # users stay


# --------------------------------------------------------------------------- demo mode
@pytest.fixture
def demo(monkeypatch, db):
    monkeypatch.setattr(get_settings(), "demo_mode", True)
    reset_demo(db)
    db.commit()


def demo_login(client, email):
    return login(client, email, get_settings().seed_password)


def test_reset_seeds_the_demo_and_wipes_visitor_changes(client, db, demo):
    assert count(db, PurchaseOrder) == 6 and count(db, User) == 4
    purchasing = demo_login(client, "purchasing@reindeers.com")
    apex = db.scalar(select(Vendor.id).where(Vendor.name.like("Apex%")))
    payload = {"po_number": "PO-VISITOR", "vendor_id": apex, "issue_date": "2026-12-01",
               "items": [{"item_name": "Anything", "quantity_ordered": 1, "unit": "pcs"}]}
    assert client.post("/api/pos", json=payload, headers=purchasing).status_code == 201
    assert count(db, PurchaseOrder) == 7

    reset_demo(db)
    db.commit()
    numbers = set(db.scalars(select(PurchaseOrder.po_number)))
    assert len(numbers) == 6 and "PO-VISITOR" not in numbers
    assert count(db, User) == 4


def test_demo_accounts_cannot_be_changed(client, db, demo):
    purchasing = demo_login(client, "purchasing@reindeers.com")
    me = client.get("/api/auth/me", headers=purchasing).json()
    assert me["is_demo"] is True

    res = client.post("/api/auth/change-password",
                      json={"current_password": get_settings().seed_password, "new_password": "Something-new-123"},
                      headers=purchasing)
    assert res.status_code == 403 and "Demo accounts" in res.json()["detail"]

    receiving_id = db.scalar(select(User.id).where(User.email == "receiving@reindeers.com"))
    for body in ({"password": "Something-new-123"}, {"is_active": False}, {"name": "Renamed"}):
        assert client.patch(f"/api/users/{receiving_id}", json=body, headers=purchasing).status_code == 403
    # The demo logins still work
    demo_login(client, "receiving@reindeers.com")


def test_accounts_visitors_create_are_normal(client, db, demo):
    purchasing = demo_login(client, "purchasing@reindeers.com")
    res = client.post("/api/users", json={"name": "Visitor", "email": "visitor@example.com", "password": "Visitor-pass-1",
                                          "role": "receiving"}, headers=purchasing)
    assert res.status_code == 201 and res.json()["is_demo"] is False
    assert client.patch(f"/api/users/{res.json()['id']}", json={"is_active": False}, headers=purchasing).status_code == 200


def test_demo_protection_is_off_without_demo_mode(client, world):
    assert client.get("/api/auth/me", headers=world.purchasing).json()["is_demo"] is False
    assert client.get("/api/config").json()["demo"] is None


def test_config_lists_the_demo_roles_but_never_a_password(client, demo):
    demo_info = client.get("/api/config").json()["demo"]
    assert [a["email"] for a in demo_info["accounts"]] == [a.email for a in DEMO_ACCOUNTS]
    assert all(a["label"] and a["blurb"] for a in demo_info["accounts"])
    assert "password" not in demo_info
    assert get_settings().seed_password not in str(demo_info)


# --------------------------------------------------------------------------- "Try the demo" sign-in
def test_demo_login_signs_in_as_the_chosen_role_without_a_password(client, demo):
    for account in DEMO_ACCOUNTS:
        res = client.post("/api/auth/demo-login", json={"email": account.email})
        assert res.status_code == 200, res.text
        user = res.json()["user"]
        assert (user["email"], user["role"], user["is_demo"]) == (account.email, account.role, True)
        # The token works like a normal one
        me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {res.json()['token']}"})
        assert me.json()["email"] == account.email


def test_demo_login_only_for_the_demo_accounts(client, db, demo):
    purchasing = demo_login(client, "purchasing@reindeers.com")
    client.post("/api/users", json={"name": "Visitor", "email": "visitor@example.com", "password": "Visitor-pass-1",
                                    "role": "purchasing"}, headers=purchasing)
    # Any other account, even one that exists, still needs its password
    assert client.post("/api/auth/demo-login", json={"email": "visitor@example.com"}).status_code == 403
    assert client.post("/api/auth/demo-login", json={"email": "nobody@example.com"}).status_code == 403
    # Case and spaces don't matter for the demo emails
    assert client.post("/api/auth/demo-login", json={"email": " Sales@Apex.com "}).status_code == 200


def test_demo_login_is_off_without_demo_mode(client, world):
    assert client.post("/api/auth/demo-login", json={"email": "purchasing@reindeers.com"}).status_code == 404


# --------------------------------------------------------------------------- daily cron job
def test_cron_is_off_without_a_secret(client):
    assert client.get("/api/cron/daily").status_code == 404


def test_cron_needs_the_secret(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "cron_secret", SECRET)
    assert client.get("/api/cron/daily").status_code == 401
    assert client.get("/api/cron/daily", headers={"Authorization": "Bearer wrong"}).status_code == 401


def test_cron_resets_the_demo_and_sends_overdue_alerts(client, db, monkeypatch):
    monkeypatch.setattr(get_settings(), "cron_secret", SECRET)
    monkeypatch.setattr(get_settings(), "demo_mode", True)
    res = client.get("/api/cron/daily", headers={"Authorization": f"Bearer {SECRET}"})
    assert res.status_code == 200, res.text
    # The fresh demo has one overdue PO (PO-2026-0002, two days late) and no overdue shipment
    assert res.json() == {"demo_reset": True, "po_alerts": 1, "shipment_alerts": 0}
    assert count(db, PurchaseOrder) == 6


def test_cron_without_demo_mode_only_checks_overdue(client, world, db, monkeypatch):
    monkeypatch.setattr(get_settings(), "cron_secret", SECRET)
    new_po(client, world)
    res = client.get("/api/cron/daily", headers={"Authorization": f"Bearer {SECRET}"})
    assert res.json()["demo_reset"] is False
    assert count(db, PurchaseOrder) == 1  # nothing wiped


# --------------------------------------------------------------------------- settings
@pytest.mark.parametrize("given", [
    "postgres://u:p@ep-x.ap-southeast-1.aws.neon.tech/neondb?sslmode=require",
    "postgresql://u:p@ep-x.ap-southeast-1.aws.neon.tech/neondb?sslmode=require",
])
def test_neon_style_database_urls_get_the_psycopg_driver(given):
    s = Settings(secret_key="x" * 40, database_url=given)
    assert s.database_url == "postgresql+psycopg://u:p@ep-x.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"


def test_vercel_defaults(monkeypatch):
    import app.core.config as config

    for var in ("STORAGE", "MAX_UPLOAD_MB", "OVERDUE_CHECK_MINUTES"):
        monkeypatch.delenv(var, raising=False)  # docker-compose sets some of these
    local = Settings(secret_key="x" * 40, _env_file=None)
    assert (local.storage, local.max_upload_mb, local.overdue_check_minutes) == ("local", 10, 60)

    monkeypatch.setattr(config, "ON_VERCEL", True)  # what VERCEL=1 sets at import time
    vercel = Settings(secret_key="x" * 40, _env_file=None)
    assert (vercel.storage, vercel.max_upload_mb, vercel.overdue_check_minutes) == ("database", 4, 0)
