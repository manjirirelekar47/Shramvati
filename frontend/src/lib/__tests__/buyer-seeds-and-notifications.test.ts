import { beforeEach, describe, expect, it, vi } from "vitest";
import { marketplaceApi } from "../marketplace-api";

describe("Seeded Buyer Demo Data & Leader-Only Order Notifications", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_MOCK_MODE", "true");
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
        clear: () => {
          store.clear();
        },
      },
      dispatchEvent: () => true,
    });
  });

  it("pre-seeds 3 connected demo Buyer orders with receipt and QC proof photos", async () => {
    const orders = await marketplaceApi.listBuyerMyOrders({ role: "buyer" });
    expect(orders).toHaveLength(3);

    const statuses = new Set(orders.map((o) => o.status));
    expect(statuses.has("incoming")).toBe(true);
    expect(statuses.has("counter_quote_sent")).toBe(true);
    expect(statuses.has("buyer_accepted")).toBe(true);

    const quoted = orders.find((o) => o.status === "counter_quote_sent");
    expect(quoted?.advance_pct).toBe(30);

    const active = orders.find((o) => o.status === "buyer_accepted");
    expect(active?.ledger?.payment_status).toBe("balance_due");
    expect(active?.ledger?.receipts?.length).toBeGreaterThanOrEqual(1);
    expect(active?.internal_order_id).toBeTruthy();

    const photos = await marketplaceApi.getBuyerOrderEvidence(active!.internal_order_id!, {
      role: "buyer",
    });
    expect(photos.length).toBeGreaterThanOrEqual(2);
  });

  it("notifies only the Leader when a Buyer places a new order in mock mode", async () => {
    const initial = await marketplaceApi.listLeaderNotifications({ role: "leader" });
    expect(initial.unread_count).toBeGreaterThanOrEqual(1);

    await expect(
      marketplaceApi.listLeaderNotifications({ role: "member" })
    ).rejects.toThrow();
    await expect(
      marketplaceApi.listLeaderNotifications({ role: "quality_checker" })
    ).rejects.toThrow();
    await expect(
      marketplaceApi.listLeaderNotifications({ role: "buyer" })
    ).rejects.toThrow();

    await marketplaceApi.submitIncomingOrder(
      {
        order_source: "direct_app",
        shg_slug: "demo-enterprise-collective-a",
        item: "Handloom Cotton Scarves",
        category: "garments",
        quantity: 25,
        target_deadline: "2027-02-20",
        buyer_name: "Sahyadri Eco Retail Co.",
        buyer_contact: "9823011299",
        budget: "6500.00",
      },
      { role: "buyer" }
    );

    const after = await marketplaceApi.listLeaderNotifications({ role: "leader" });
    expect(after.unread_count).toBe(initial.unread_count + 1);
    expect(
      after.notifications.some(
        (n) => n.item === "Handloom Cotton Scarves" && n.quantity === 25 && !n.is_read
      )
    ).toBe(true);
  });
});
