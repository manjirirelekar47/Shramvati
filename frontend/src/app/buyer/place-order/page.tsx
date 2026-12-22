"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Package,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { ReferencePhotoField } from "@/components/marketplace/ReferencePhotoField";
import { apiClient } from "@/lib/api";
import { getBuyerCopy } from "@/lib/buyer-i18n";
import { useI18n } from "@/lib/i18n";
import { marketplaceApi } from "@/lib/marketplace-api";
import {
  getProductCategoryLabel,
  PRODUCT_CATEGORY_CODES,
  type ProductCategoryCode,
  resolveCategoryForSubmit,
  splitCategoryForForm,
} from "@/lib/product-categories";
import { useRole } from "@/lib/role-context";
import type { IncomingOrderRequest, PublicShgSummary } from "@/types/api";

function defaultDeadlineIso(daysAhead = 14): string {
  const d = new Date(Date.now() + daysAhead * 86400000);
  return d.toISOString().slice(0, 10);
}

export default function BuyerPlaceOrderPage() {
  const { locale } = useI18n();
  const { role, userProfile, setUserProfile } = useRole();
  const allCopy = useMemo(() => getBuyerCopy(locale), [locale]);
  const copy = allCopy.placeOrder;
  const sfCopy = allCopy.storefront;

  const [groups, setGroups] = useState<PublicShgSummary[]>([]);
  const [shgSlug, setShgSlug] = useState("");
  const [item, setItem] = useState("");
  const [category, setCategory] = useState<ProductCategoryCode>("garments");
  const [customCategory, setCustomCategory] = useState("");
  const [quantity, setQuantity] = useState(50);
  const [deadline, setDeadline] = useState("");
  const [budget, setBudget] = useState("");
  const [buyerNameInput, setBuyerName] = useState<string | null>(null);
  const [contactInput, setContact] = useState<string | null>(null);
  const [deliveryAddressInput, setDeliveryAddress] = useState<string | null>(null);
  const buyerName = buyerNameInput ?? userProfile?.display_name ?? "";
  const contact = contactInput ?? (userProfile?.phone || userProfile?.email || "");
  const deliveryAddress = deliveryAddressInput ?? userProfile?.delivery_address ?? "";
  const [photoUrl, setPhotoUrl] = useState("");
  const [notes, setNotes] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<IncomingOrderRequest | null>(null);

  useEffect(() => {
    let active = true;
    const id = window.setTimeout(() => {
      if (!active) return;
      setDeadline((prev) => prev || defaultDeadlineIso(14));
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const qShg = params.get("shg");
        const qItem = params.get("item");
        const qCat = params.get("category");
        const qMoq = Number(params.get("moq"));
        if (qShg) setShgSlug(qShg);
        if (qItem) setItem((prev) => prev || qItem);
        if (qCat) {
          const parsed = splitCategoryForForm(qCat);
          setCategory(parsed.selected);
          setCustomCategory(parsed.custom);
        }
        if (Number.isFinite(qMoq) && qMoq > 0) setQuantity(Math.round(qMoq));
      }
    }, 0);
    marketplaceApi.listStorefronts().then((list) => {
      if (!active) return;
      setGroups(list);
      if (list.length > 0) setShgSlug((prev) => prev || list[0].slug);
    }).catch(() => {});
    if (role === "buyer") {
      apiClient
        .getMyProfile({ role: "buyer", locale })
        .then((fresh) => {
          if (active) setUserProfile(fresh);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
      window.clearTimeout(id);
    };
  }, [locale, role, setUserProfile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shgSlug || busy) return;
    setBusy(true);
    setError(null);
    try {
      const resolvedCategory = resolveCategoryForSubmit(category, customCategory);
      const created = await marketplaceApi.submitIncomingOrder(
        {
          order_source: "direct_app",
          shg_slug: shgSlug,
          item: item.trim(),
          category: resolvedCategory,
          quantity,
          target_deadline: deadline,
          budget: budget.trim() || undefined,
          buyer_name: buyerName.trim(),
          buyer_contact: contact.trim(),
          delivery_address: deliveryAddress.trim() || undefined,
          reference_photo_url: photoUrl.trim() || undefined,
          delivery_notes: notes.trim(),
        },
        { role }
      );
      setSubmitted(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit order request.");
    } finally {
      setBusy(false);
    }
  };

  if (submitted) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="rounded-3xl border border-[#BDD3B9] bg-[#E6EFE4] p-7 text-[#1E4029]">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="size-8 shrink-0 text-[#244D32]" aria-hidden="true" />
            <div>
              <h1 className="font-serif text-2xl font-bold">{sfCopy.successTitle}</h1>
              <p className="mt-1 text-sm">{sfCopy.successBody}</p>
            </div>
          </div>

          <div className="mt-5 space-y-2 rounded-2xl bg-white/80 p-4 text-xs text-ink-plum">
            <p className="font-bold">
              {submitted.item} · {submitted.quantity} units ({getProductCategoryLabel(submitted.category, allCopy.categories)})
            </p>
            <p className="inline-flex items-center gap-1.5 font-semibold text-accent-terracotta">
              <Sparkles className="size-3.5" aria-hidden="true" />
              AI Pre-Check: {submitted.precheck_status}
            </p>
            <p>{submitted.precheck_result?.allocation_agent}</p>
            <p>{submitted.precheck_result?.pricing_agent}</p>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <Link
              href="/buyer/orders"
              className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#244D32] px-5 text-sm font-semibold text-white"
            >
              <Package className="size-4" aria-hidden="true" />
              <span>{allCopy.nav.myOrders}</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setSubmitted(null);
                setItem("");
                setBudget("");
                setNotes("");
                setPhotoUrl("");
              }}
              className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-[#244D32]/30 bg-white px-5 text-sm font-semibold text-[#244D32]"
            >
              {copy.title}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/buyer"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border-warm bg-surface-ivory px-3.5 text-xs font-semibold text-ink-plum hover:bg-canvas-peach"
        >
          <ArrowLeft className="size-3.5 text-accent-terracotta" aria-hidden="true" />
          <span>{allCopy.nav.browseShgs}</span>
        </Link>
        <Link
          href="/buyer/orders"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border-warm bg-surface-ivory px-3.5 text-xs font-semibold text-ink-plum hover:bg-canvas-peach"
        >
          <span>{allCopy.nav.myOrders}</span>
        </Link>
      </div>
      <div className="space-y-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-canvas-peach px-3 py-1 text-xs font-semibold text-accent-terracotta">
          <ShoppingBag className="size-3.5" aria-hidden="true" />
          {copy.eyebrow}
        </span>
        <h1 className="font-serif text-2xl font-bold text-ink-plum sm:text-3xl">
          {copy.title}
        </h1>
        <p className="text-sm text-ink-body">{copy.subtitle}</p>
      </div>

      <form
        onSubmit={handleSubmit}
        data-testid="buyer-place-order-form"
        className="space-y-4 rounded-3xl border border-border-warm bg-surface-ivory p-5 shadow-sm sm:p-7"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="po-shg" className="block text-xs font-semibold text-ink-plum">
              {copy.selectShgLabel} *
            </label>
            <select
              id="po-shg"
              required
              value={shgSlug}
              onChange={(e) => setShgSlug(e.target.value)}
              className="h-11 w-full rounded-xl border border-border-warm bg-white px-3 text-sm text-ink-plum focus:border-accent-terracotta focus:outline-none focus:ring-2 focus:ring-accent-terracotta/20"
            >
              {groups.map((g) => (
                <option key={g.id} value={g.slug}>
                  {g.name} {g.village_area ? `— ${g.village_area}` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="po-item" className="block text-xs font-semibold text-ink-plum">
              {copy.itemLabel} *
            </label>
            <input
              id="po-item"
              type="text"
              required
              value={item}
              onChange={(e) => setItem(e.target.value)}
              placeholder="e.g. Cotton conference tote bags with logo"
              className="h-11 w-full rounded-xl border border-border-warm bg-white px-3 text-sm text-ink-plum focus:border-accent-terracotta focus:outline-none focus:ring-2 focus:ring-accent-terracotta/20"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="po-cat" className="block text-xs font-semibold text-ink-plum">
              {copy.categoryLabel}
            </label>
            <select
              id="po-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as ProductCategoryCode)}
              className="h-11 w-full rounded-xl border border-border-warm bg-white px-3 text-sm text-ink-plum focus:border-accent-terracotta focus:outline-none"
            >
              {PRODUCT_CATEGORY_CODES.map((code) => (
                <option key={code} value={code}>
                  {allCopy.categories[code]}
                </option>
              ))}
            </select>
          </div>

          {category === "other" && (
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="po-custom-cat" className="block text-xs font-semibold text-ink-plum">
                {allCopy.customCategoryLabel} *
              </label>
              <input
                id="po-custom-cat"
                type="text"
                required
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder={allCopy.customCategoryPlaceholder}
                className="h-11 w-full rounded-xl border border-border-warm bg-white px-3 text-sm text-ink-plum focus:border-accent-terracotta focus:outline-none"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="po-qty" className="block text-xs font-semibold text-ink-plum">
              {sfCopy.quantityLabel} *
            </label>
            <input
              id="po-qty"
              type="number"
              min={1}
              required
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
              className="h-11 w-full rounded-xl border border-border-warm bg-white px-3 text-sm text-ink-plum tabular-nums focus:border-accent-terracotta focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="po-deadline" className="block text-xs font-semibold text-ink-plum">
              {sfCopy.deadlineLabel} *
            </label>
            <input
              id="po-deadline"
              type="date"
              required
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="h-11 w-full rounded-xl border border-border-warm bg-white px-3 text-sm text-ink-plum focus:border-accent-terracotta focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="po-budget" className="block text-xs font-semibold text-ink-plum">
              {sfCopy.budgetLabel}
            </label>
            <input
              id="po-budget"
              type="number"
              min="0.01"
              step="0.01"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="e.g. 18000"
              className="h-11 w-full rounded-xl border border-border-warm bg-white px-3 text-sm text-ink-plum tabular-nums focus:border-accent-terracotta focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="po-buyer-name" className="block text-xs font-semibold text-ink-plum">
              {sfCopy.buyerNameLabel} *
            </label>
            <input
              id="po-buyer-name"
              type="text"
              required
              value={buyerName}
              onChange={(e) => setBuyerName(e.target.value)}
              className="h-11 w-full rounded-xl border border-border-warm bg-white px-3 text-sm text-ink-plum focus:border-accent-terracotta focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="po-contact" className="block text-xs font-semibold text-ink-plum">
              {sfCopy.contactLabel} *
            </label>
            <input
              id="po-contact"
              type="text"
              required
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="Phone or email"
              className="h-11 w-full rounded-xl border border-border-warm bg-white px-3 text-sm text-ink-plum focus:border-accent-terracotta focus:outline-none"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="po-address" className="block text-xs font-semibold text-ink-plum">
              {sfCopy.deliveryAddressLabel}
            </label>
            <input
              id="po-address"
              type="text"
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              className="h-11 w-full rounded-xl border border-border-warm bg-white px-3 text-sm text-ink-plum focus:border-accent-terracotta focus:outline-none"
            />
          </div>

          <ReferencePhotoField
            idPrefix="po"
            value={photoUrl}
            onChange={setPhotoUrl}
            urlLabel={sfCopy.photoUrlLabel}
            uploadLabel={sfCopy.uploadPhotoLabel}
            removeLabel={sfCopy.removePhotoBtn}
            hintLabel={sfCopy.photoUploadHint}
          />

          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="po-notes" className="block text-xs font-semibold text-ink-plum">
              {sfCopy.notesLabel}
            </label>
            <textarea
              id="po-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-border-warm bg-white p-3 text-sm text-ink-plum focus:border-accent-terracotta focus:outline-none"
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="inline-flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2 text-xs font-medium text-destructive">
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}

        <button
          type="submit"
          disabled={busy || !shgSlug}
          className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-accent-terracotta px-6 text-sm font-semibold text-white transition-colors hover:bg-ink-plum disabled:opacity-60 sm:w-auto"
        >
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <ShoppingBag className="size-4" aria-hidden="true" />}
          <span>{busy ? sfCopy.sendingBtn : copy.submitBtn}</span>
        </button>
      </form>
    </div>
  );
}
