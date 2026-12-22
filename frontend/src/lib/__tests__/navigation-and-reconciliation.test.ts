import { describe, expect, it } from "vitest";
import { isOfflineOrTransientError } from "../api";
import { calculateCostEstimate, type CostCalculatorInput } from "../engines";
import { marketplaceApi } from "../marketplace-api";
import { MOCK_ORDERS, MOCK_PROPOSALS } from "../mock-data";
import { MOCK_SEEDED_COST_SHEETS } from "../mock-store";
import { getLogoHomePath, getPublicPageReturnTarget } from "../role-access";

describe("Navigation return targets & no dead-end pages", () => {
  it("routes logo home based on auth state and role", () => {
    expect(getLogoHomePath("leader", false)).toBe("/");
    expect(getLogoHomePath("buyer", true)).toBe("/buyer");
    expect(getLogoHomePath("leader", true)).toBe("/orders");
    expect(getLogoHomePath("member", true)).toBe("/work-log");
    expect(getLogoHomePath("quality_checker", true)).toBe("/quality");
  });

  it("provides role-appropriate return links on public storefront and milestone pages", () => {
    // Guest
    expect(getPublicPageReturnTarget("buyer", false, "/shg/mahila-shakti-bachat-gat").href).toBe("/login");
    expect(getPublicPageReturnTarget("buyer", false, "/buyer/ord-1").labelKey).toBe("signInOrSwitch");

    // Buyer
    expect(getPublicPageReturnTarget("buyer", true, "/shg/mahila-shakti-bachat-gat")).toMatchObject({
      href: "/buyer",
      labelKey: "backToBuyerWorkspace",
    });
    expect(getPublicPageReturnTarget("buyer", true, "/buyer/ord-1")).toMatchObject({
      href: "/buyer/orders",
      labelKey: "backToMyOrders",
    });

    // Leader previewing storefront never gets sent to Buyer-only routes
    expect(getPublicPageReturnTarget("leader", true, "/shg/mahila-shakti-bachat-gat")).toMatchObject({
      href: "/storefront/manage",
      labelKey: "backToCatalog",
    });
    expect(getPublicPageReturnTarget("leader", true, "/buyer/ord-1")).toMatchObject({
      href: "/orders",
      labelKey: "backToOrders",
    });

    // Member & Quality Checker
    expect(getPublicPageReturnTarget("member", true, "/shg/mahila-shakti-bachat-gat")).toMatchObject({
      href: "/work-log",
      labelKey: "backToDashboard",
    });
    expect(getPublicPageReturnTarget("quality_checker", true, "/shg/mahila-shakti-bachat-gat")).toMatchObject({
      href: "/quality",
      labelKey: "backToDashboard",
    });
  });
});

describe("Seeded 3-order reconciliation & strict error propagation", () => {
  it("reconciles exact totals across MOCK_ORDERS, MOCK_PROPOSALS, and cost sheets", () => {
    const expectations = [
      { id: "10000000-0000-4000-8000-000000000101", cost: 17000, quote: 20400 },
      { id: "10000000-0000-4000-8000-000000000102", cost: 22000, quote: 26400 },
      { id: "10000000-0000-4000-8000-000000000103", cost: 13125, quote: 15750 },
    ];

    for (const exp of expectations) {
      const ord = MOCK_ORDERS.find((o) => o.id === exp.id)!;
      const prop = MOCK_PROPOSALS.find((p) => p.orderId === exp.id)!;
      const sheet = MOCK_SEEDED_COST_SHEETS[exp.id];
      const calc = calculateCostEstimate(sheet.breakdown!.formState as CostCalculatorInput);

      expect(Number(ord.totalAmount)).toBe(exp.quote);
      expect(Number(prop.totalCost)).toBe(exp.cost);
      expect(Number(prop.recommendedPrice)).toBe(exp.quote);
      expect(calc.totalCost).toBe(exp.cost);
      expect(calc.recommendedPrice).toBe(exp.quote);
    }
  });

  it("does not silently swallow non-network errors as offline fallback", () => {
    expect(isOfflineOrTransientError(new Error("Unexpected schema mismatch"))).toBe(false);
    expect(isOfflineOrTransientError(new TypeError("Failed to fetch"))).toBe(true);
  });

  it("rejects unknown storefront slug instead of falling back to the first SHG", async () => {
    await expect(
      marketplaceApi.getStorefrontBySlug("nonexistent-shg-slug-xyz")
    ).rejects.toThrow();
  });
});
