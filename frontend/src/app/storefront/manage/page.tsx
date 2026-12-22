"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Package,
  Pencil,
  Plus,
  Store,
  Trash2,
} from "lucide-react";
import { getBuyerCopy } from "@/lib/buyer-i18n";
import { useI18n } from "@/lib/i18n";
import { formatInrExact, marketplaceApi } from "@/lib/marketplace-api";
import { useIsClientHydrated } from "@/lib/persisted-store";
import {
  getProductCategoryLabel,
  PRODUCT_CATEGORY_CODES,
  type ProductCategoryCode,
  resolveCategoryForSubmit,
  splitCategoryForForm,
} from "@/lib/product-categories";
import { useRole } from "@/lib/role-context";
import { copyTextToClipboard } from "@/lib/share-slip";
import { cn } from "@/lib/utils";
import type { StorefrontCatalogItem, StorefrontDetail } from "@/types/api";

export default function ManageStorefrontPage() {
  const { locale } = useI18n();
  const { role } = useRole();
  const isClientHydrated = useIsClientHydrated();
  const allCopy = useMemo(() => getBuyerCopy(locale), [locale]);
  const copy = allCopy.catalogManage;

  const [store, setStore] = useState<StorefrontDetail | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ProductCategoryCode>("garments");
  const [customCategory, setCustomCategory] = useState("");
  const [description, setDescription] = useState("");
  const [moq, setMoq] = useState(10);
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [photos, setPhotos] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await marketplaceApi.getMyCatalog({ role });
      setStore(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load catalog.");
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    let active = true;
    marketplaceApi
      .getMyCatalog({ role })
      .then((data) => {
        if (!active) return;
        setStore(data);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load catalog.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [role]);

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setCategory("garments");
    setCustomCategory("");
    setDescription("");
    setMoq(10);
    setMinPrice("");
    setMaxPrice("");
    setPhotos("");
  };

  const startEdit = (item: StorefrontCatalogItem) => {
    const parsedCategory = splitCategoryForForm(item.category);
    setEditingId(item.id);
    setTitle(item.title);
    setCategory(parsedCategory.selected);
    setCustomCategory(parsedCategory.custom);
    setDescription(item.description ?? "");
    setMoq(item.moq);
    setMinPrice(item.approx_price_min);
    setMaxPrice(item.approx_price_max);
    setPhotos((item.sample_photos ?? []).join("\n"));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const photoList = photos
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const resolvedCategory = resolveCategoryForSubmit(category, customCategory);
    try {
      if (editingId) {
        await marketplaceApi.updateCatalogItem(
          editingId,
          {
            title: title.trim(),
            category: resolvedCategory,
            description: description.trim(),
            moq,
            approx_price_min: minPrice,
            approx_price_max: maxPrice,
            sample_photos: photoList,
          },
          { role }
        );
      } else {
        await marketplaceApi.addCatalogItem(
          {
            title: title.trim(),
            category: resolvedCategory,
            description: description.trim(),
            moq,
            approx_price_min: minPrice,
            approx_price_max: maxPrice,
            sample_photos: photoList,
            is_active: true,
          },
          { role }
        );
      }
      resetForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save catalog item.");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (item: StorefrontCatalogItem) => {
    try {
      await marketplaceApi.updateCatalogItem(
        item.id,
        { is_active: !(item.is_active !== false) },
        { role }
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update visibility.");
    }
  };

  const handleDelete = async (itemId: string) => {
    try {
      await marketplaceApi.deleteCatalogItem(itemId, { role });
      if (editingId === itemId) resetForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete catalog item.");
    }
  };

  const publicUrl = store
    ? isClientHydrated && typeof window !== "undefined"
      ? `${window.location.origin}/shg/${store.slug}`
      : `/shg/${store.slug}`
    : "";

  const handleCopy = async () => {
    if (!publicUrl) return;
    const ok = await copyTextToClipboard(publicUrl);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-canvas-peach px-3 py-1 text-xs font-semibold text-accent-terracotta">
            <Store className="size-3.5" aria-hidden="true" />
            {copy.eyebrow}
          </span>
          <h1 className="font-serif text-2xl font-bold text-ink-plum sm:text-3xl">
            {copy.title}
          </h1>
          <p className="text-sm text-ink-body">{copy.subtitle}</p>
        </div>
        <Link
          href="/orders"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border-warm bg-surface-ivory px-4 text-xs font-semibold text-ink-plum hover:bg-canvas-peach"
        >
          <ArrowLeft className="size-3.5 text-accent-terracotta" aria-hidden="true" />
          <span>{allCopy.nav.backToOrders}</span>
        </Link>
      </div>

      {/* Shareable Storefront Link + QR */}
      {store && (
        <section
          data-testid="storefront-share-card"
          className="flex flex-wrap items-center justify-between gap-5 rounded-3xl border border-border-warm bg-gradient-to-br from-[#FFF4EC] via-[#FDECE1] to-surface-ivory p-5 sm:p-6"
        >
          <div className="min-w-0 flex-1 space-y-2">
            <h2 className="font-serif text-xl font-bold text-ink-plum">
              {copy.storefrontCardTitle}
            </h2>
            <p className="truncate rounded-xl border border-border-warm bg-white px-3.5 py-2 font-mono text-xs text-ink-plum">
              {publicUrl}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full bg-accent-terracotta px-4 text-xs font-semibold text-white hover:bg-ink-plum"
              >
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                <span>{copied ? copy.copiedBtn : copy.copyLinkBtn}</span>
              </button>
              <Link
                href={`/shg/${store.slug}`}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border-warm bg-white px-4 text-xs font-semibold text-ink-plum hover:bg-canvas-peach"
              >
                <ExternalLink className="size-3.5 text-accent-terracotta" aria-hidden="true" />
                <span>{copy.openPublicBtn}</span>
              </Link>
            </div>
          </div>
          <div className="rounded-2xl border border-border-warm bg-white p-3">
            <QRCodeSVG value={publicUrl || `/shg/${store.slug}`} size={104} />
          </div>
        </section>
      )}

      {/* Add / Edit Form */}
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-3xl border border-border-warm bg-surface-ivory p-5 sm:p-6"
      >
        <h2 className="font-serif text-lg font-bold text-ink-plum">
          {editingId ? copy.editItemTitle : copy.addItemTitle}
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-semibold text-ink-plum">
            <span>{copy.itemTitleLabel} *</span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="h-10 w-full rounded-xl border border-border-warm bg-white px-3 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-ink-plum">
            <span>{copy.categoryLabel}</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ProductCategoryCode)}
              className="h-10 w-full rounded-xl border border-border-warm bg-white px-3 text-sm"
            >
              {PRODUCT_CATEGORY_CODES.map((code) => (
                <option key={code} value={code}>
                  {allCopy.categories[code]}
                </option>
              ))}
            </select>
          </label>
          {category === "other" && (
            <label className="space-y-1 text-xs font-semibold text-ink-plum sm:col-span-2">
              <span>{allCopy.customCategoryLabel} *</span>
              <input
                type="text"
                required
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder={allCopy.customCategoryPlaceholder}
                className="h-10 w-full rounded-xl border border-border-warm bg-white px-3 text-sm"
              />
            </label>
          )}
          <label className="space-y-1 text-xs font-semibold text-ink-plum">
            <span>{copy.moqLabel} *</span>
            <input
              type="number"
              min={1}
              required
              value={moq}
              onChange={(e) => setMoq(Math.max(1, Number(e.target.value) || 1))}
              className="h-10 w-full rounded-xl border border-border-warm bg-white px-3 text-sm tabular-nums"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs font-semibold text-ink-plum">
              <span>{copy.minPriceLabel} *</span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                className="h-10 w-full rounded-xl border border-border-warm bg-white px-3 text-sm tabular-nums"
              />
            </label>
            <label className="space-y-1 text-xs font-semibold text-ink-plum">
              <span>{copy.maxPriceLabel} *</span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="h-10 w-full rounded-xl border border-border-warm bg-white px-3 text-sm tabular-nums"
              />
            </label>
          </div>
          <label className="space-y-1 text-xs font-semibold text-ink-plum sm:col-span-2">
            <span>{copy.descriptionLabel}</span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-border-warm bg-white p-3 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-ink-plum sm:col-span-2">
            <span>{copy.photosLabel}</span>
            <textarea
              rows={2}
              value={photos}
              onChange={(e) => setPhotos(e.target.value)}
              placeholder="/images/shg-garments.jpg"
              className="w-full rounded-xl border border-border-warm bg-white p-3 font-mono text-xs"
            />
          </label>
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-accent-terracotta px-5 text-xs font-semibold text-white hover:bg-ink-plum disabled:opacity-60"
          >
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
            <span>{copy.saveBtn}</span>
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex min-h-10 cursor-pointer items-center rounded-full border border-border-warm bg-white px-4 text-xs font-semibold text-ink-plum"
            >
              {copy.cancelEditBtn}
            </button>
          )}
        </div>
      </form>

      {/* Existing Items */}
      {loading ? (
        <div className="h-36 animate-pulse rounded-3xl border border-border-warm bg-surface-ivory" />
      ) : !store || store.catalog.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border-warm bg-surface-ivory p-8 text-center text-sm text-ink-body">
          {copy.emptyCatalog}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {store.catalog.map((item) => {
            const active = item.is_active !== false;
            return (
              <article
                key={item.id}
                className={cn(
                  "flex flex-col justify-between rounded-3xl border bg-surface-ivory p-4",
                  active ? "border-border-warm" : "border-dashed border-border-warm/80 opacity-75"
                )}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-canvas-peach px-2.5 py-0.5 text-[11px] font-semibold text-ink-plum">
                      <Package className="size-3 text-accent-terracotta" aria-hidden="true" />
                      {getProductCategoryLabel(item.category, allCopy.categories)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void toggleActive(item)}
                      className={cn(
                        "inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                        active ? "bg-[#E6EFE4] text-[#244D32]" : "bg-canvas-peach/80 text-muted-foreground"
                      )}
                    >
                      {active ? <Eye className="size-3" /> : <EyeOff className="size-3" />}
                      <span>{active ? copy.activeLabel : copy.pausedLabel}</span>
                    </button>
                  </div>
                  <h3 className="font-serif text-lg font-bold text-ink-plum">{item.title}</h3>
                  <p className="text-xs text-ink-body">
                    MOQ {item.moq} ·{" "}
                    <strong className="tabular-nums text-ink-plum">
                      {formatInrExact(item.approx_price_min)} – {formatInrExact(item.approx_price_max)}
                    </strong>
                  </p>
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-border-warm/60 pt-3">
                  <button
                    type="button"
                    onClick={() => startEdit(item)}
                    className="inline-flex min-h-9 flex-1 cursor-pointer items-center justify-center gap-1 rounded-full border border-border-warm bg-white px-3 text-xs font-semibold text-ink-plum hover:bg-canvas-peach"
                  >
                    <Pencil className="size-3" aria-hidden="true" />
                    <span>{copy.editBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    aria-label={copy.deleteBtn}
                    className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full border border-border-warm bg-white text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
