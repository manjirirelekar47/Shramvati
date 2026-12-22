"""Regression tests for per-order persisted Fair-Cost Calculator sheets."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.db.database import ShramvatiDatabase, get_db
from app.main import create_app
from app.mocks.seed_data import (
    GROUP_1_ID,
    ORDER_G1_CRAFTS_ID,
    ORDER_G1_FOOD_ID,
    ORDER_G1_GARMENTS_ID,
)


def _client() -> tuple[TestClient, ShramvatiDatabase]:
    db = ShramvatiDatabase(":memory:")
    app = create_app()
    app.dependency_overrides[get_db] = lambda: db
    return TestClient(app), db


def _leader_headers() -> dict[str, str]:
    return {"X-Demo-Role": "leader"}


def test_seeded_orders_have_distinct_cost_sheets_and_category_wage_notifications() -> None:
    client, _ = _client()
    headers = _leader_headers()

    r101 = client.get(f"/api/orders/{ORDER_G1_GARMENTS_ID}/cost-estimates", headers=headers)
    assert r101.status_code == 200
    est101 = r101.json()[0]
    assert est101["totalCost"] == "17000.00"
    assert est101["recommendedPrice"] == "20400.00"
    assert est101["totalMaterialCost"] == "8000.00"
    assert est101["totalLabourCost"] == "7000.00"
    assert est101["leaderCoordinationFee"] == "300.00"
    assert est101["qcInspectionFee"] == "200.00"
    assert est101["notificationId"] == "MH-MWA-2026-GARMENT-Z2"
    assert est101["wageFloorCheck"]["notification_id"] == "MH-MWA-2026-GARMENT-Z2"
    assert len(est101["materials"]) == 1

    r102 = client.get(f"/api/orders/{ORDER_G1_FOOD_ID}/cost-estimates", headers=headers)
    assert r102.status_code == 200
    est102 = r102.json()[0]
    assert est102["totalCost"] == "22000.00"
    assert est102["recommendedPrice"] == "26400.00"
    assert est102["totalMaterialCost"] == "12000.00"
    assert est102["totalLabourCost"] == "7200.00"
    assert est102["sharedOverheadCost"] == "300.00"
    assert est102["leaderCoordinationFee"] == "300.00"
    assert est102["qcInspectionFee"] == "200.00"
    assert est102["notificationId"] == "MH-MWA-2026-FOOD-Z2"
    assert est102["wageFloorCheck"]["notification_id"] == "MH-MWA-2026-FOOD-Z2"
    assert len(est102["materials"]) == 2
    assert est102["materials"][0]["quantity"] == 120
    assert est102["materials"][0]["rate"] == 75.0
    assert est102["materials"][1]["rate"] == 25.0

    r103 = client.get(f"/api/orders/{ORDER_G1_CRAFTS_ID}/cost-estimates", headers=headers)
    assert r103.status_code == 200
    est103 = r103.json()[0]
    assert est103["totalCost"] == "13125.00"
    assert est103["recommendedPrice"] == "15750.00"
    assert est103["totalMaterialCost"] == "6300.00"
    assert est103["totalLabourCost"] == "4800.00"
    assert est103["sharedOverheadCost"] == "250.00"
    assert est103["leaderCoordinationFee"] == "300.00"
    assert est103["qcInspectionFee"] == "200.00"
    assert est103["notificationId"] == "MH-MWA-2026-CRAFTS-Z2"
    assert est103["wageFloorCheck"]["notification_id"] == "MH-MWA-2026-CRAFTS-Z2"
    assert len(est103["materials"]) == 2
    assert est103["materials"][0]["rate"] == 55.0
    assert est103["materials"][1]["rate"] == 15.0


def test_new_order_starts_without_saved_cost_sheet_and_persists_modified_quote() -> None:
    client, db = _client()
    headers = _leader_headers()

    create_resp = client.post(
        "/api/orders",
        json={
            "title": "Herbal Neem Soap Bars",
            "buyerName": "Satara Wellness Store",
            "category": "personal_care",
            "deadlineDays": 14,
            "items": [
                {
                    "productCategoryId": "personal_care",
                    "productName": "Herbal Neem Soap Bars",
                    "quantity": 50,
                    "unit": {"id": "pcs", "label": "pieces", "abbreviation": "pcs"},
                    "qualityChecklist": [],
                }
            ],
        },
        headers=headers,
    )
    assert create_resp.status_code == 201
    new_order_id = create_resp.json()["id"]

    # Must NOT return Tote Bag data or any default estimate before saving.
    empty_resp = client.get(f"/api/orders/{new_order_id}/cost-estimates", headers=headers)
    assert empty_resp.status_code == 200
    assert empty_resp.json() == []

    # Save a real cost estimate with leader/QC fees and personal_care category.
    save_resp = client.post(
        f"/api/orders/{new_order_id}/cost-estimate",
        json={
            "orderQuantity": 50,
            "materials": [
                {"name": "Cold-Pressed Soap Base", "quantity": 50, "unit": "bars", "rate": 40},
                {"name": "Neem Oil & Essential Extracts", "quantity": 50, "unit": "ml", "rate": 10},
            ],
            "labourTotal": 2500,
            "packagingCost": 300,
            "transportCost": 200,
            "utilitiesCost": 100,
            "sharedOverheadCost": 200,
            "leaderCoordinationFee": 300,
            "qcInspectionFee": 200,
            "expectedWastagePct": 0,
            "pricingMode": "markup",
            "targetPct": 25,
            "buyerOffer": 8000,
            "estimatedPersonDays": 5,
            "skillLevel": "semi_skilled",
        },
        headers=headers,
    )
    assert save_resp.status_code == 201
    saved = save_resp.json()
    # Cost: 2500 mat + 2500 labour + 800 base expenses + 500 fees = 6300
    assert saved["totalCost"] == "6300.00"
    assert saved["recommendedPrice"] == "7875.00"
    assert saved["sharedOverheadCost"] == "200.00"
    assert saved["leaderCoordinationFee"] == "300.00"
    assert saved["qcInspectionFee"] == "200.00"
    assert saved["notificationId"] == "MH-MWA-2026-HERBAL-Z2"
    assert saved["wageFloorCheck"]["notification_id"] == "MH-MWA-2026-HERBAL-Z2"
    assert len(saved["materials"]) == 2

    # Order summary updates in DB.
    updated_order = db.get_order(new_order_id, group_id=GROUP_1_ID)
    assert updated_order is not None
    assert updated_order.totalCost == "6300.00"
    assert updated_order.fairQuote == "7875.00"

    # Re-reading returns persisted v1 sheet with fees & materials intact.
    reloaded = client.get(f"/api/orders/{new_order_id}/cost-estimates", headers=headers)
    assert reloaded.status_code == 200
    latest = reloaded.json()[0]
    assert latest["version"] == 1
    assert latest["totalCost"] == "6300.00"
    assert latest["recommendedPrice"] == "7875.00"
    assert latest["leaderCoordinationFee"] == "300.00"
    assert latest["qcInspectionFee"] == "200.00"
    assert latest["notificationId"] == "MH-MWA-2026-HERBAL-Z2"
