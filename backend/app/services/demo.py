"""Demo data and demo mode.

- seed_demo(): the demo accounts, vendors and six POs, one in every stage of the delivery flow.
  Dates are relative to today, so "overdue" always means overdue.
- reset_demo(): wipe everything and seed again, in one transaction (used by `seed.py --reset` and,
  with DEMO_MODE on, by the daily cron job so visitors' changes last at most a day).
- is_demo_account(): with DEMO_MODE on, the shared demo logins can't have their password, name or
  active flag changed, so one visitor can't lock the next one out.
- With DEMO_MODE on, visitors enter through "Try the demo" on the landing page: they pick a role and
  POST /api/auth/demo-login signs them in as that demo account, without a password.
"""
from dataclasses import dataclass
from datetime import timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings, today
from app.db import Base
from app.models import Attachment, PurchaseOrder, Role, Shipment, User, Vendor
from app.schemas.shipments import (
    AcknowledgeRequest,
    DiscrepancyIn,
    ReceiveItemIn,
    ReceiveRequest,
    ShipmentCreate,
    ShipmentItemIn,
)
from app.services.po import create_po
from app.services.shipments import acknowledge_po, create_shipment, receive_shipment
from app.services.storage import get_storage
from app.services.users import create_user


@dataclass(frozen=True)
class DemoAccount:
    email: str
    name: str
    role: Role
    label: str  # shown in the "Try it as..." chooser
    blurb: str  # what this role does, one line


DEMO_ACCOUNTS = (
    DemoAccount("purchasing@reindeers.com", "Nurul Purchasing", Role.PURCHASING, "Purchasing",
                "Issue POs, watch the dashboard, resolve problems and manage vendors."),
    DemoAccount("receiving@reindeers.com", "Hafiz Receiving", Role.RECEIVING, "Receiving",
                "See what's arriving at the dock and check deliveries in, flagging anything wrong."),
    DemoAccount("sales@apex.com", "Lim Wei Ming", Role.VENDOR, "Vendor: Apex Industrial Supplies",
                "Acknowledge new POs and dispatch goods, in full or in parts."),
    DemoAccount("orders@borneo.com", "Siti Aminah", Role.VENDOR, "Vendor: Borneo Precision Parts",
                "A second vendor: sees only Borneo's own POs, never Apex's."),
)
DEMO_EMAILS = frozenset(a.email for a in DEMO_ACCOUNTS)


def is_demo_account(user: User) -> bool:
    """A shared demo login, protected from changes (only while DEMO_MODE is on)."""
    return get_settings().demo_mode and user.email.lower() in DEMO_EMAILS


# --------------------------------------------------------------------------- wiping
def _delete_files(db: Session, stored_names) -> int:
    storage = get_storage(db)
    count = 0
    for name in stored_names:
        storage.delete(name)
        count += 1
    return count


def wipe_all(db: Session) -> None:
    """Delete every row of every table (and the uploaded files). Caller commits."""
    _delete_files(db, list(db.scalars(select(Attachment.stored_path))))
    db.flush()
    for table in reversed(Base.metadata.sorted_tables):
        db.execute(table.delete())
    db.expunge_all()


def clear_pos(db: Session) -> int:
    """Delete every PO and everything hanging off it; users and vendors stay. Returns files deleted. Caller commits."""
    from app.models import Discrepancy, EmailLog, Notification, POItem, Receipt, ReceiptItem, ShipmentItem, StatusHistory

    files = _delete_files(db, list(db.scalars(select(Attachment.stored_path))))
    db.flush()
    for model in (Discrepancy, ReceiptItem, Receipt, ShipmentItem, Shipment, POItem, PurchaseOrder,
                  Attachment, StatusHistory, Notification, EmailLog):
        db.query(model).delete()
    return files


# --------------------------------------------------------------------------- seeding
@dataclass
class Line:
    item_name: str
    quantity_ordered: Decimal
    unit: str
    item_code: str | None = None


def _ship(db, po: PurchaseOrder, user: User, quantities: dict[int, Decimal], courier: str, days: int) -> Shipment:
    items = {i.line_no: i.id for i in po.items}
    body = ShipmentCreate(
        courier=courier,
        tracking_number=f"{courier[:3].upper()}{po.id:04d}{len(po.shipments) + 1}",
        expected_delivery_date=today() + timedelta(days=days),
        items=[ShipmentItemIn(po_item_id=items[n], quantity=q) for n, q in quantities.items()],
    )
    shipment = create_shipment(db, po, user, body, today())
    db.refresh(po)
    return shipment


def _receive(db, shipment: Shipment, user: User, accepted: dict[int, Decimal] | None = None, discrepancies=()) -> None:
    accepted = accepted or {}
    body = ReceiveRequest(
        items=[
            ReceiveItemIn(
                po_item_id=si.po_item_id,
                item_name_entered=si.po_item.item_name,
                quantity_received=si.quantity_shipped,
                quantity_accepted=accepted.get(si.po_item.line_no, si.quantity_shipped),
            )
            for si in shipment.items
        ],
        discrepancies=list(discrepancies),
    )
    receive_shipment(db, shipment, user, body)


def seed_demo(db: Session) -> None:
    """Create the demo accounts, vendors and POs. Expects an empty database. Caller commits."""
    password = get_settings().seed_password
    accounts = {a.email: a for a in DEMO_ACCOUNTS}

    def account(email: str, vendor: Vendor | None = None) -> User:
        a = accounts[email]
        return create_user(db, name=a.name, email=a.email, password=password, role=a.role,
                           vendor_id=vendor.id if vendor else None)

    purchasing = account("purchasing@reindeers.com")
    receiving = account("receiving@reindeers.com")
    apex = Vendor(name="Apex Industrial Supplies Sdn Bhd", contact_person="Lim Wei Ming", email="sales@apex.example.com", phone="+60 5-555 0101")
    borneo = Vendor(name="Borneo Precision Parts Sdn Bhd", contact_person="Siti Aminah", email="orders@borneo.example.com", phone="+60 82-555 0202")
    db.add_all([apex, borneo])
    db.flush()
    apex_user = account("sales@apex.com", apex)
    borneo_user = account("orders@borneo.com", borneo)

    d = today()

    def po(number, vendor, issued_days_ago, required_in_days, lines):
        return create_po(
            db,
            po_number=number,
            vendor_id=vendor.id,
            issue_date=d - timedelta(days=issued_days_ago),
            required_date=d + timedelta(days=required_in_days),
            items=lines,
            notes="Demo purchase order",
            created_by=purchasing,
        )

    # 1. Apex: acknowledged, partial shipment on the way -> Receiving sees it under Incoming
    po1 = po("PO-2026-0001", apex, 10, 7, [
        Line("Anti-static ESD gloves (M)", Decimal(500), "pair", "ESD-GLV-M"),
        Line("Isopropyl alcohol 99% 4L", Decimal(20), "bottle", "IPA-4L"),
    ])
    acknowledge_po(db, po1, apex_user, AcknowledgeRequest())
    _ship(db, po1, apex_user, {1: Decimal(300), 2: Decimal(20)}, "DHL", 1)

    # 2. Apex: overdue and not yet acknowledged
    po("PO-2026-0002", apex, 20, -2, [Line("Cleanroom wipes 9x9", Decimal(40), "pack", "CRW-99")])

    # 3. Borneo: partially delivered (lead frame still to come)
    po3 = po("PO-2026-0003", borneo, 5, 14, [
        Line("Stainless steel tweezers", Decimal(50), "pcs", "TWZ-SS"),
        Line("Copper lead frame strip", Decimal("12.5"), "kg", "CU-LF-01"),
        Line("Kapton tape 25mm", Decimal(30), "roll"),
    ])
    acknowledge_po(db, po3, borneo_user, AcknowledgeRequest())
    _receive(db, _ship(db, po3, borneo_user, {1: Decimal(50), 3: Decimal(30)}, "GDEX", 2), receiving)

    # 4. Apex: received with damaged goods -> open discrepancy (red badge)
    po4 = po("PO-2026-0004", apex, 15, 3, [Line("Wafer carrier box 8in", Decimal(24), "pcs", "WCB-8")])
    acknowledge_po(db, po4, apex_user, AcknowledgeRequest())
    _receive(
        db, _ship(db, po4, apex_user, {1: Decimal(24)}, "Pos Laju", 1), receiving, {1: Decimal(20)},
        [DiscrepancyIn(po_item_id=po4.items[0].id, type="DAMAGED", description="4 boxes cracked in transit")],
    )

    # 5. Borneo: fully delivered -> stays in the vendor's History
    po5 = po("PO-2026-0005", borneo, 30, 10, [Line("Solder paste SAC305 500g", Decimal(10), "jar", "SP-305")])
    acknowledge_po(db, po5, borneo_user, AcknowledgeRequest())
    _receive(db, _ship(db, po5, borneo_user, {1: Decimal(10)}, "City-Link", 1), receiving)

    # 6. Borneo: new PO waiting for acknowledgement
    po("PO-2026-0006", borneo, 1, 21, [Line("Nitrile finger cots", Decimal(2000), "pcs", "NFC-01")])
    db.flush()


def reset_demo(db: Session) -> None:
    """Wipe all data and seed the demo again. One transaction: if seeding fails, nothing is lost. Caller commits."""
    wipe_all(db)
    seed_demo(db)
