/**
 * Single shared product category catalog across Buyer Place Order,
 * Public SHG Storefront filters/modal, Leader Catalog Manager, and mock store.
 */

export const PRODUCT_CATEGORY_CODES = [
  "garments",
  "food_products",
  "handicrafts",
  "bags_packaging",
  "handloom_textiles",
  "personal_care",
  "festive_gifting",
  "other",
] as const;

export type ProductCategoryCode = (typeof PRODUCT_CATEGORY_CODES)[number];

export interface CategoryLabelMap {
  all: string;
  garments: string;
  food: string;
  food_products: string;
  handicrafts: string;
  bags_packaging: string;
  handloom_textiles: string;
  personal_care: string;
  festive_gifting: string;
  other: string;
}

const PRESET_SET = new Set<string>(PRODUCT_CATEGORY_CODES);

/** Normalizes legacy category aliases (e.g. "food" -> "food_products") while preserving custom values. */
export function normalizeProductCategory(raw: string | null | undefined): string {
  const cleaned = (raw ?? "").trim();
  if (!cleaned) return "garments";
  const lower = cleaned.toLowerCase();
  if (lower === "food") return "food_products";
  if (PRESET_SET.has(lower)) return lower;
  return cleaned;
}

export function isPresetProductCategory(raw: string | null | undefined): boolean {
  const normalized = normalizeProductCategory(raw);
  return PRESET_SET.has(normalized);
}

/** Returns localized label for preset categories, or displays custom category text verbatim. */
export function getProductCategoryLabel(
  raw: string | null | undefined,
  labels: CategoryLabelMap
): string {
  const normalized = normalizeProductCategory(raw);
  if (normalized in labels) {
    return labels[normalized as keyof CategoryLabelMap];
  }
  return normalized;
}

/** Splits a stored category into a dropdown selection + optional custom text input value. */
export function splitCategoryForForm(raw: string | null | undefined): {
  selected: ProductCategoryCode;
  custom: string;
} {
  const normalized = normalizeProductCategory(raw);
  if (PRESET_SET.has(normalized)) {
    return { selected: normalized as ProductCategoryCode, custom: "" };
  }
  return { selected: "other", custom: normalized };
}

/** Encodes the dropdown selection + optional custom input into the persisted category string. */
export function resolveCategoryForSubmit(
  selected: ProductCategoryCode,
  custom: string
): string {
  if (selected === "other") {
    const trimmed = custom.trim();
    return trimmed || "other";
  }
  return selected;
}
