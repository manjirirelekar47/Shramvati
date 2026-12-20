import { describe, expect, it } from "vitest";
import { getBuyerCopy } from "../buyer-i18n";
import {
  getProductCategoryLabel,
  isPresetProductCategory,
  normalizeProductCategory,
  PRODUCT_CATEGORY_CODES,
  resolveCategoryForSubmit,
  splitCategoryForForm,
} from "../product-categories";

describe("Unified SHG Product Categories & i18n", () => {
  it("defines all 8 real SHG categories with translations in EN, MR, HI, and KN", () => {
    expect(PRODUCT_CATEGORY_CODES).toEqual([
      "garments",
      "food_products",
      "handicrafts",
      "bags_packaging",
      "handloom_textiles",
      "personal_care",
      "festive_gifting",
      "other",
    ]);

    for (const locale of ["en", "mr", "hi", "kn"] as const) {
      const copy = getBuyerCopy(locale);
      for (const code of PRODUCT_CATEGORY_CODES) {
        expect(copy.categories[code].length).toBeGreaterThan(0);
      }
      expect(copy.customCategoryLabel.length).toBeGreaterThan(0);
      expect(copy.storefront.uploadPhotoLabel.length).toBeGreaterThan(0);
    }
  });

  it("normalizes legacy food alias and preserves custom categories cleanly", () => {
    expect(normalizeProductCategory("food")).toBe("food_products");
    expect(normalizeProductCategory("food_products")).toBe("food_products");
    expect(normalizeProductCategory("bags_packaging")).toBe("bags_packaging");
    expect(normalizeProductCategory("Terracotta Lamps")).toBe("Terracotta Lamps");

    expect(isPresetProductCategory("food")).toBe(true);
    expect(isPresetProductCategory("festive_gifting")).toBe(true);
    expect(isPresetProductCategory("Terracotta Lamps")).toBe(false);

    const en = getBuyerCopy("en").categories;
    expect(getProductCategoryLabel("food", en)).toBe("Food Products & Spices");
    expect(getProductCategoryLabel("personal_care", en)).toBe("Personal Care & Herbal");
    expect(getProductCategoryLabel("Terracotta Lamps", en)).toBe("Terracotta Lamps");

    expect(splitCategoryForForm("food")).toEqual({ selected: "food_products", custom: "" });
    expect(splitCategoryForForm("Terracotta Lamps")).toEqual({
      selected: "other",
      custom: "Terracotta Lamps",
    });

    expect(resolveCategoryForSubmit("handloom_textiles", "Ignored")).toBe("handloom_textiles");
    expect(resolveCategoryForSubmit("other", "  Brassware  ")).toBe("Brassware");
    expect(resolveCategoryForSubmit("other", "   ")).toBe("other");
  });
});
