"use client";

import { apiRequest, isMockModeEnabled, isOfflineOrTransientError } from "./api";
import type {
  BuyerEvidencePhoto,
  BuyerOrderItem,
  BuyerReceivableRow,
  IncomingOrderRequest,
  IncomingPrecheckResult,
  LeaderNotificationItem,
  LeaderNotificationsResponse,
  PaymentReceiptItem,
  PublicShgSummary,
  StorefrontCatalogItem,
  StorefrontDetail,
} from "@/types/api";

const MOCK_CATALOG_KEY = "shramvati_mock_catalog_v1";
const MOCK_INCOMING_KEY = "shramvati_mock_incoming_v1";
const MOCK_RECEIVABLES_KEY = "shramvati_mock_receivables_v1";
const MOCK_LEADER_NOTIFS_KEY = "shramvati_mock_leader_notifications_v1";
export const INCOMING_REQUESTS_CHANGED_EVENT = "shramvati:incoming-changed";

const DEMO_BUYER_USER_ID = "22222222-2222-4222-8222-000000000099";
const DEMO_FOOD_ORDER_ID = "10000000-0000-4000-8000-000000000102";
const DEMO_CRAFTS_ORDER_ID = "10000000-0000-4000-8000-000000000103";

const DEFAULT_DEMO_SLUG = "mahila-shakti-bachat-gat";
const DEFAULT_DEMO_GROUP_ID = "11111111-1111-4111-8111-000000000001";
const LEGACY_DEMO_SLUG_ALIASES: Record<string, string> = {
  "demo-enterprise-collective-a": DEFAULT_DEMO_GROUP_ID,
  "demo-enterprise-collective-b": "11111111-1111-4111-8111-000000000002",
};

function notifyIncomingChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(INCOMING_REQUESTS_CHANGED_EVENT));
  }
}

/** Exact paise integer conversion to avoid floating-point drift. */
export function toPaise(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  const cleaned = String(value).replace(/[^0-9.-]/g, "");
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(cleaned);
  if (!match) return 0;
  const sign = match[1] === "-" ? -1 : 1;
  const rupees = parseInt(match[2], 10);
  const fracRaw = (match[3] ?? "").padEnd(3, "0");
  const paiseBase = parseInt(fracRaw.slice(0, 2), 10);
  const roundUp = parseInt(fracRaw[2] ?? "0", 10) >= 5 ? 1 : 0;
  return sign * (rupees * 100 + paiseBase + roundUp);
}

export function fromPaise(paise: number): string {
  const safe = Math.round(paise);
  const sign = safe < 0 ? "-" : "";
  const abs = Math.abs(safe);
  const rupees = Math.floor(abs / 100);
  const rem = String(abs % 100).padStart(2, "0");
  return `${sign}${rupees}.${rem}`;
}

export function formatInrExact(value: string | number | null | undefined): string {
  const paise = toPaise(value);
  const rupees = Math.floor(Math.abs(paise) / 100);
  const rem = String(Math.abs(paise) % 100).padStart(2, "0");
  const formatted = rupees.toLocaleString("en-IN");
  return `${paise < 0 ? "-" : ""}₹${formatted}.${rem}`;
}

const DEFAULT_STOREFRONTS: PublicShgSummary[] = [
  {
    id: DEFAULT_DEMO_GROUP_ID,
    name: "Mahila Shakti Bachat Gat",
    slug: DEFAULT_DEMO_SLUG,
    village_area: "Baramati, Pune",
    group_upi_id: "shramvati.shg@upi",
    member_count: 6,
    active_items: 4,
  },
  {
    id: "11111111-1111-4111-8111-000000000002",
    name: "Savita Mahila Bachat Gat",
    slug: "savita-mahila-bachat-gat",
    village_area: "Satara, Maharashtra",
    group_upi_id: "savita.shg@upi",
    member_count: 8,
    active_items: 2,
  },
  {
    id: "11111111-1111-4111-8111-000000000003",
    name: "Karveer Udyogini Mahila Gat",
    slug: "karveer-udyogini-mahila-gat",
    village_area: "Kolhapur, Maharashtra",
    group_upi_id: "karveer.shg@upi",
    member_count: 10,
    active_items: 2,
  },
  {
    id: "11111111-1111-4111-8111-000000000004",
    name: "Godavari Swayam Sahayata Gat",
    slug: "godavari-swayam-sahayata-gat",
    village_area: "Nashik, Maharashtra",
    group_upi_id: "godavari.shg@upi",
    member_count: 7,
    active_items: 2,
  },
];

const DEFAULT_CATALOG: StorefrontCatalogItem[] = [
  {
    id: "cat-tote-01",
    group_id: DEFAULT_DEMO_GROUP_ID,
    title: "Stitched cotton tote bags",
    category: "bags_packaging",
    description:
      "Reusable 220 GSM hand-stitched cotton tote bags with reinforced handles and print-ready panels.",
    moq: 25,
    approx_price_min: "180.00",
    approx_price_max: "260.00",
    sample_photos: ["/images/shg-garments.jpg"],
    is_active: true,
    updated_at: "2026-12-10T08:00:00Z",
  },
  {
    id: "cat-spice-02",
    group_id: DEFAULT_DEMO_GROUP_ID,
    title: "Small-batch spice jars",
    category: "food_products",
    description:
      "Hygienically packed masala and pickle jars prepared by certified SHG food units.",
    moq: 40,
    approx_price_min: "90.00",
    approx_price_max: "135.00",
    sample_photos: ["/images/shg-food.jpg"],
    is_active: true,
    updated_at: "2026-12-10T08:00:00Z",
  },
  {
    id: "cat-basket-03",
    group_id: DEFAULT_DEMO_GROUP_ID,
    title: "Woven gift baskets",
    category: "festive_gifting",
    description:
      "Handwoven bamboo and jute festive hampers ideal for institutional gifting.",
    moq: 20,
    approx_price_min: "240.00",
    approx_price_max: "380.00",
    sample_photos: ["/images/shg-crafts.jpg"],
    is_active: true,
    updated_at: "2026-12-10T08:00:00Z",
  },
  {
    id: "cat-kurta-04",
    group_id: DEFAULT_DEMO_GROUP_ID,
    title: "Tailored cotton kurtas",
    category: "garments",
    description:
      "Breathable hand-finished cotton kurtas and uniforms stitched to size charts with double-lock seams.",
    moq: 30,
    approx_price_min: "320.00",
    approx_price_max: "490.00",
    sample_photos: ["/images/shg-garments.jpg"],
    is_active: true,
    updated_at: "2026-12-10T08:00:00Z",
  },
  {
    id: "cat-handloom-05",
    group_id: "11111111-1111-4111-8111-000000000002",
    title: "Handloom table runners & napkins",
    category: "handloom_textiles",
    description:
      "Powerloom-free handwoven cotton dining sets in natural indigo and ochre shades.",
    moq: 20,
    approx_price_min: "260.00",
    approx_price_max: "410.00",
    sample_photos: ["/images/shg-garments.jpg"],
    is_active: true,
    updated_at: "2026-12-10T08:00:00Z",
  },
  {
    id: "cat-turmeric-06",
    group_id: "11111111-1111-4111-8111-000000000002",
    title: "Cold-pressed turmeric & chilli packs",
    category: "food_products",
    description:
      "Sun-dried farm-sourced spices stone-ground and sealed in food-grade stand-up pouches.",
    moq: 50,
    approx_price_min: "85.00",
    approx_price_max: "140.00",
    sample_photos: ["/images/shg-food.jpg"],
    is_active: true,
    updated_at: "2026-12-10T08:00:00Z",
  },
  {
    id: "cat-soap-07",
    group_id: "11111111-1111-4111-8111-000000000003",
    title: "Herbal neem & tulsi soap bars",
    category: "personal_care",
    description:
      "Small-batch cold-process herbal bath bars wrapped in unbleached kraft sleeves.",
    moq: 40,
    approx_price_min: "55.00",
    approx_price_max: "95.00",
    sample_photos: ["/images/shg-crafts.jpg"],
    is_active: true,
    updated_at: "2026-12-10T08:00:00Z",
  },
  {
    id: "cat-terracotta-08",
    group_id: "11111111-1111-4111-8111-000000000003",
    title: "Handcrafted terracotta home decor",
    category: "handicrafts",
    description:
      "Kiln-fired clay planters, urli bowls, and desk organizers painted with mineral pigments.",
    moq: 25,
    approx_price_min: "170.00",
    approx_price_max: "290.00",
    sample_photos: ["/images/shg-crafts.jpg"],
    is_active: true,
    updated_at: "2026-12-10T08:00:00Z",
  },
  {
    id: "cat-folder-09",
    group_id: "11111111-1111-4111-8111-000000000004",
    title: "Eco jute conference folders",
    category: "bags_packaging",
    description:
      "Sturdy laminated jute folders and drawstring pouches suited for workshops and summits.",
    moq: 30,
    approx_price_min: "140.00",
    approx_price_max: "220.00",
    sample_photos: ["/images/shg-garments.jpg"],
    is_active: true,
    updated_at: "2026-12-10T08:00:00Z",
  },
  {
    id: "cat-hamper-10",
    group_id: "11111111-1111-4111-8111-000000000004",
    title: "Diwali corporate hamper boxes",
    category: "festive_gifting",
    description:
      "Curated eco-box containing handcrafted diyas, spice sachets, and cotton table mats.",
    moq: 25,
    approx_price_min: "450.00",
    approx_price_max: "720.00",
    sample_photos: ["/images/shg-crafts.jpg"],
    is_active: true,
    updated_at: "2026-12-10T08:00:00Z",
  },
];

function readMockJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeMockJson<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors
  }
}

function computeMockPrecheck(input: {
  item: string;
  category: string;
  quantity: number;
  target_deadline: string;
  budget?: string;
}): { status: string; result: IncomingPrecheckResult } {
  const cat = input.category.trim().toLowerCase();
  const materialPerUnitPaise =
    cat === "food" || cat === "food_products"
      ? 5500
      : cat === "handicrafts"
      ? 12000
      : cat === "bags_packaging"
      ? 6500
      : cat === "handloom_textiles"
      ? 15000
      : cat === "personal_care"
      ? 7000
      : cat === "festive_gifting"
      ? 13500
      : 9500;
  const unitsPerDay =
    cat === "food" || cat === "food_products"
      ? 14
      : cat === "handicrafts"
      ? 5
      : cat === "bags_packaging" || cat === "personal_care"
      ? 12
      : cat === "handloom_textiles"
      ? 4
      : cat === "festive_gifting"
      ? 6
      : 8;
  const materialTotal = materialPerUnitPaise * input.quantity;
  const personDays = Math.max(1, Math.ceil((input.quantity / unitsPerDay) * 10) / 10);
  const wageFloorTotal = Math.round(personDays * 42000);
  const minFair = materialTotal + wageFloorTotal;
  const budgetPaise = input.budget ? toPaise(input.budget) : 0;
  const freeCap = 140;
  const capOk = freeCap >= input.quantity;
  const budgetOk = budgetPaise > 0 ? budgetPaise >= minFair : null;
  const due = new Date(input.target_deadline);
  const daysRem = Math.max(1, Math.ceil((due.getTime() - Date.now()) / 86400000) || 7);

  return {
    status: capOk && budgetOk !== false ? "ready" : "review_required",
    result: {
      deadline_parseable: true,
      days_remaining: daysRem,
      budget_provided: budgetPaise > 0,
      available_capacity: freeCap,
      available_members: 4,
      capacity_ok: capOk,
      estimated_material_cost: fromPaise(materialTotal),
      estimated_wage_floor_cost: fromPaise(wageFloorTotal),
      estimated_person_days: String(personDays),
      statutory_daily_wage_floor: "420.00",
      minimum_fair_total: fromPaise(minFair),
      minimum_fair_per_unit: fromPaise(Math.round(minFair / Math.max(1, input.quantity))),
      budget_ok: budgetOk,
      budget_shortfall: budgetOk === false ? fromPaise(minFair - budgetPaise) : null,
      intake_agent: `Parsed ${input.quantity} units of ${input.item} (${input.category}), due in ${daysRem} day(s).`,
      pricing_agent:
        budgetOk === true
          ? `Budget ${formatInrExact(budgetPaise / 100)} covers materials + ₹420/day wage floor (${formatInrExact(minFair / 100)}).`
          : budgetOk === false
          ? `Budget is ${formatInrExact((minFair - budgetPaise) / 100)} below fair minimum (${formatInrExact(minFair / 100)}).`
          : `Estimated fair floor is ${formatInrExact(minFair / 100)} (materials + ₹420/day wage floor).`,
      allocation_agent: capOk
        ? `SHG has ${freeCap} free units across 4 available members (sufficient for ${input.quantity} units).`
        : `Short by ${input.quantity - freeCap} units across 4 available members. Consider extending deadline.`,
    },
  };
}

const DEMO_INCOMING_SEED: IncomingOrderRequest[] = [
  {
    id: "40000000-0000-4000-8000-000000000101",
    internal_order_id: null,
    shg_slug: DEFAULT_DEMO_SLUG,
    shg_name: "Mahila Shakti Bachat Gat",
    order_source: "direct_app",
    item: "Handwoven Jute Conference Kits",
    category: "handicrafts",
    quantity: 40,
    target_deadline: "2027-01-25",
    reference_photo_url: "/images/shg-crafts.jpg",
    delivery_notes: "Custom printed jute folders with cotton drawstring pouches.",
    delivery_address: "MG Road, Shivajinagar, Pune, Maharashtra 411005",
    buyer_contact: "9823011299",
    buyer_name: "Sahyadri Eco Retail Co.",
    buyer_user_id: DEMO_BUYER_USER_ID,
    budget: "16000.00",
    buyer_actor_role: "buyer",
    is_self_shg_order: false,
    conflict_of_interest_note: null,
    precheck_status: "ready",
    precheck_result: {
      deadline_parseable: true,
      days_remaining: 21,
      budget_provided: true,
      available_capacity: 140,
      available_members: 4,
      capacity_ok: true,
      estimated_material_cost: "4800.00",
      estimated_wage_floor_cost: "3360.00",
      estimated_person_days: "8.0",
      statutory_daily_wage_floor: "420.00",
      minimum_fair_total: "8160.00",
      minimum_fair_per_unit: "204.00",
      budget_ok: true,
      budget_shortfall: "0.00",
      intake_agent: "Parsed 40 units of Handwoven Jute Conference Kits (handicrafts), due in 21 day(s).",
      pricing_agent: "Budget ₹16000.00 covers estimated materials (₹4800.00) + wage floor (₹3360.00 at ₹420.00/day).",
      allocation_agent: "SHG has 140 free units across 4 available members (sufficient for 40 units).",
    },
    status: "incoming",
    created_at: "2026-12-19T10:00:00Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000102",
    internal_order_id: DEMO_CRAFTS_ORDER_ID,
    shg_slug: DEFAULT_DEMO_SLUG,
    shg_name: "Mahila Shakti Bachat Gat",
    order_source: "direct_app",
    item: "Hand-Painted Terracotta Planters",
    category: "handicrafts",
    quantity: 90,
    target_deadline: "2027-01-15",
    reference_photo_url: "/images/shg-crafts.jpg",
    delivery_notes: "Protective paper-pulp sleeves for each planter.",
    delivery_address: "MG Road, Shivajinagar, Pune, Maharashtra 411005",
    buyer_contact: "9823011299",
    buyer_name: "Sahyadri Eco Retail Co.",
    buyer_user_id: DEMO_BUYER_USER_ID,
    budget: "15750.00",
    buyer_actor_role: "buyer",
    is_self_shg_order: false,
    conflict_of_interest_note: null,
    precheck_status: "ready",
    precheck_result: {
      capacity_ok: true,
      budget_ok: true,
      leader_action: "counter_quote",
      leader_reason: "Includes kiln firing, mineral pigments, and 30% advance for raw clay.",
      quote_total: "15750.00",
      advance_pct: 30,
      proposed_deadline: "2027-01-15",
      allocation_agent: "SHG has 140 free units across 4 available members.",
      pricing_agent: "Quote covers raw clay, pigments, and fair daily wage floor.",
    },
    status: "counter_quote_sent",
    advance_pct: 30,
    proposed_deadline: "2027-01-15",
    quote_total: "15750.00",
    created_at: "2026-12-17T09:00:00Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000103",
    internal_order_id: DEMO_FOOD_ORDER_ID,
    shg_slug: DEFAULT_DEMO_SLUG,
    shg_name: "Mahila Shakti Bachat Gat",
    order_source: "direct_app",
    item: "Mango Pickle Jars & Spice Blends",
    category: "food",
    quantity: 120,
    target_deadline: "2027-01-05",
    reference_photo_url: "/images/shg-food.jpg",
    delivery_notes: "Tamper-evident shrink neck seals required before dispatch.",
    delivery_address: "MG Road, Shivajinagar, Pune, Maharashtra 411005",
    buyer_contact: "9823011299",
    buyer_name: "Sahyadri Eco Retail Co.",
    buyer_user_id: DEMO_BUYER_USER_ID,
    budget: "26400.00",
    buyer_actor_role: "buyer",
    is_self_shg_order: false,
    conflict_of_interest_note: null,
    precheck_status: "ready",
    precheck_result: {
      capacity_ok: true,
      budget_ok: true,
      leader_action: "accept_quote",
      quote_total: "26400.00",
      advance_pct: 30,
      allocation_agent: "Capacity verified across food unit members.",
      pricing_agent: "Covers ingredients, glass jars, and statutory wage floor.",
    },
    status: "buyer_accepted",
    advance_pct: 30,
    proposed_deadline: "2027-01-05",
    quote_total: "26400.00",
    created_at: "2026-12-12T08:00:00Z",
  },
];

const DEMO_RECEIVABLES_SEED: BuyerReceivableRow[] = [
  {
    order_id: DEMO_CRAFTS_ORDER_ID,
    order_code: "ORD-2026-103",
    buyer_name: "Sahyadri Eco Retail Co.",
    buyer_contact: "9823011299",
    order: "Hand-Painted Terracotta Planters",
    quantity: 90,
    shg_name: "Mahila Shakti Bachat Gat",
    shg_upi_id: "shramvati.shg@upi",
    total_amount: "15750.00",
    advance_paid: "0.00",
    balance_pending: "15750.00",
    advance_pct: 30,
    payment_status: "unpaid",
    receipts: [],
    updated_at: "2026-12-17T09:00:00Z",
  },
  {
    order_id: DEMO_FOOD_ORDER_ID,
    order_code: "ORD-2026-102",
    buyer_name: "Sahyadri Eco Retail Co.",
    buyer_contact: "9823011299",
    order: "Mango Pickle Jars & Spice Blends",
    quantity: 120,
    shg_name: "Mahila Shakti Bachat Gat",
    shg_upi_id: "shramvati.shg@upi",
    total_amount: "26400.00",
    advance_paid: "7920.00",
    balance_pending: "18480.00",
    advance_pct: 30,
    payment_status: "balance_due",
    utr: "432891024567",
    receipts: [
      {
        receipt_id: "RCPT-DEMO-ADV1",
        amount: "7920.00",
        method: "upi_utr",
        reference: "432891024567",
        stage: "advance",
        verified_by: "leader",
        verified_at: "2026-12-13T10:15:00Z",
      },
    ],
    updated_at: "2026-12-18T11:30:00Z",
  },
];

const DEMO_LEADER_NOTIFS_SEED: LeaderNotificationItem[] = [
  {
    id: "50000000-0000-4000-8000-000000000101",
    group_id: DEFAULT_DEMO_GROUP_ID,
    notification_type: "incoming_buyer_order",
    incoming_order_id: "40000000-0000-4000-8000-000000000101",
    title: "New bulk order request",
    message: "Sahyadri Eco Retail Co. requested 40 units of Handwoven Jute Conference Kits.",
    buyer_name: "Sahyadri Eco Retail Co.",
    item: "Handwoven Jute Conference Kits",
    quantity: 40,
    order_source: "direct_app",
    is_read: false,
    created_at: "2026-12-19T10:00:00Z",
  },
];

const DEMO_EVIDENCE_SEED: Record<string, BuyerEvidencePhoto[]> = {
  [DEMO_FOOD_ORDER_ID]: [
    {
      id: "ev-demo-buyer-001",
      order_id: DEMO_FOOD_ORDER_ID,
      stage: "batch_completion",
      caption: "First-5 Pilot Passed: Tamper-evident lid seal and oil fill level verified.",
      file_name: "batch_completion.jpg",
      photo_url: "/images/shg-food.jpg",
      created_at: "2026-12-15T12:00:00Z",
    },
    {
      id: "ev-demo-buyer-002",
      order_id: DEMO_FOOD_ORDER_ID,
      stage: "packaging",
      caption: "Final Batch Inspection: Batch labels and corrugated packing ready for dispatch.",
      file_name: "packaging.jpg",
      photo_url: "/images/shg-crafts.jpg",
      created_at: "2026-12-18T11:00:00Z",
    },
  ],
};

function readMockCatalog(): StorefrontCatalogItem[] {
  return readMockJson<StorefrontCatalogItem[]>(MOCK_CATALOG_KEY, DEFAULT_CATALOG);
}

function readMockIncoming(): IncomingOrderRequest[] {
  const existing = readMockJson<IncomingOrderRequest[] | null>(MOCK_INCOMING_KEY, null);
  if (existing === null || existing.length === 0) {
    return DEMO_INCOMING_SEED;
  }
  return existing;
}

function readMockReceivables(): BuyerReceivableRow[] {
  const existing = readMockJson<BuyerReceivableRow[] | null>(MOCK_RECEIVABLES_KEY, null);
  if (existing === null || existing.length === 0) {
    return DEMO_RECEIVABLES_SEED;
  }
  return existing;
}

function readMockLeaderNotifications(): LeaderNotificationItem[] {
  const existing = readMockJson<LeaderNotificationItem[] | null>(MOCK_LEADER_NOTIFS_KEY, null);
  if (existing === null) {
    return DEMO_LEADER_NOTIFS_SEED;
  }
  return existing;
}

const MOCK_EXTRA_STOREFRONTS_KEY = "shramvati_mock_storefronts_v1";

function readMockStorefronts(): PublicShgSummary[] {
  const extras = readMockJson<PublicShgSummary[]>(MOCK_EXTRA_STOREFRONTS_KEY, []);
  const byId = new Map<string, PublicShgSummary>();
  for (const s of DEFAULT_STOREFRONTS) byId.set(s.id, s);
  for (const s of extras) {
    if (s && s.id && s.name && !byId.has(s.id)) {
      byId.set(s.id, s);
    }
  }
  const catalog = readMockCatalog().filter((c) => c.is_active !== false);
  return Array.from(byId.values()).map((s) => {
    const items = catalog.filter((c) => c.group_id === s.id);
    const categories = Array.from(new Set(items.map((c) => c.category)));
    const product_titles = Array.from(new Set(items.map((c) => c.title)));
    return {
      ...s,
      active_items: items.length,
      categories,
      product_titles,
    };
  });
}

export const marketplaceApi = {
  listStorefronts: async (): Promise<PublicShgSummary[]> => {
    const runMock = () => readMockStorefronts();
    if (isMockModeEnabled()) return runMock();
    try {
      return await apiRequest<PublicShgSummary[]>("/api/storefronts");
    } catch (err) {
      if (isOfflineOrTransientError(err)) return runMock();
      throw err;
    }
  },

  getStorefrontBySlug: async (slug: string): Promise<StorefrontDetail> => {
    const runMock = (): StorefrontDetail => {
      const all = readMockStorefronts();
      const aliasId = LEGACY_DEMO_SLUG_ALIASES[slug];
      const found =
        all.find((s) => s.slug === slug) ??
        (aliasId ? all.find((s) => s.id === aliasId) : undefined);
      if (!found) {
        throw new Error(`Storefront "${slug}" not found.`);
      }
      const catalog = readMockCatalog().filter(
        (c) => c.is_active !== false && c.group_id === found.id
      );
      return { ...found, catalog };
    };
    if (isMockModeEnabled()) return runMock();
    try {
      return await apiRequest<StorefrontDetail>(`/api/storefronts/${encodeURIComponent(slug)}`);
    } catch (err) {
      if (isOfflineOrTransientError(err)) return runMock();
      throw err;
    }
  },

  getMyCatalog: async (opts?: { role?: string }): Promise<StorefrontDetail> => {
    const runMock = (): StorefrontDetail => {
      const activeGroupId =
        typeof window !== "undefined"
          ? window.localStorage.getItem("shramvati_group_id") || DEFAULT_DEMO_GROUP_ID
          : DEFAULT_DEMO_GROUP_ID;
      const all = readMockStorefronts();
      const mine = all.find((s) => s.id === activeGroupId) ?? all[0];
      return {
        ...mine,
        catalog: readMockCatalog().filter((c) => c.group_id === mine.id),
      };
    };
    if (isMockModeEnabled()) return runMock();
    try {
      return await apiRequest<StorefrontDetail>("/api/storefronts/my-catalog", {
        role: opts?.role ?? "leader",
      });
    } catch (err) {
      if (isOfflineOrTransientError(err)) return runMock();
      throw err;
    }
  },

  addCatalogItem: async (
    input: {
      title: string;
      category: string;
      description?: string;
      moq: number;
      approx_price_min: string;
      approx_price_max: string;
      sample_photos: string[];
      is_active?: boolean;
    },
    opts?: { role?: string }
  ): Promise<StorefrontCatalogItem> => {
    const runMock = () => {
      const activeGroupId =
        typeof window !== "undefined"
          ? window.localStorage.getItem("shramvati_group_id") || DEFAULT_DEMO_GROUP_ID
          : DEFAULT_DEMO_GROUP_ID;
      const list = readMockCatalog();
      const created: StorefrontCatalogItem = {
        id: `cat-${Date.now()}`,
        group_id: activeGroupId,
        title: input.title.trim(),
        category: input.category,
        description: input.description?.trim() ?? "",
        moq: input.moq,
        approx_price_min: fromPaise(toPaise(input.approx_price_min)),
        approx_price_max: fromPaise(toPaise(input.approx_price_max)),
        sample_photos: input.sample_photos,
        is_active: input.is_active ?? true,
        updated_at: new Date().toISOString(),
      };
      writeMockJson(MOCK_CATALOG_KEY, [created, ...list]);
      return created;
    };
    if (isMockModeEnabled()) return runMock();
    try {
      return await apiRequest<StorefrontCatalogItem>("/api/storefronts/catalog", {
        method: "POST",
        role: opts?.role ?? "leader",
        body: input,
      });
    } catch (err) {
      if (isOfflineOrTransientError(err)) return runMock();
      throw err;
    }
  },

  updateCatalogItem: async (
    itemId: string,
    input: Partial<Omit<StorefrontCatalogItem, "id" | "group_id">>,
    opts?: { role?: string }
  ): Promise<StorefrontCatalogItem> => {
    const runMock = () => {
      const list = readMockCatalog();
      const next = list.map((item) =>
        item.id === itemId
          ? {
              ...item,
              ...input,
              approx_price_min:
                input.approx_price_min !== undefined
                  ? fromPaise(toPaise(input.approx_price_min))
                  : item.approx_price_min,
              approx_price_max:
                input.approx_price_max !== undefined
                  ? fromPaise(toPaise(input.approx_price_max))
                  : item.approx_price_max,
              updated_at: new Date().toISOString(),
            }
          : item
      );
      writeMockJson(MOCK_CATALOG_KEY, next);
      return next.find((item) => item.id === itemId) ?? list[0];
    };
    if (isMockModeEnabled()) return runMock();
    try {
      return await apiRequest<StorefrontCatalogItem>(
        `/api/storefronts/catalog/${encodeURIComponent(itemId)}`,
        {
          method: "PATCH",
          role: opts?.role ?? "leader",
          body: input,
        }
      );
    } catch (err) {
      if (isOfflineOrTransientError(err)) return runMock();
      throw err;
    }
  },

  deleteCatalogItem: async (itemId: string, opts?: { role?: string }): Promise<void> => {
    const runMock = () => {
      const next = readMockCatalog().filter((item) => item.id !== itemId);
      writeMockJson(MOCK_CATALOG_KEY, next);
    };
    if (isMockModeEnabled()) {
      runMock();
      return;
    }
    try {
      await apiRequest<void>(`/api/storefronts/catalog/${encodeURIComponent(itemId)}`, {
        method: "DELETE",
        role: opts?.role ?? "leader",
      });
    } catch (err) {
      if (isOfflineOrTransientError(err)) {
        runMock();
        return;
      }
      throw err;
    }
  },

  submitIncomingOrder: async (
    input: {
      order_source: "direct_app" | "storefront_link" | "leader_manual";
      item: string;
      category: string;
      quantity: number;
      target_deadline: string;
      delivery_notes?: string;
      delivery_address?: string;
      buyer_contact: string;
      buyer_name: string;
      budget?: string;
      reference_photo_url?: string;
      shg_slug: string;
    },
    opts?: { role?: string }
  ): Promise<IncomingOrderRequest> => {
    const runMock = (): IncomingOrderRequest => {
      const pre = computeMockPrecheck(input);
      const reqId = `inc-${Date.now()}`;
      const orderId = `ord-${Date.now()}`;
      const shop = readMockStorefronts().find((s) => s.slug === input.shg_slug);
      const targetGroupId = shop?.id ?? DEFAULT_DEMO_GROUP_ID;
      const targetSlug = shop?.slug ?? input.shg_slug;
      const record: IncomingOrderRequest = {
        id: reqId,
        internal_order_id: orderId,
        shg_slug: targetSlug,
        shg_name: shop?.name ?? "Mahila Shakti Bachat Gat",
        order_source: input.order_source,
        item: input.item.trim(),
        category: input.category,
        quantity: input.quantity,
        target_deadline: input.target_deadline,
        reference_photo_url: input.reference_photo_url || null,
        delivery_notes: input.delivery_notes ?? "",
        delivery_address: input.delivery_address || null,
        buyer_contact: input.buyer_contact.trim(),
        buyer_name: input.buyer_name.trim(),
        budget: input.budget ? fromPaise(toPaise(input.budget)) : null,
        buyer_actor_role: opts?.role ?? "buyer",
        is_self_shg_order: Boolean(opts?.role && ["leader", "member", "quality_checker"].includes(opts.role)),
        conflict_of_interest_note:
          opts?.role && ["leader", "member", "quality_checker"].includes(opts.role)
            ? "Self SHG order: Group Quorum must explicitly review this conflict of interest."
            : null,
        precheck_status: pre.status,
        precheck_result: pre.result,
        status: "incoming",
        created_at: new Date().toISOString(),
      };
      writeMockJson(MOCK_INCOMING_KEY, [record, ...readMockIncoming()]);
      const notif: LeaderNotificationItem = {
        id: `notif-${Date.now()}`,
        group_id: targetGroupId,
        notification_type: "incoming_buyer_order",
        incoming_order_id: reqId,
        title: "New bulk order request",
        message: `${record.buyer_name} requested ${record.quantity} units of ${record.item}.`,
        buyer_name: record.buyer_name,
        item: record.item,
        quantity: record.quantity,
        order_source: record.order_source,
        is_read: false,
        created_at: new Date().toISOString(),
      };
      writeMockJson(MOCK_LEADER_NOTIFS_KEY, [notif, ...readMockLeaderNotifications()]);
      notifyIncomingChanged();
      return record;
    };
    if (isMockModeEnabled()) return runMock();
    try {
      const endpoint =
        input.order_source === "storefront_link" && !opts?.role
          ? `/api/storefronts/${encodeURIComponent(input.shg_slug)}/orders`
          : "/api/orders/incoming";
      const created = await apiRequest<IncomingOrderRequest>(endpoint, {
        method: "POST",
        role: opts?.role,
        body: {
          ...input,
          budget: input.budget ? fromPaise(toPaise(input.budget)) : undefined,
        },
      });
      notifyIncomingChanged();
      return created;
    } catch (err) {
      if (isOfflineOrTransientError(err)) return runMock();
      throw err;
    }
  },

  listIncomingOrders: async (opts?: { role?: string }): Promise<IncomingOrderRequest[]> => {
    const runMock = () => {
      const activeGroupId =
        typeof window !== "undefined"
          ? window.localStorage.getItem("shramvati_group_id") || DEFAULT_DEMO_GROUP_ID
          : DEFAULT_DEMO_GROUP_ID;
      const activeShop = readMockStorefronts().find((s) => s.id === activeGroupId);
      const rows = readMockIncoming();
      if (!activeShop) return rows;
      return rows.filter(
        (r) =>
          r.shg_slug === activeShop.slug ||
          (activeGroupId === DEFAULT_DEMO_GROUP_ID && r.shg_slug === "demo-enterprise-collective-a")
      );
    };
    if (isMockModeEnabled()) return runMock();
    try {
      return await apiRequest<IncomingOrderRequest[]>("/api/orders/incoming", {
        role: opts?.role ?? "leader",
      });
    } catch (err) {
      if (isOfflineOrTransientError(err)) return runMock();
      throw err;
    }
  },

  actOnIncomingOrder: async (
    requestId: string,
    input: {
      action: "accept_quote" | "counter_quote" | "decline";
      reason?: string;
      quote_total?: string;
      advance_pct?: number;
      proposed_deadline?: string;
    },
    opts?: { role?: string }
  ): Promise<{ id: string; status: string; internal_order_id?: string | null }> => {
    const runMock = () => {
      const list = readMockIncoming();
      const target = list.find((r) => r.id === requestId);
      const nextStatus =
        input.action === "accept_quote"
          ? "quote_ready"
          : input.action === "counter_quote"
          ? "counter_quote_sent"
          : "declined";
      const quoteStr = input.quote_total
        ? fromPaise(toPaise(input.quote_total))
        : target?.budget ?? target?.precheck_result.minimum_fair_total ?? "10000.00";
      const updatedList = list.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: nextStatus,
              quote_total: input.action === "decline" ? r.quote_total : quoteStr,
              advance_pct: input.advance_pct ?? r.advance_pct,
              proposed_deadline: input.proposed_deadline ?? r.proposed_deadline,
              precheck_result: {
                ...r.precheck_result,
                leader_action: input.action,
                leader_reason: input.reason ?? "",
                quote_total: input.action === "decline" ? null : quoteStr,
                advance_pct: input.advance_pct ?? null,
                proposed_deadline: input.proposed_deadline ?? null,
              },
            }
          : r
      );
      writeMockJson(MOCK_INCOMING_KEY, updatedList);
      if (target && input.action !== "decline") {
        const orderId = target.internal_order_id ?? `ord-${requestId}`;
        const recs = readMockReceivables();
        if (!recs.some((x) => x.order_id === orderId)) {
          writeMockJson(MOCK_RECEIVABLES_KEY, [
            {
              order_id: orderId,
              order_code: `ORD-${orderId.slice(-4).toUpperCase()}`,
              buyer_name: target.buyer_name,
              buyer_contact: target.buyer_contact,
              order: target.item,
              quantity: target.quantity,
              shg_name: target.shg_name ?? "Mahila Shakti Bachat Gat",
              shg_upi_id: "shramvati.shg@upi",
              total_amount: quoteStr,
              advance_paid: "0.00",
              balance_pending: quoteStr,
              advance_pct: input.advance_pct ?? 30,
              payment_status: "unpaid",
              receipts: [],
              updated_at: new Date().toISOString(),
            },
            ...recs,
          ]);
        }
      }
      notifyIncomingChanged();
      return { id: requestId, status: nextStatus, internal_order_id: target?.internal_order_id };
    };
    if (isMockModeEnabled()) return runMock();
    try {
      const res = await apiRequest<{ id: string; status: string; internal_order_id?: string | null }>(
        `/api/orders/incoming/${encodeURIComponent(requestId)}/action`,
        {
          method: "POST",
          role: opts?.role ?? "leader",
          body: input,
        }
      );
      notifyIncomingChanged();
      return res;
    } catch (err) {
      if (isOfflineOrTransientError(err)) return runMock();
      throw err;
    }
  },

  listBuyerMyOrders: async (opts?: { role?: string }): Promise<BuyerOrderItem[]> => {
    const runMock = (): BuyerOrderItem[] => {
      const recs = readMockReceivables();
      return readMockIncoming().map((req) => {
        const ledgerRow = recs.find((r) => r.order_id === req.internal_order_id);
        return {
          ...req,
          order_code: ledgerRow?.order_code ?? null,
          order_status: req.status,
          quality_passed: false,
          buyer_paid: ledgerRow?.payment_status === "fully_paid",
          shg_upi_id: ledgerRow?.shg_upi_id ?? "shramvati.shg@upi",
          ledger: ledgerRow
            ? {
                total_amount: ledgerRow.total_amount,
                advance_paid: ledgerRow.advance_paid,
                balance_pending: ledgerRow.balance_pending,
                advance_pct: ledgerRow.advance_pct,
                payment_status: ledgerRow.payment_status,
                pending_confirmation: ledgerRow.pending_confirmation,
                utr: ledgerRow.utr,
                proof_url: ledgerRow.proof_url,
                razorpay_link_url: ledgerRow.razorpay_link_url,
                receipts: ledgerRow.receipts ?? [],
              }
            : null,
        };
      });
    };
    if (isMockModeEnabled()) return runMock();
    try {
      return await apiRequest<BuyerOrderItem[]>("/api/buyer/my-orders", {
        role: opts?.role ?? "buyer",
      });
    } catch (err) {
      if (isOfflineOrTransientError(err)) return runMock();
      throw err;
    }
  },

  respondToShgQuote: async (
    requestId: string,
    input: { action: "accept" | "decline"; reason?: string },
    opts?: { role?: string }
  ): Promise<{ id: string; status: string }> => {
    const runMock = () => {
      const nextStatus = input.action === "accept" ? "buyer_accepted" : "buyer_declined";
      const next = readMockIncoming().map((r) =>
        r.id === requestId ? { ...r, status: nextStatus } : r
      );
      writeMockJson(MOCK_INCOMING_KEY, next);
      notifyIncomingChanged();
      return { id: requestId, status: nextStatus };
    };
    if (isMockModeEnabled()) return runMock();
    try {
      return await apiRequest<{ id: string; status: string }>(
        `/api/buyer/requests/${encodeURIComponent(requestId)}/respond-quote`,
        {
          method: "POST",
          role: opts?.role ?? "buyer",
          body: input,
        }
      );
    } catch (err) {
      if (isOfflineOrTransientError(err)) return runMock();
      throw err;
    }
  },

  listBuyerReceivables: async (opts?: { role?: string }): Promise<BuyerReceivableRow[]> => {
    if (isMockModeEnabled()) return readMockReceivables();
    try {
      return await apiRequest<BuyerReceivableRow[]>("/api/buyer/receivables", {
        role: opts?.role ?? "leader",
      });
    } catch (err) {
      if (isOfflineOrTransientError(err)) return readMockReceivables();
      throw err;
    }
  },

  submitBuyerPaymentProof: async (
    orderId: string,
    input: { amount: string; utr: string; screenshot_url?: string },
    opts?: { role?: string; token?: string }
  ): Promise<void> => {
    const runMock = () => {
      const next = readMockReceivables().map((row) =>
        row.order_id === orderId
          ? {
              ...row,
              pending_confirmation: fromPaise(toPaise(input.amount)),
              utr: input.utr,
              proof_url: input.screenshot_url || null,
              updated_at: new Date().toISOString(),
            }
          : row
      );
      writeMockJson(MOCK_RECEIVABLES_KEY, next);
    };
    if (isMockModeEnabled()) {
      runMock();
      return;
    }
    const query = opts?.token ? `?token=${encodeURIComponent(opts.token)}` : "";
    try {
      await apiRequest(`/api/buyer/orders/${encodeURIComponent(orderId)}/payment-proof${query}`, {
        method: "POST",
        role: opts?.role,
        token: opts?.token,
        body: {
          amount: fromPaise(toPaise(input.amount)),
          utr: input.utr,
          screenshot_url: input.screenshot_url || undefined,
        },
      });
    } catch (err) {
      if (isOfflineOrTransientError(err)) {
        runMock();
        return;
      }
      throw err;
    }
  },

  confirmBuyerPaymentProof: async (
    orderId: string,
    opts?: { role?: string }
  ): Promise<void> => {
    const runMock = () => {
      const next = readMockReceivables().map((row) => {
        if (row.order_id !== orderId || !row.pending_confirmation) return row;
        const total = toPaise(row.total_amount);
        const pending = toPaise(row.pending_confirmation);
        const paid = Math.min(total, toPaise(row.advance_paid) + pending);
        const balance = Math.max(0, total - paid);
        const status = balance === 0 ? "fully_paid" : "advance_paid";
        const receipt: PaymentReceiptItem = {
          receipt_id: `RCPT-${Date.now().toString(36).toUpperCase()}`,
          amount: fromPaise(pending),
          method: "upi_utr",
          reference: row.utr ?? "",
          stage: balance === 0 ? "final_balance" : "advance",
          verified_by: "leader",
          verified_at: new Date().toISOString(),
        };
        return {
          ...row,
          advance_paid: fromPaise(paid),
          balance_pending: fromPaise(balance),
          payment_status: status,
          pending_confirmation: null,
          receipts: [...(row.receipts ?? []), receipt],
          updated_at: new Date().toISOString(),
        };
      });
      writeMockJson(MOCK_RECEIVABLES_KEY, next);
    };
    if (isMockModeEnabled()) {
      runMock();
      return;
    }
    try {
      await apiRequest(`/api/buyer/orders/${encodeURIComponent(orderId)}/confirm-proof`, {
        method: "POST",
        role: opts?.role ?? "leader",
      });
    } catch (err) {
      if (isOfflineOrTransientError(err)) {
        runMock();
        return;
      }
      throw err;
    }
  },

  getRazorpayStatus: async (): Promise<{ configured: boolean; webhook_configured: boolean }> => {
    if (isMockModeEnabled()) return { configured: false, webhook_configured: false };
    try {
      return await apiRequest<{ configured: boolean; webhook_configured: boolean }>(
        "/api/payments/razorpay-status"
      );
    } catch {
      return { configured: false, webhook_configured: false };
    }
  },

  createRazorpayLink: async (
    orderId: string,
    input: { amount: string; allow_partial: boolean; first_min_partial_amount?: string },
    opts?: { role?: string }
  ): Promise<{ short_url: string }> => {
    return apiRequest<{ short_url: string }>(
      `/api/buyer/orders/${encodeURIComponent(orderId)}/razorpay-link`,
      {
        method: "POST",
        role: opts?.role ?? "leader",
        body: input,
      }
    );
  },

  getBuyerOrderEvidence: async (
    orderId: string,
    opts?: { role?: string; token?: string }
  ): Promise<BuyerEvidencePhoto[]> => {
    if (isMockModeEnabled()) return DEMO_EVIDENCE_SEED[orderId] ?? [];
    const query = opts?.token ? `?token=${encodeURIComponent(opts.token)}` : "";
    try {
      return await apiRequest<BuyerEvidencePhoto[]>(
        `/api/buyer/orders/${encodeURIComponent(orderId)}/evidence${query}`,
        { role: opts?.role, token: opts?.token }
      );
    } catch {
      return DEMO_EVIDENCE_SEED[orderId] ?? [];
    }
  },

  listLeaderNotifications: async (opts?: { role?: string }): Promise<LeaderNotificationsResponse> => {
    const callerRole = opts?.role ?? "leader";
    if (callerRole !== "leader") {
      throw new Error("Only the SHG leader can access buyer order notifications");
    }
    const runMock = (): LeaderNotificationsResponse => {
      const activeGroupId =
        typeof window !== "undefined"
          ? window.localStorage.getItem("shramvati_group_id") || DEFAULT_DEMO_GROUP_ID
          : DEFAULT_DEMO_GROUP_ID;
      const notifications = readMockLeaderNotifications().filter(
        (n) => n.group_id === activeGroupId
      );
      return {
        unread_count: notifications.filter((n) => !n.is_read).length,
        notifications,
      };
    };
    if (isMockModeEnabled()) return runMock();
    try {
      return await apiRequest<LeaderNotificationsResponse>("/api/leader/notifications", {
        role: callerRole,
      });
    } catch (err) {
      if (isOfflineOrTransientError(err)) return runMock();
      throw err;
    }
  },

  markLeaderNotificationRead: async (
    notificationId: string,
    opts?: { role?: string }
  ): Promise<void> => {
    const callerRole = opts?.role ?? "leader";
    if (callerRole !== "leader") return;
    const runMock = () => {
      const next = readMockLeaderNotifications().map((n) =>
        n.id === notificationId ? { ...n, is_read: true } : n
      );
      writeMockJson(MOCK_LEADER_NOTIFS_KEY, next);
      notifyIncomingChanged();
    };
    if (isMockModeEnabled()) {
      runMock();
      return;
    }
    try {
      await apiRequest(`/api/leader/notifications/${encodeURIComponent(notificationId)}/read`, {
        method: "POST",
        role: callerRole,
      });
      notifyIncomingChanged();
    } catch (err) {
      if (isOfflineOrTransientError(err)) runMock();
    }
  },

  markAllLeaderNotificationsRead: async (opts?: { role?: string }): Promise<void> => {
    const callerRole = opts?.role ?? "leader";
    if (callerRole !== "leader") return;
    const runMock = () => {
      const next = readMockLeaderNotifications().map((n) => ({ ...n, is_read: true }));
      writeMockJson(MOCK_LEADER_NOTIFS_KEY, next);
      notifyIncomingChanged();
    };
    if (isMockModeEnabled()) {
      runMock();
      return;
    }
    try {
      await apiRequest("/api/leader/notifications/read-all", {
        method: "POST",
        role: callerRole,
      });
      notifyIncomingChanged();
    } catch (err) {
      if (isOfflineOrTransientError(err)) runMock();
    }
  },
};
