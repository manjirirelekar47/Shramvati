import { beforeEach, describe, expect, it } from "vitest";
import {
  calculateCostEstimate,
  getWageNotificationForCategory,
  type CostCalculatorInput,
} from "../engines";
import {
  clearAllMockStoreData,
  MOCK_SEEDED_COST_SHEETS,
  readMockCostingSnapshots,
  saveMockCostingSnapshot,
} from "../mock-store";

describe("Fair-Cost Calculator per-order sheets & category wage floors", () => {
  beforeEach(() => {
    clearAllMockStoreData();
  });

  it("maps order categories to matching Maharashtra wage-floor notifications", () => {
    expect(getWageNotificationForCategory("garments").notificationId).toBe(
      "MH-MWA-2026-GARMENT-Z2"
    );
    expect(getWageNotificationForCategory("food").notificationId).toBe(
      "MH-MWA-2026-FOOD-Z2"
    );
    expect(getWageNotificationForCategory("food_products").notificationId).toBe(
      "MH-MWA-2026-FOOD-Z2"
    );
    expect(getWageNotificationForCategory("crafts").notificationId).toBe(
      "MH-MWA-2026-CRAFTS-Z2"
    );
    expect(getWageNotificationForCategory("handicrafts").notificationId).toBe(
      "MH-MWA-2026-CRAFTS-Z2"
    );
    expect(getWageNotificationForCategory("bags_packaging").notificationId).toBe(
      "MH-MWA-2026-PACKAGING-Z2"
    );
    expect(getWageNotificationForCategory("handloom_textiles").notificationId).toBe(
      "MH-MWA-2026-HANDLOOM-Z2"
    );
    expect(getWageNotificationForCategory("personal_care").notificationId).toBe(
      "MH-MWA-2026-HERBAL-Z2"
    );
    expect(getWageNotificationForCategory("other").notificationId).toBe(
      "MH-MWA-2026-SHG-Z2"
    );
  });

  it("recomputes exact seeded totals and notifications for ORD-2026-101, 102, and 103", () => {
    const o101 = MOCK_SEEDED_COST_SHEETS["10000000-0000-4000-8000-000000000101"];
    const r101 = calculateCostEstimate(
      o101.breakdown!.formState as CostCalculatorInput
    );
    expect(r101.totalMaterialCost).toBe(8000);
    expect(r101.totalLabourCost).toBe(7000);
    expect(r101.totalCost).toBe(17000);
    expect(r101.recommendedPrice).toBe(20400);
    expect(r101.wageFloorCheck?.notificationId).toBe("MH-MWA-2026-GARMENT-Z2");

    const o102 = MOCK_SEEDED_COST_SHEETS["10000000-0000-4000-8000-000000000102"];
    const r102 = calculateCostEstimate(
      o102.breakdown!.formState as CostCalculatorInput
    );
    expect(r102.totalMaterialCost).toBe(12000);
    expect(r102.totalLabourCost).toBe(7200);
    expect(r102.totalCost).toBe(22000);
    expect(r102.recommendedPrice).toBe(26400);
    expect(r102.wageFloorCheck?.notificationId).toBe("MH-MWA-2026-FOOD-Z2");

    const o103 = MOCK_SEEDED_COST_SHEETS["10000000-0000-4000-8000-000000000103"];
    const r103 = calculateCostEstimate(
      o103.breakdown!.formState as CostCalculatorInput
    );
    expect(r103.totalMaterialCost).toBe(6300);
    expect(r103.totalLabourCost).toBe(4800);
    expect(r103.totalCost).toBe(13125);
    expect(r103.recommendedPrice).toBe(15750);
    expect(r103.wageFloorCheck?.notificationId).toBe("MH-MWA-2026-CRAFTS-Z2");
  });

  it("returns empty snapshots for a brand-new order and persists saved formState", () => {
    const newId = "custom-order-999";
    expect(readMockCostingSnapshots(newId)).toEqual([]);

    saveMockCostingSnapshot(
      {
        version: 1,
        createdAt: "just now",
        orderId: newId,
        orderName: "Turmeric Powder Pouches",
        orderQuantity: 40,
        totalCost: 5200,
        recommendedPrice: 6240,
        buyerOffer: 6000,
        status: "below_target",
        breakdown: {
          formState: {
            orderName: "Turmeric Powder Pouches",
            orderQuantity: 40,
            category: "food_products",
            materials: [
              { id: "m1", name: "Organic Turmeric", quantity: 40, unit: "kg", rate: 60 },
            ],
            labourTotal: 2000,
          },
        },
      },
      newId
    );

    const saved = readMockCostingSnapshots(newId);
    expect(saved).toHaveLength(1);
    expect(saved[0].orderName).toBe("Turmeric Powder Pouches");
    expect((saved[0].breakdown?.formState as { category: string }).category).toBe(
      "food_products"
    );
  });
});
