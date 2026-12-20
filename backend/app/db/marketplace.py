"""Persistence helpers for public catalog, incoming requests and payment events."""

from __future__ import annotations

import hashlib
import hmac
import json
import re
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from app.engines.money import format_inr, round_money, to_decimal


def now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def slugify(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-") or "shg"


def ensure_marketplace_schema(db: Any) -> None:
    with db._lock:
        schema = """
        CREATE TABLE IF NOT EXISTS shg_catalog (
          id TEXT PRIMARY KEY, group_id TEXT NOT NULL, title TEXT NOT NULL,
          category TEXT NOT NULL, moq INTEGER NOT NULL, price_min TEXT NOT NULL,
          price_max TEXT NOT NULL, sample_photos_json TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS incoming_orders (
          id TEXT PRIMARY KEY, group_id TEXT NOT NULL, shg_slug TEXT NOT NULL,
          order_source TEXT NOT NULL, item TEXT NOT NULL, category TEXT NOT NULL,
          quantity INTEGER NOT NULL, target_deadline TEXT NOT NULL,
          reference_photo_url TEXT, delivery_notes TEXT NOT NULL,
          buyer_contact TEXT NOT NULL, buyer_name TEXT NOT NULL, budget TEXT,
          buyer_actor_role TEXT NOT NULL, is_self_shg_order INTEGER NOT NULL DEFAULT 0,
          conflict_of_interest_note TEXT, precheck_status TEXT NOT NULL DEFAULT 'queued',
          precheck_result_json TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'incoming',
          internal_order_id TEXT, created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS buyer_ledger (
          order_id TEXT PRIMARY KEY, group_id TEXT NOT NULL, total_amount TEXT NOT NULL,
          advance_paid TEXT NOT NULL DEFAULT '0.00', balance_due TEXT NOT NULL,
          payment_status TEXT NOT NULL DEFAULT 'unpaid', utr TEXT, proof_url TEXT,
          pending_amount TEXT, razorpay_link_url TEXT,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS razorpay_events (
          event_id TEXT PRIMARY KEY, event_type TEXT NOT NULL, received_at TEXT NOT NULL
        );
        """
        for statement in schema.split(";"):
            if statement.strip():
                db._conn.execute(statement)
        if db._is_postgres:
            columns = {str(r.get("column_name", r.get("name", ""))) for r in db._conn.execute("SELECT column_name FROM information_schema.columns WHERE table_name='buyer_ledger'").fetchall()}
        else:
            columns = {str(r["name"]) for r in db._conn.execute("PRAGMA table_info(buyer_ledger)").fetchall()}
        if "pending_amount" not in columns:
            db._conn.execute("ALTER TABLE buyer_ledger ADD COLUMN pending_amount TEXT")
        if "razorpay_link_url" not in columns:
            db._conn.execute("ALTER TABLE buyer_ledger ADD COLUMN razorpay_link_url TEXT")
        incoming_columns = {str(r.get("column_name", r.get("name", ""))) for r in db._conn.execute("SELECT column_name FROM information_schema.columns WHERE table_name='incoming_orders'").fetchall()} if db._is_postgres else {str(r["name"]) for r in db._conn.execute("PRAGMA table_info(incoming_orders)").fetchall()}
        if "internal_order_id" not in incoming_columns:
            db._conn.execute("ALTER TABLE incoming_orders ADD COLUMN internal_order_id TEXT")
        db._conn.execute("INSERT INTO buyer_ledger(order_id,group_id,total_amount,balance_due,updated_at) SELECT id,group_id,total_amount,total_amount,updated_at FROM orders WHERE id NOT IN (SELECT order_id FROM buyer_ledger)")
        catalog_count = db._conn.execute("SELECT COUNT(*) AS cnt FROM shg_catalog").fetchone()["cnt"]
        if int(catalog_count or 0) == 0:
            groups = db._conn.execute("SELECT id FROM groups ORDER BY created_at LIMIT 2").fetchall()
            sample_items = (("Stitched cotton tote bags","garments",25,"180.00","260.00","/images/shg-garments.jpg"),("Small-batch spice jars","food",40,"90.00","135.00","/images/shg-food.jpg"),("Woven gift baskets","handicrafts",20,"240.00","380.00","/images/shg-crafts.jpg"))
            for index, group in enumerate(groups):
                for title, category, moq, minimum, maximum, photo in sample_items:
                    db._conn.execute("INSERT INTO shg_catalog VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",(str(uuid.uuid4()),str(group["id"]),title,category,moq,minimum,maximum,json.dumps([photo]),now(),now()))
        db._conn.commit()


def public_groups(db: Any) -> list[dict[str, str]]:
    with db._lock:
        rows = db._conn.execute("SELECT id, name FROM groups ORDER BY name").fetchall()
    return [{"id": str(r["id"]), "name": str(r["name"]), "slug": slugify(str(r["name"]))} for r in rows]


def group_for_slug(db: Any, slug: str) -> dict[str, str] | None:
    return next((g for g in public_groups(db) if g["slug"] == slug), None)


def catalog_list(db: Any, group_id: str) -> list[dict[str, Any]]:
    with db._lock:
        rows = db._conn.execute("SELECT * FROM shg_catalog WHERE group_id=? ORDER BY created_at DESC", (group_id,)).fetchall()
    return [{"id": r["id"], "title": r["title"], "category": r["category"], "moq": r["moq"], "approx_price_min": r["price_min"], "approx_price_max": r["price_max"], "sample_photos": json.loads(r["sample_photos_json"])} for r in rows]


def catalog_add(db: Any, group_id: str, payload: Any) -> dict[str, Any]:
    item_id, timestamp = str(uuid.uuid4()), now()
    with db._lock:
        db._conn.execute("INSERT INTO shg_catalog VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", (item_id, group_id, payload.title.strip(), payload.category, payload.moq, payload.approx_price_min, payload.approx_price_max, json.dumps(payload.sample_photos), timestamp, timestamp))
        db._conn.commit()
    return {"id": item_id, "title": payload.title.strip(), "category": payload.category, "moq": payload.moq, "approx_price_min": payload.approx_price_min, "approx_price_max": payload.approx_price_max, "sample_photos": payload.sample_photos}


def create_incoming(db: Any, group: dict[str, str], payload: Any, role: str, caller_group: str | None) -> dict[str, Any]:
    buyer_role = role
    is_self = bool(caller_group and caller_group == group["id"] and buyer_role in {"leader", "member", "quality_checker"})
    conflict = "Self SHG order: Group Quorum must explicitly review this conflict of interest." if is_self else None
    item_id, timestamp = str(uuid.uuid4()), now()
    budget = format_inr(payload.budget) if payload.budget is not None else None
    with db._lock:
        db._conn.execute("""INSERT INTO incoming_orders
          (id, group_id, shg_slug, order_source, item, category, quantity, target_deadline,
           reference_photo_url, delivery_notes, buyer_contact, buyer_name, budget,
           buyer_actor_role, is_self_shg_order, conflict_of_interest_note, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""", (item_id, group["id"], group["slug"], payload.order_source, payload.item.strip(), payload.category, payload.quantity, payload.target_deadline, payload.reference_photo_url, payload.delivery_notes, payload.buyer_contact, payload.buyer_name.strip(), budget, buyer_role, int(is_self), conflict, timestamp))
        db._conn.commit()
    # Deterministic preliminary check; agents can enrich asynchronously without changing money rules.
    result = {"deadline_parseable": bool(payload.target_deadline.strip()), "budget_provided": budget is not None, "capacity": "pending_leader_review", "pricing": "fair_cost_calculator_required", "allocation": "pending_capacity_review"}
    with db._lock:
        db._conn.execute("UPDATE incoming_orders SET precheck_status='queued', precheck_result_json=? WHERE id=?", (json.dumps(result), item_id))
        db._conn.commit()
    return {"id": item_id, "shg_slug": group["slug"], "order_source": payload.order_source, "item": payload.item.strip(), "category": payload.category, "quantity": payload.quantity, "target_deadline": payload.target_deadline, "reference_photo_url": payload.reference_photo_url, "delivery_notes": payload.delivery_notes, "buyer_contact": payload.buyer_contact, "buyer_name": payload.buyer_name.strip(), "budget": budget, "buyer_actor_role": buyer_role, "is_self_shg_order": is_self, "conflict_of_interest_note": conflict, "precheck_status": "queued", "precheck_result": result, "status": "incoming", "created_at": timestamp}


def incoming_list(db: Any, group_id: str) -> list[dict[str, Any]]:
    with db._lock:
        rows = db._conn.execute("SELECT * FROM incoming_orders WHERE group_id=? ORDER BY created_at DESC", (group_id,)).fetchall()
    result = []
    for r in rows:
        result.append({"id":r["id"],"internal_order_id":r["internal_order_id"],"shg_slug":r["shg_slug"],"order_source":r["order_source"],"item":r["item"],"category":r["category"],"quantity":r["quantity"],"target_deadline":r["target_deadline"],"reference_photo_url":r["reference_photo_url"],"delivery_notes":r["delivery_notes"],"buyer_contact":r["buyer_contact"],"buyer_name":r["buyer_name"],"budget":r["budget"],"buyer_actor_role":r["buyer_actor_role"],"is_self_shg_order":bool(r["is_self_shg_order"]),"conflict_of_interest_note":r["conflict_of_interest_note"],"precheck_status":r["precheck_status"],"precheck_result":json.loads(r["precheck_result_json"]),"status":r["status"],"created_at":r["created_at"]})
    return result


def set_precheck_result(db: Any, request_id: str, result: dict[str, Any], status: str = "complete") -> None:
    with db._lock:
        db._conn.execute("UPDATE incoming_orders SET precheck_status=?,precheck_result_json=? WHERE id=?",(status,json.dumps(result,default=str),request_id))
        db._conn.commit()


def update_incoming_action(db: Any, request_id: str, group_id: str, action: str, reason: str | None, quote_total: str | None) -> dict[str, Any]:
    if action == "decline" and not (reason or "").strip():
        raise ValueError("A reason is required to decline an incoming request")
    if action == "counter_quote" and quote_total is None:
        raise ValueError("A quote total is required for a counter-quote")
    with db._lock:
        row = db._conn.execute("SELECT * FROM incoming_orders WHERE id=? AND group_id=?", (request_id, group_id)).fetchone()
        if row is None: raise LookupError("Incoming request not found")
        state = {"accept_quote":"quote_ready", "counter_quote":"counter_quote_sent", "decline":"declined"}[action]
        result = json.loads(row["precheck_result_json"])
        result.update({"leader_action": action, "leader_reason": (reason or "").strip(), "quote_total": quote_total})
        db._conn.execute("UPDATE incoming_orders SET status=?,precheck_result_json=? WHERE id=?", (state,json.dumps(result),request_id))
        db._conn.commit()
        order_id = row["internal_order_id"]
    return {"id":request_id,"status":state,"reason":(reason or "").strip(),"quote_total":quote_total,"internal_order_id":order_id,"request":dict(row)}


def link_internal_order(db: Any, request_id: str, group_id: str, order_id: str) -> None:
    with db._lock:
        db._conn.execute("UPDATE incoming_orders SET internal_order_id=? WHERE id=? AND group_id=?",(order_id,request_id,group_id))
        db._conn.commit()


def ledger_add(db: Any, order_id: str, group_id: str, total: Any) -> None:
    amount = round_money(total)
    with db._lock:
        db._conn.execute("INSERT INTO buyer_ledger(order_id,group_id,total_amount,balance_due,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(order_id) DO NOTHING", (order_id,group_id,format_inr(amount),format_inr(amount),now()))
        db._conn.commit()


def sync_ledger_total(db: Any, order_id: str, group_id: str, total: Any) -> None:
    """Create or update an unpaid ledger from the quorum-approved exact quote."""
    amount = round_money(total)
    with db._lock:
        row = db._conn.execute("SELECT advance_paid,pending_amount FROM buyer_ledger WHERE order_id=?", (order_id,)).fetchone()
        if row is None:
            db._conn.execute("INSERT INTO buyer_ledger(order_id,group_id,total_amount,balance_due,updated_at) VALUES(?,?,?,?,?)", (order_id,group_id,format_inr(amount),format_inr(amount),now()))
        elif not row["advance_paid"] and not row["pending_amount"]:
            db._conn.execute("UPDATE buyer_ledger SET total_amount=?,balance_due=?,updated_at=? WHERE order_id=? AND group_id=?", (format_inr(amount),format_inr(amount),now(),order_id,group_id))


def ledger_list(db: Any, group_id: str) -> list[dict[str, Any]]:
    with db._lock:
        rows = db._conn.execute("SELECT l.*,o.buyer_name,o.buyer_contact,o.title,o.quantity FROM buyer_ledger l JOIN orders o ON o.id=l.order_id WHERE l.group_id=? ORDER BY l.updated_at DESC",(group_id,)).fetchall()
    return [{"order_id":r["order_id"],"buyer_name":r["buyer_name"],"buyer_contact":r["buyer_contact"] or "","order":r["title"],"quantity":r["quantity"],"total_amount":r["total_amount"],"advance_paid":r["advance_paid"],"balance_pending":r["balance_due"],"payment_status":r["payment_status"],"pending_confirmation":r["pending_amount"],"razorpay_link_url":r["razorpay_link_url"],"utr":r["utr"],"proof_url":r["proof_url"]} for r in rows]


def confirm_proof(db: Any, order_id: str, payload: Any) -> dict[str, Any]:
    with db._lock:
        row = db._conn.execute("SELECT * FROM buyer_ledger WHERE order_id=?",(order_id,)).fetchone()
        if row is None: raise ValueError("Buyer ledger not found")
        total, advance = to_decimal(row["total_amount"]), round_money(payload.amount)
        if advance > total: raise ValueError("Payment exceeds order total")
        already_paid = to_decimal(row["advance_paid"])
        if advance + already_paid > total: raise ValueError("Payment exceeds remaining order balance")
        db._conn.execute("UPDATE buyer_ledger SET pending_amount=?,utr=?,proof_url=?,updated_at=? WHERE order_id=?",(format_inr(advance),payload.utr,payload.screenshot_url,now(),order_id))
        db._conn.commit()
    return {"order_id":order_id,"advance_paid":format_inr(already_paid),"pending_confirmation":format_inr(advance),"balance_pending":format_inr(total-already_paid),"payment_status":row["payment_status"],"utr":payload.utr,"proof_url":payload.screenshot_url}


def approve_proof(db: Any, order_id: str) -> dict[str, Any]:
    with db._lock:
        row = db._conn.execute("SELECT * FROM buyer_ledger WHERE order_id=?",(order_id,)).fetchone()
        if row is None: raise LookupError("Buyer ledger not found")
        if not row["pending_amount"]: raise ValueError("No payment proof is awaiting confirmation")
        total = to_decimal(row["total_amount"]); paid = round_money(to_decimal(row["advance_paid"]) + to_decimal(row["pending_amount"]))
        state = "fully_paid" if paid >= total else "advance_paid"
        db._conn.execute("UPDATE buyer_ledger SET advance_paid=?,balance_due=?,payment_status=?,pending_amount=NULL,updated_at=? WHERE order_id=?",(format_inr(paid),format_inr(max(Decimal("0.00"),total-paid)),state,now(),order_id))
        if state == "fully_paid": db._conn.execute("UPDATE orders SET buyer_paid=1,updated_at=? WHERE id=?",(now(),order_id))
        db._conn.commit()
    return {"order_id":order_id,"advance_paid":format_inr(paid),"balance_pending":format_inr(max(Decimal("0.00"),total-paid)),"payment_status":state,"utr":row["utr"],"proof_url":row["proof_url"]}


def mark_balance_due(db: Any, order_id: str) -> None:
    with db._lock:
        db._conn.execute("UPDATE buyer_ledger SET payment_status='balance_due',updated_at=? WHERE order_id=? AND payment_status IN ('unpaid','advance_paid')",(now(),order_id))


def verify_razorpay_signature(body: bytes, signature: str | None, secret: str) -> bool:
    if not signature or not secret: return False
    expected = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature.strip())


def apply_razorpay_event(db: Any, event_id: str, event_type: str, body: dict[str, Any]) -> bool:
    if event_type not in {"payment_link.partially_paid", "payment_link.paid"}: return False
    entity = body.get("payload",{}).get("payment_link",{}).get("entity",{})
    reference = str(entity.get("reference_id") or "")
    amount_paid = Decimal(str(entity.get("amount_paid",0))) / Decimal(100)
    with db._lock:
        duplicate = db._conn.execute("SELECT 1 FROM razorpay_events WHERE event_id=?",(event_id,)).fetchone()
        if duplicate: return False
        row = db._conn.execute("SELECT * FROM buyer_ledger WHERE order_id=?",(reference,)).fetchone()
        db._conn.execute("INSERT INTO razorpay_events VALUES (?, ?, ?)",(event_id,event_type,now()))
        if row:
            total = to_decimal(row["total_amount"])
            if event_type == "payment_link.paid" and amount_paid <= 0:
                amount_paid = total
            paid = min(total, max(to_decimal(row["advance_paid"]), round_money(amount_paid)))
            state = "fully_paid" if paid >= total else ("advance_paid" if paid > 0 else "unpaid")
            db._conn.execute("UPDATE buyer_ledger SET advance_paid=?,balance_due=?,payment_status=?,updated_at=? WHERE order_id=?",(format_inr(paid),format_inr(max(Decimal("0.00"),total-paid)),state,now(),reference))
            if state == "fully_paid":
                db._conn.execute("UPDATE orders SET buyer_paid=1,updated_at=? WHERE id=?",(now(),reference))
                db._write_audit_event(group_id=str(row["group_id"]),entity_type="order",entity_id=reference,action="buyer_payment_gate3_unlocked",actor_id="razorpay-webhook",actor_role="razorpay",details={"event_id":event_id,"source":"razorpay","verified":True})
        db._conn.commit()
    return bool(row)
