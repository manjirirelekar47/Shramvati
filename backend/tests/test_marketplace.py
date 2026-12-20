"""Regression coverage for storefront intake and exact buyer payment state."""

from __future__ import annotations

import hashlib
import hmac
import json

from fastapi.testclient import TestClient

from app.core.auth import RequestContext, create_buyer_payment_token
from app.db.database import UnnatiDatabase, get_db
from app.db.marketplace import apply_razorpay_event, ledger_add, mark_balance_due, sync_ledger_total, verify_razorpay_signature
from app.main import create_app
from app.mocks.seed_data import GROUP_1_ID, MEMBER_G1_LEADER_ID
from app.schemas.api import CreateOrderInput
from app.schemas.marketplace import PaymentProofInput


def _client() -> tuple[TestClient, UnnatiDatabase]:
    db = UnnatiDatabase(":memory:")
    app = create_app()
    app.dependency_overrides[get_db] = lambda: db
    return TestClient(app), db


def _leader_headers() -> dict[str, str]:
    return {"X-Demo-Role": "leader"}


def test_unified_incoming_source_and_cross_role_self_shg_flag() -> None:
    client, db = _client()
    storefront = client.get("/api/v1/storefronts/demo-enterprise-collective-a")
    assert storefront.status_code == 200
    body = {"order_source":"direct_app","item":"Cotton bags","category":"garments","quantity":20,"target_deadline":"2027-01-10","buyer_contact":"buyer@example.com","buyer_name":"Mira","shg_slug":"demo-enterprise-collective-a"}
    # Other member role can buy without losing their authenticated role.
    other = client.post("/api/v1/orders/incoming", json=body, headers={"X-Demo-Role":"member"})
    assert other.status_code == 201
    assert other.json()["buyer_actor_role"] == "member"
    assert other.json()["is_self_shg_order"] is True
    assert "Quorum" in other.json()["conflict_of_interest_note"]
    accepted = client.post(f"/api/v1/orders/incoming/{other.json()['id']}/action", json={"action":"accept_quote","quote_total":"1000.00"}, headers=_leader_headers())
    assert accepted.status_code == 200
    internal = db.get_order(accepted.json()["internal_order_id"], group_id=GROUP_1_ID)
    assert internal is not None and internal.isSelfShgOrder is True
    assert "Quorum" in (internal.conflictOfInterestNote or "")
    guest = client.post("/api/v1/orders/incoming", json={**body,"order_source":"storefront_link","buyer_actor_role":"buyer"})
    assert guest.status_code == 201
    assert guest.json()["is_self_shg_order"] is False


def test_razorpay_hmac_and_event_deduplication_unlock_gate_three() -> None:
    client, db = _client()
    ctx = RequestContext(user_id=MEMBER_G1_LEADER_ID, group_id=GROUP_1_ID, role="leader", is_mock_mode=True)
    order = db.create_order(CreateOrderInput(title="Pilot batch", category="garments", quantity=10, unit="pieces", quotedRatePerUnit="100.00"), ctx=ctx)
    ledger_add(db, order.id, GROUP_1_ID, "1000.00")
    body = {"event":"payment_link.partially_paid","payload":{"payment_link":{"entity":{"reference_id":order.id,"amount_paid":30000}}}}
    raw = json.dumps(body,separators=(",",":")).encode()
    signature = hmac.new(b"secret",raw,hashlib.sha256).hexdigest()
    assert verify_razorpay_signature(raw,signature,"secret")
    assert not verify_razorpay_signature(raw,"0"*64,"secret")
    assert apply_razorpay_event(db,"evt-1",body["event"],body) is True
    assert apply_razorpay_event(db,"evt-1",body["event"],body) is False
    ledger = db._conn.execute("SELECT payment_status,advance_paid FROM buyer_ledger WHERE order_id=?",(order.id,)).fetchone()
    assert ledger["payment_status"] == "advance_paid" and ledger["advance_paid"] == "300.00"
    full = {"event":"payment_link.paid","payload":{"payment_link":{"entity":{"reference_id":order.id,"amount_paid":100000}}}}
    assert apply_razorpay_event(db,"evt-2",full["event"],full) is True
    updated = db.get_order(order.id, group_id=GROUP_1_ID)
    assert updated is not None and updated.buyerPaid is True


def test_quorum_approved_quote_syncs_unpaid_receivable_without_overwriting_payments() -> None:
    client, db = _client()
    ctx = RequestContext(user_id=MEMBER_G1_LEADER_ID, group_id=GROUP_1_ID, role="leader", is_mock_mode=True)
    order = db.create_order(CreateOrderInput(title="Quoted batch", category="garments", quantity=10, unit="pieces"), ctx=ctx)
    sync_ledger_total(db, order.id, GROUP_1_ID, "1250.50")
    ledger = db._conn.execute("SELECT total_amount,balance_due FROM buyer_ledger WHERE order_id=?", (order.id,)).fetchone()
    assert ledger["total_amount"] == "1250.50" and ledger["balance_due"] == "1250.50"
    db._conn.execute("UPDATE buyer_ledger SET advance_paid='300.00',pending_amount=NULL,payment_status='advance_paid' WHERE order_id=?", (order.id,))
    db._conn.commit()
    sync_ledger_total(db, order.id, GROUP_1_ID, "1400.00")
    unchanged = db._conn.execute("SELECT total_amount,balance_due FROM buyer_ledger WHERE order_id=?", (order.id,)).fetchone()
    assert unchanged["total_amount"] == "1250.50" and unchanged["balance_due"] == "1250.50"


def test_upi_proof_requires_leader_confirmation_for_fully_paid_gate() -> None:
    client, db = _client()
    ctx = RequestContext(user_id=MEMBER_G1_LEADER_ID, group_id=GROUP_1_ID, role="leader", is_mock_mode=True)
    order = db.create_order(CreateOrderInput(title="Ledger test", category="food", quantity=10, unit="jars", quotedRatePerUnit="100.00"), ctx=ctx)
    ledger_add(db, order.id, GROUP_1_ID, "1000.00")
    token = create_buyer_payment_token(order_id=order.id, group_id=GROUP_1_ID)
    pending = client.post(f"/api/buyer/orders/{order.id}/payment-proof", json={"amount":"400.00","utr":"123456789012"}, headers={"X-Buyer-Token":token})
    assert pending.status_code == 200 and pending.json()["payment_status"] == "unpaid"
    assert db.get_order(order.id, group_id=GROUP_1_ID).buyerPaid is False
    confirmed = client.post(f"/api/buyer/orders/{order.id}/confirm-proof", headers=_leader_headers())
    assert confirmed.status_code == 200 and confirmed.json()["payment_status"] == "advance_paid"
    assert db.get_order(order.id, group_id=GROUP_1_ID).buyerPaid is False
    mark_balance_due(db, order.id)
    assert db._conn.execute("SELECT payment_status FROM buyer_ledger WHERE order_id=?",(order.id,)).fetchone()[0] == "balance_due"
    # A final settlement unlocks Gate 3 exactly once.
    db._conn.execute("UPDATE buyer_ledger SET pending_amount='600.00',utr='123456789013' WHERE order_id=?",(order.id,)); db._conn.commit()
    confirmed = client.post(f"/api/buyer/orders/{order.id}/confirm-proof", headers=_leader_headers())
    assert confirmed.json()["payment_status"] == "fully_paid"
    assert db.get_order(order.id, group_id=GROUP_1_ID).buyerPaid is True
    audits = db.list_audit_events(group_id=GROUP_1_ID)
    assert any(event.action == "buyer_payment_gate3_unlocked" and event.entityId == order.id for event in audits)


def test_razorpay_payment_link_uses_exact_paise_and_supports_partial(monkeypatch) -> None:
    import app.api.routes as routes

    client, db = _client()
    ctx = RequestContext(user_id=MEMBER_G1_LEADER_ID, group_id=GROUP_1_ID, role="leader", is_mock_mode=True)
    order = db.create_order(CreateOrderInput(title="Link test", category="food", quantity=10, unit="jars", quotedRatePerUnit="100.00"), ctx=ctx)
    ledger_add(db, order.id, GROUP_1_ID, order.totalAmount)
    monkeypatch.setenv("RAZORPAY_KEY_ID", "rzp_test_demo")
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", "test-secret")
    captured = {}

    class Response:
        def raise_for_status(self): return None
        def json(self): return {"id":"plink_test_1","short_url":"https://rzp.io/i/test"}

    def fake_post(url, **kwargs):
        captured.update({"url":url,**kwargs})
        return Response()

    monkeypatch.setattr(routes.httpx, "post", fake_post)
    response = client.post(f"/api/v1/buyer/orders/{order.id}/razorpay-link", headers=_leader_headers(), json={"amount":"1000.00","allow_partial":True,"first_min_partial_amount":"300.00"})
    assert response.status_code == 200
    assert captured["json"]["amount"] == 100000
    assert captured["json"]["first_min_partial_amount"] == 30000
    saved = db._conn.execute("SELECT razorpay_link_url FROM buyer_ledger WHERE order_id=?",(order.id,)).fetchone()
    assert saved["razorpay_link_url"] == "https://rzp.io/i/test"


def test_buyer_profile_decoupled_from_member_b_and_persists_fields() -> None:
    from app.core.auth import DEMO_ACCOUNTS

    assert DEMO_ACCOUNTS["buyer"][0] != "22222222-2222-4222-8222-000000000004"
    client, _ = _client()
    update_res = client.put(
        "/api/profile/me",
        headers={"X-Demo-Role": "buyer"},
        json={
            "display_name": "Meera Institutional",
            "business_name": "Sahyadri Co-op",
            "email": "orders@sahyadri.example",
            "phone": "9823011299",
            "delivery_address": "MG Road, Pune",
            "gst_number": "27aabcu9603r1zm",
            "saved_shg_slugs": ["demo-enterprise-collective-a"],
        },
    )
    assert update_res.status_code == 200
    body = update_res.json()
    assert body["role"] == "buyer"
    assert body["canonical_role"] == "buyer"
    assert body["business_name"] == "Sahyadri Co-op"
    assert body["gst_number"] == "27AABCU9603R1ZM"
    # Zero SHG leader controls/fields leaked onto buyer profile
    assert body["shg_name"] == ""
    assert body["group_upi_id"] is None
    assert body["invite_codes"] == {}


def test_catalog_crud_and_hide_paused_items_from_public_storefront() -> None:
    client, _ = _client()
    created = client.post(
        "/api/storefronts/catalog",
        headers=_leader_headers(),
        json={
            "title": "Block-printed napkins",
            "category": "garments",
            "description": "Hand-printed cotton table napkins",
            "moq": 30,
            "approx_price_min": "120.00",
            "approx_price_max": "180.00",
            "sample_photos": ["/images/shg-garments.jpg"],
        },
    )
    assert created.status_code == 201
    item_id = created.json()["id"]

    # Pause item -> hidden from public storefront, still visible to leader manage
    patched = client.patch(
        f"/api/storefronts/catalog/{item_id}",
        headers=_leader_headers(),
        json={"is_active": False, "moq": 50},
    )
    assert patched.status_code == 200
    assert patched.json()["is_active"] is False and patched.json()["moq"] == 50

    public = client.get("/api/storefronts/demo-enterprise-collective-a").json()["catalog"]
    assert all(item["id"] != item_id for item in public)
    mine = client.get("/api/storefronts/my-catalog", headers=_leader_headers()).json()["catalog"]
    assert any(item["id"] == item_id for item in mine)

    deleted = client.delete(f"/api/storefronts/catalog/{item_id}", headers=_leader_headers())
    assert deleted.status_code == 204


def test_incoming_order_deterministic_precheck_and_buyer_quote_response() -> None:
    client, _ = _client()
    res = client.post(
        "/api/orders/incoming",
        headers={"X-Demo-Role": "buyer"},
        json={
            "order_source": "direct_app",
            "item": "Cotton Tote Bags",
            "category": "garments",
            "quantity": 20,
            "target_deadline": "2027-02-15",
            "budget": "1000.00",
            "buyer_name": "Priya",
            "buyer_contact": "9823011299",
            "shg_slug": "demo-enterprise-collective-a",
        },
    )
    assert res.status_code == 201
    data = res.json()
    # Immediate deterministic pre-check flags low budget against material + wage floor
    assert data["precheck_status"] == "review_required"
    assert data["precheck_result"]["budget_ok"] is False
    assert "below estimated fair floor" in data["precheck_result"]["pricing_agent"]
    assert "capacity" in data["precheck_result"]["allocation_agent"].lower()

    counter = client.post(
        f"/api/orders/incoming/{data['id']}/action",
        headers=_leader_headers(),
        json={
            "action": "counter_quote",
            "quote_total": "4500.00",
            "advance_pct": 30,
            "proposed_deadline": "2027-02-20",
            "reason": "Covers fair daily wages and cotton fabric",
        },
    )
    assert counter.status_code == 200
    assert counter.json()["status"] == "counter_quote_sent"
    assert counter.json()["advance_pct"] == 30

    accepted = client.post(
        f"/api/buyer/requests/{data['id']}/respond-quote",
        headers={"X-Demo-Role": "buyer"},
        json={"action": "accept"},
    )
    assert accepted.status_code == 200
    assert accepted.json()["status"] == "buyer_accepted"


def test_seeded_demo_buyer_orders_and_idempotency() -> None:
    from app.db.marketplace import DEMO_BUYER_USER_ID, DEMO_FOOD_ORDER_ID, seed_buyer_demo_data

    client, db = _client()
    # Calling seed again must remain strictly idempotent
    seed_buyer_demo_data(db)

    buyer_orders = client.get("/api/buyer/my-orders", headers={"X-Demo-Role": "buyer"})
    assert buyer_orders.status_code == 200
    rows = buyer_orders.json()
    assert len(rows) == 3

    statuses = {r["status"] for r in rows}
    assert statuses == {"incoming", "counter_quote_sent", "buyer_accepted"}

    incoming_row = next(r for r in rows if r["status"] == "incoming")
    assert incoming_row["precheck_result"].get("allocation_agent")
    assert incoming_row["precheck_result"].get("pricing_agent")

    quoted_row = next(r for r in rows if r["status"] == "counter_quote_sent")
    assert quoted_row["advance_pct"] == 30

    active_row = next(r for r in rows if r["status"] == "buyer_accepted")
    assert active_row["internal_order_id"] == DEMO_FOOD_ORDER_ID
    assert active_row["ledger"]["payment_status"] == "balance_due"
    assert len(active_row["ledger"]["receipts"]) == 1

    # QC proof photos uploaded by checker are visible in Buyer's evidence endpoint
    evidence = client.get(
        f"/api/buyer/orders/{DEMO_FOOD_ORDER_ID}/evidence",
        headers={"X-Demo-Role": "buyer"},
    )
    assert evidence.status_code == 200
    assert len(evidence.json()) == 2

    # Demo Buyer profile stats reflect exact connected totals
    profile = client.get("/api/profile/me", headers={"X-Demo-Role": "buyer"}).json()
    assert profile["user_id"] == DEMO_BUYER_USER_ID
    assert profile["buyer_stats"]["active_orders"] >= 2


def test_leader_only_order_notifications_and_role_scoping() -> None:
    client, _ = _client()

    # Non-leaders MUST receive 403 on incoming requests, receivables, and leader notifications
    for forbidden_role in ("member", "checker", "quality_checker", "buyer"):
        hdr = {"X-Demo-Role": forbidden_role}
        assert client.get("/api/orders/incoming", headers=hdr).status_code == 403
        assert client.get("/api/buyer/receivables", headers=hdr).status_code == 403
        assert client.get("/api/leader/notifications", headers=hdr).status_code == 403
        assert client.post("/api/leader/notifications/read-all", headers=hdr).status_code == 403

    before = client.get("/api/leader/notifications", headers=_leader_headers())
    assert before.status_code == 200
    initial_unread = before.json()["unread_count"]
    assert initial_unread >= 1

    # Buyer places a new order -> immediately creates unread Leader notification
    placed = client.post(
        "/api/orders/incoming",
        headers={"X-Demo-Role": "buyer"},
        json={
            "order_source": "direct_app",
            "item": "Organic Millet Flour Packs",
            "category": "food",
            "quantity": 30,
            "target_deadline": "2027-02-28",
            "budget": "4500.00",
            "buyer_name": "Sahyadri Eco Retail Co.",
            "buyer_contact": "9823011299",
            "shg_slug": "demo-enterprise-collective-a",
        },
    )
    assert placed.status_code == 201

    after = client.get("/api/leader/notifications", headers=_leader_headers()).json()
    assert after["unread_count"] == initial_unread + 1
    assert any(
        n["item"] == "Organic Millet Flour Packs" and n["quantity"] == 30 and not n["is_read"]
        for n in after["notifications"]
    )

    # Mark all read works for leader
    cleared = client.post("/api/leader/notifications/read-all", headers=_leader_headers())
    assert cleared.status_code == 200
    assert client.get("/api/leader/notifications", headers=_leader_headers()).json()["unread_count"] == 0
