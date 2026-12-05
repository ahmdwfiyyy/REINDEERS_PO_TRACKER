"""Review fixes, batches A-C: PO documents, public config, Receiving notifications, dispatch locking."""
import threading
import time
from datetime import timedelta
from decimal import Decimal as D

import pytest

from app.core.config import get_settings, today
from app.db import SessionLocal, engine
from app.models import Notification, PurchaseOrder, User
from app.schemas.shipments import ShipmentCreate
from app.services.errors import ServiceError
from app.services.overdue import check_overdue
from app.services.shipments import create_shipment
from tests.test_attachments import PDF, upload
from tests.test_flow import acknowledge, new_po, ship
from tests.test_phase3 import damaged_po


def notes(client, headers):
    return client.get("/api/notifications", headers=headers).json()["items"]


# --------------------------------------------------------------------------- A: PO documents, config
def test_po_documents_show_on_the_po_detail(client, world, tmp_path, monkeypatch):
    monkeypatch.setattr(get_settings(), "upload_dir", str(tmp_path))
    po = new_po(client, world)
    assert client.get(f"/api/pos/{po['id']}", headers=world.purchasing).json()["attachments"] == []

    assert upload(client, world.purchasing, "po", po["id"], PDF, "signed-po.pdf").status_code == 201
    # The vendor may not upload to the PO itself, only Purchasing
    assert upload(client, world.vendor_a, "po", po["id"]).status_code == 403

    files = client.get(f"/api/pos/{po['id']}", headers=world.vendor_a).json()["attachments"]
    assert [(f["filename"], f["uploaded_by_name"]) for f in files] == [("signed-po.pdf", "Pat Purchasing")]
    # Still hidden from the other vendor (404 for the PO, so its files too)
    assert client.get(f"/api/pos/{po['id']}", headers=world.vendor_b).status_code == 404
    assert client.get(f"/api/attachments/{files[0]['id']}", headers=world.vendor_b).status_code == 404


def test_public_config_reports_the_upload_limit(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "max_upload_mb", 25)
    res = client.get("/api/config")
    assert res.status_code == 200
    assert res.json() == {"max_upload_mb": 25}


# --------------------------------------------------------------------------- B: Receiving notifications
def test_receiving_is_told_when_goods_are_dispatched(client, world):
    assert notes(client, world.receiving) == []
    po = acknowledge(client, world, new_po(client, world)).json()
    shipment = ship(client, world, po, {1: 10}).json()["shipments"][0]

    [note] = notes(client, world.receiving)
    assert note["type"] == "shipment_dispatched"
    assert "PO-1-S1" in note["message"]
    assert note["link"] == f"/shipments/{shipment['id']}/receive"
    # Purchasing still gets its own copy, linking to the PO
    purchasing = [n for n in notes(client, world.purchasing) if n["type"] == "shipment_dispatched"]
    assert [n["link"] for n in purchasing] == [f"/pos/{po['id']}"]


def test_receiving_is_told_about_late_shipments_and_resolved_discrepancies(client, world, db):
    po = acknowledge(client, world, new_po(client, world, number="PO-LATE")).json()
    ship(client, world, po, {1: 10})
    check_overdue(db, today() + timedelta(days=3))
    db.commit()
    assert "shipment_overdue" in {n["type"] for n in notes(client, world.receiving)}

    _, received = damaged_po(client, world)
    disc = received["discrepancies"][0]
    client.post(f"/api/discrepancies/{disc['id']}/resolve", json={"resolution_note": "Credit note issued"}, headers=world.purchasing)
    resolved = [n for n in notes(client, world.receiving) if n["type"] == "discrepancy_resolved"]
    assert len(resolved) == 1 and "Credit note issued" in resolved[0]["message"]


def test_inactive_receiving_users_are_not_notified(client, world, db):
    user = db.query(User).filter_by(email="r@test.com").one()
    user.is_active = False
    db.commit()
    po = acknowledge(client, world, new_po(client, world)).json()
    ship(client, world, po, {1: 10})
    assert db.query(Notification).filter_by(user_id=user.id).count() == 0


# --------------------------------------------------------------------------- C: concurrent dispatches
@pytest.mark.skipif(engine.dialect.name != "postgresql", reason="row locks need Postgres")
def test_concurrent_dispatches_cannot_ship_more_than_outstanding(client, world):
    po = acknowledge(client, world, new_po(client, world)).json()
    gloves = po["items"][0]["id"]
    body = ShipmentCreate(
        courier="DHL", expected_delivery_date=today() + timedelta(days=1), items=[{"po_item_id": gloves, "quantity": D(100)}]
    )

    first, second = SessionLocal(), SessionLocal()
    try:
        vendor = first.query(User).filter_by(email="a@test.com").one()
        # First dispatch: all 100 gloves, holding the PO lock (not committed yet)
        s1 = create_shipment(first, first.get(PurchaseOrder, po["id"]), vendor, body, today())
        assert s1.shipment_no == "PO-1-S1"

        outcome: dict = {}

        def dispatch_again():
            try:
                vendor2 = second.query(User).filter_by(email="a@test.com").one()
                outcome["shipment"] = create_shipment(second, second.get(PurchaseOrder, po["id"]), vendor2, body, today())
            except ServiceError as exc:
                outcome["error"] = exc.detail

        thread = threading.Thread(target=dispatch_again)
        thread.start()
        time.sleep(0.5)
        assert thread.is_alive(), "the second dispatch should wait for the first one's lock"

        first.commit()
        thread.join(timeout=10)
        assert not thread.is_alive()
        # It saw the first shipment once it got the lock: nothing left to ship, so it was refused
        assert "shipment" not in outcome
        assert "only 0 pair left to ship" in outcome["error"]
    finally:
        second.rollback()
        second.close()
        first.close()

    shipments = client.get(f"/api/pos/{po['id']}", headers=world.purchasing).json()["shipments"]
    assert [s["shipment_no"] for s in shipments] == ["PO-1-S1"]
