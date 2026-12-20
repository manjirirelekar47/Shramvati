/**
 * Centralized SHRAMVATI brand identity constants and asset paths.
 * Update brand copy or logo asset locations here for consistent app-wide usage.
 */

export const BRAND_NAME = "SHRAMVATI";
export const BRAND_NAME_TITLE = "Shramvati";
export const BRAND_NAME_MR = "श्रमवती";
export const BRAND_NAME_HI = "श्रमवती";

export const BRAND_TAGLINE = "Every Effort. Shared Growth.";
export const BRAND_TAGLINE_MR = "प्रत्येक प्रयत्न. सामायिक प्रगती.";
export const BRAND_TAGLINE_HI = "हर प्रयास. साझा विकास.";

export const BRAND_UPI_ID = "shramvati.shg@upi";
export const BRAND_INVITE_PREFIX = "SHRAMVATI";

export const BRAND_ASSETS = {
  full: "/images/brand/shramvati-logo-full.png",
  horizontal: "/images/brand/shramvati-logo-horizontal.png",
  mark: "/images/brand/shramvati-mark.png",
  wordmark: "/images/brand/shramvati-wordmark.png",
  favicon: "/favicon.ico",
  appleTouchIcon: "/apple-touch-icon.png",
} as const;

export const LEGACY_STORAGE_PREFIX = "unnati_";
export const STORAGE_PREFIX = "shramvati_";

/**
 * Safely reads a value from Web Storage, transparently migrating a legacy
 * `unnati_*` key to the new `shramvati_*` key if the new key is unset.
 */
export function readMigratedStorageItem(
  storage: Storage,
  newKey: string,
  legacyKey: string
): string | null {
  try {
    const current = storage.getItem(newKey);
    if (current !== null) {
      return current;
    }
    const legacy = storage.getItem(legacyKey);
    if (legacy !== null) {
      storage.setItem(newKey, legacy);
      return legacy;
    }
    return null;
  } catch {
    return null;
  }
}
