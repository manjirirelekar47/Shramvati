"""End-to-end audit tests: 3 seeded orders reconciliation + full dynamic 4th order flow."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.db.database import ShramvatiDatabase, get_db
from app.main import create_app
from app.mocks.seed_data import (
    GROUP_1_ID,
    MEMBER_G1_MEMBER_ID,
    ORDER_G1_CRAFTS_ID,
    ORDER_G1_FOOD_ID,
    ORDER_G1_GARMENTS_ID,
)


def _client() -> tuple[TestClient, ShramvatiDatabase]:
    db = ShramvatiDatabase(":memory:")
    app = create_app()
    app.dependency_overrides[get_db] = lambda: db
    return TestClient(app), db


def test_all_three_seeded_orders_reconcile_across_orders_costing_proposals_receivables() -> None:
    client, _ = _client()
    leader = {"X-Demo-Role": "leader"}

    orders_by_id = {o["id"]: o for o in client.get("/api/orders", headers=leader).json()}
    proposals_by_order = {p["orderId"]: p for p in client.get("/api/proposals", headers=leader).json()}
    receivables_by_order = {r["order_id"]: r for r in client.get("/api/buyer/receivables", headers=leader).json()}

    expected = {
        ORDER_G1_GARMENTS_ID: ("17000.00", "20400.00", "MH-MWA-2026-GARMENT-Z2", "8000.00", "7000.00"),
        ORDER_G1_FOOD_ID: ("22000.00", "26400.00", "MH-MWA-2026-FOOD-Z2", "12000.00", "7200.00"),
        ORDER_G1_CRAFTS_ID: ("13125.00", "15750.00", "MH-MWA-2026-CRAFTS-Z2", "6300.00", "4800.00"),
    }

    for oid, (tot_cost, quote, notif_id, mat_tot, lab_tot) in expected.items():
        ord_row = orders_by_id[oid]
        assert ord_row["totalCost"] == tot_cost
        assert ord_row["fairQuote"] == quote

        ce = client.get(f"/api/orders/{oid}/cost-estimates", headers=leader).json()[0]
        assert ce["totalCost"] == tot_cost
        assert ce["recommendedPrice"] == quote
        assert ce["totalMaterialCost"] == mat_tot
        assert ce["totalLabourCost"] == lab_tot
        assert ce["notificationId"] == notif_id
        assert ce["leaderCoordinationFee"] == "300.00"
        assert ce["qcInspectionFee"] == "200.00"

        prop = proposals_by_order[oid]
        assert prop["totalCost"] == tot_cost
        assert prop["recommendedPrice"] == quote

    # Food order seeded receivable: 30% advance of 26400.00 = 7920.00, balance = 18480.00
    food_rec = receivables_by_order[ORDER_G1_FOOD_ID]
    assert food_rec["total_amount"] == "26400.00"
    assert food_rec["advance_paid"] == "7920.00"
    assert food_rec["balance_pending"] == "18480.00"

    # Crafts order seeded receivable: unpaid 15750.00
    crafts_rec = receivables_by_order[ORDER_G1_CRAFTS_ID]
    assert crafts_rec["total_amount"] == "15750.00"
    assert crafts_rec["advance_paid"] == "0.00"
    assert crafts_rec["balance_pending"] == "15750.00"


def test_dynamic_fourth_order_catalog_to_quote_ledger_and_gate3_unlock() -> None:
    client, db = _client()
    leader = {"X-Demo-Role": "leader"}
    buyer = {"X-Demo-Role": "buyer"}

    # 1. Leader adds a real new catalog item; public storefront reflects it immediately.
    cat_resp = client.post(
        "/api/storefronts/catalog",
        json={
            "title": "Cold-Pressed Kokum Syrup Bottles",
            "category": "food_products",
            "description": "500ml Konkan kokum concentrate in amber glass bottles.",
            "moq": 40,
            "approx_price_min": "180.00",
            "approx_price_max": "220.00",
            "sample_photos": [],
            "is_active": True,
        },
        headers=leader,
    )
    assert cat_resp.status_code in (200, 201)

    sf_resp = client.get("/api/storefronts/mahila-shakti-bachat-gat")
    assert sf_resp.status_code == 200
    sf = sf_resp.json()
    assert sf["member_count"] > 0
    assert any(it["title"] == "Cold-Pressed Kokum Syrup Bottles" for it in sf["catalog"])

    # 2. Buyer submits bulk order -> AI pre-check computes dynamically.
    inc_resp = client.post(
        "/api/v1/orders/incoming",
        json={
            "order_source": "direct_app",
            "shg_slug": "mahila-shakti-bachat-gat",
            "item": "Cold-Pressed Kokum Syrup Bottles",
            "category": "food_products",
            "quantity": 60,
            "target_deadline": "2027-02-15",
            "budget": "15000.00",
            "buyer_name": "Konkan Fresh Mart",
            "buyer_contact": "9822001122",
        },
        headers=buyer,
    )
    assert inc_resp.status_code == 201
    inc = inc_resp.json()
    assert inc["precheck_result"]["capacity_ok"] is True

    # 3. Leader accepts & converts to internal order.
    act_resp = client.post(
        f"/api/v1/orders/incoming/{inc['id']}/action",
        json={
            "action": "accept_quote",
            "quote_total": "14400.00",
            "advance_pct": 30,
        },
        headers=leader,
    )
    assert act_resp.status_code == 200
    new_oid = act_resp.json()["internal_order_id"]
    assert new_oid

    # 4. Leader saves Fair-Cost sheet -> Cost = 60*80 (4800) + 4800 labour + 1100 base exp + 500 fees = 11200; 25% markup = 14000
    ce_resp = client.post(
        f"/api/orders/{new_oid}/cost-estimate",
        json={
            "orderQuantity": 60,
            "materials": [
                {"name": "Fresh Kokum Extract & Cane Sugar", "quantity": 60, "unit": "bottles", "rate": 60},
                {"name": "Amber Glass Bottles & Caps", "quantity": 60, "unit": "bottles", "rate": 20},
            ],
            "labourTotal": 4800,
            "packagingCost": 400,
            "transportCost": 400,
            "utilitiesCost": 100,
            "sharedOverheadCost": 200,
            "leaderCoordinationFee": 300,
            "qcInspectionFee": 200,
            "expectedWastagePct": 0,
            "pricingMode": "markup",
            "targetPct": 25,
            "buyerOffer": 14400,
            "estimatedPersonDays": 10,
            "skillLevel": "semi_skilled",
        },
        headers=leader,
    )
    assert ce_resp.status_code == 201
    ce = ce_resp.json()
    assert ce["totalCost"] == "11200.00"
    assert ce["recommendedPrice"] == "14000.00"
    assert ce["notificationId"] == "MH-MWA-2026-FOOD-Z2"

    # Unpaid buyer ledger syncs automatically to new exact quote 14000.00
    recs = {r["order_id"]: r for r in client.get("/api/buyer/receivables", headers=leader).json()}
    assert recs[new_oid]["total_amount"] == "14000.00"
    assert recs[new_oid]["balance_pending"] == "14000.00"

    # 5. Work log + full UTR payment proof + Leader confirmation -> Gate 3 unlocks dynamically.
    wl_resp = client.post(
        "/api/work-logs",
        json={
            "orderId": new_oid,
            "memberId": MEMBER_G1_MEMBER_ID,
            "taskName": "Bottling & labeling",
            "quantity": 60,
            "unitLabel": "bottles",
            "source": "keypad",
            "language": "en",
        },
        headers={"X-Demo-Role": "member"},
    )
    assert wl_resp.status_code in (200, 201)

    proof_resp = client.post(
        f"/api/buyer/orders/{new_oid}/payment-proof",
        json={"amount": "14000.00", "utr": "556677889900"},
        headers=buyer,
    )
    assert proof_resp.status_code == 200

    confirm_resp = client.post(
        f"/api/buyer/orders/{new_oid}/confirm-proof",
        headers=leader,
    )
    assert confirm_resp.status_code == 200
    assert confirm_resp.json()["payment_status"] == "fully_paid"

    updated = db.get_order(new_oid, group_id=GROUP_1_ID)
    assert updated is not None
    assert updated.buyerPaid is True
    assert updated.totalCost == "11200.00"
    assert updated.fairQuote == "14000.00"
