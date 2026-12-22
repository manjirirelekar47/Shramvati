"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  MapPin,
  Package,
  ShoppingBag,
  Sparkles,
  Store,
  Users,
  X,
} from "lucide-react";
import { ReferencePhotoField } from "@/components/marketplace/ReferencePhotoField";
import { apiClient } from "@/lib/api";
import { getBuyerCopy } from "@/lib/buyer-i18n";
import { useI18n } from "@/lib/i18n";
import { formatInrExact, marketplaceApi } from "@/lib/marketplace-api";
import { useIsClientHydrated } from "@/lib/persisted-store";
import {
  getProductCategoryLabel,
  normalizeProductCategory,
  PRODUCT_CATEGORY_CODES,
} from "@/lib/product-categories";
import { getPublicPageReturnTarget } from "@/lib/role-access";
import { useRole } from "@/lib/role-context";
import { copyTextToClipboard } from "@/lib/share-slip";
import { cn } from "@/lib/utils";
import type {
  IncomingOrderRequest,
  StorefrontCatalogItem,
  StorefrontDetail,
} from "@/types/api";

function defaultDeadlineIso(daysAhead = 14): string {
  return new Date(Date.now() + daysAhead * 86400000).toISOString().slice(0, 10);
}

function StorefrontContent() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const { locale } = useI18n();
  const { role, isAuthenticated, userProfile, setUserProfile } = useRole();
  const isClientHydrated = useIsClientHydrated();
  const allCopy = useMemo(() => getBuyerCopy(locale), [locale]);
  const copy = allCopy.storefront;
  const returnTarget = getPublicPageReturnTarget(
    role,
    isClientHydrated && isAuthenticated,
    `/shg/${params.slug}`
  );

  const [shop, setShop] = useState<StorefrontDetail | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [selected, setSelected] = useState<StorefrontCatalogItem | null>(null);
  const [quantity, setQuantity] = useState(25);
  const [buyerNameInput, setBuyerName] = useState<string | null>(null);
  const [contactInput, setContact] = useState<string | null>(null);
  const [deliveryAddressInput, setDeliveryAddress] = useState<string | null>(null);
  const buyerName = buyerNameInput ?? (isAuthenticated ? userProfile?.display_name ?? "" : "");
  const contact = contactInput ?? (isAuthenticated ? userProfile?.phone || userProfile?.email || "" : "");
  const deliveryAddress = deliveryAddressInput ?? (isAuthenticated ? userProfile?.delivery_address ?? "" : "");
  const [deadline, setDeadline] = useState("");
  const [budget, setBudget] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<IncomingOrderRequest | null>(null);

  useEffect(() => {
    let active = true;
    const id = window.setTimeout(() => {
      if (active) setDeadline((prev) => prev || defaultDeadlineIso(14));
    }, 0);
    if (isAuthenticated && role === "buyer") {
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
  }, [isAuthenticated, locale, role, setUserProfile]);

  useEffect(() => {
    let active = true;
    marketplaceApi
      .getStorefrontBySlug(params.slug)
      .then((data) => {
        if (active) setShop(data);
      })
      .catch(() => {
        if (active) setLoadError(copy.notFound);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [copy.notFound, params.slug]);

  const filterOptions = useMemo(() => {
    const items = shop?.catalog ?? [];
    const seen = new Set<string>();
    const options: string[] = ["all"];
    for (const item of items) {
      const norm = normalizeProductCategory(item.category);
      if (!seen.has(norm)) {
        seen.add(norm);
        options.push(norm);
      }
    }
    for (const code of PRODUCT_CATEGORY_CODES) {
      if (code !== "other" && !seen.has(code)) {
        seen.add(code);
        options.push(code);
      }
    }
    return options;
  }, [shop?.catalog]);

  const visibleCatalog = useMemo(() => {
    const items = shop?.catalog ?? [];
    if (categoryFilter === "all") return items;
    return items.filter(
      (item) => normalizeProductCategory(item.category) === categoryFilter
    );
  }, [categoryFilter, shop?.catalog]);

  const handleCopyLink = async () => {
    const url = typeof window !== "undefined" ? window.location.href : `/shg/${params.slug}`;
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  async function placeOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!shop || !selected || busy) return;
    setBusy(true);
    setFormError(null);
    try {
      const created = await marketplaceApi.submitIncomingOrder(
        {
          order_source: isAuthenticated ? "direct_app" : "storefront_link",
          item: selected.title,
          category: selected.category,
          quantity,
          target_deadline: deadline,
          delivery_notes: notes.trim(),
          delivery_address: deliveryAddress.trim() || undefined,
          buyer_contact: contact.trim(),
          buyer_name: buyerName.trim(),
          budget: budget.trim() || undefined,
          reference_photo_url: photoUrl.trim() || undefined,
          shg_slug: shop.slug,
        },
        { role: isAuthenticated ? role : undefined }
      );
      setSubmitted(created);
      setSelected(null);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not send order request.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-8">
        <div className="h-44 animate-pulse rounded-3xl border border-border-warm bg-surface-ivory" />
        <div className="grid gap-4 sm:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 animate-pulse rounded-3xl border border-border-warm bg-surface-ivory" />
          ))}
        </div>
      </div>
    );
  }

  if (loadError || !shop) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center">
        <div className="rounded-3xl border border-border-warm bg-surface-ivory p-8">
          <Store className="mx-auto size-10 text-accent-terracotta/70" aria-hidden="true" />
          <p className="mt-3 font-serif text-xl font-bold text-ink-plum">
            {loadError || copy.notFound}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined" && window.history.length > 1) {
                  router.back();
                } else {
                  router.push(returnTarget.fallbackBackHref);
                }
              }}
              className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-border-warm bg-white px-5 text-sm font-semibold text-ink-plum hover:bg-canvas-peach"
            >
              <ArrowLeft className="size-4 text-accent-terracotta" aria-hidden="true" />
              <span>{allCopy.nav.back}</span>
            </button>
            <Link
              href={returnTarget.href}
              className="inline-flex min-h-10 items-center gap-2 rounded-full bg-accent-terracotta px-5 text-sm font-semibold text-white hover:bg-ink-plum"
            >
              <span>{allCopy.nav[returnTarget.labelKey]}</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const shareUrl =
    isClientHydrated && typeof window !== "undefined"
      ? window.location.href
      : `/shg/${shop.slug}`;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Header Banner + QR */}
      <header className="flex flex-wrap items-center justify-between gap-6 rounded-3xl border border-border-warm bg-gradient-to-br from-[#FFF4EC] via-[#FDECE1] to-surface-ivory p-6 sm:p-8">
        <div className="min-w-0 flex-1 space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1 text-xs font-semibold text-accent-terracotta">
            <Store className="size-3.5" aria-hidden="true" />
            {copy.eyebrow}
          </span>
          <h1 className="font-serif text-3xl font-bold text-ink-plum sm:text-4xl">
            {shop.name}
          </h1>
          <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-ink-body">
            {shop.village_area && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5 text-accent-terracotta" aria-hidden="true" />
                {shop.village_area}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Users className="size-3.5 text-accent-terracotta" aria-hidden="true" />
              {shop.member_count ?? 0} {allCopy.browse.membersCount}
            </span>
          </div>
          <p className="max-w-xl text-sm leading-relaxed text-ink-body">{copy.subtitle}</p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-border-warm bg-white px-4 text-xs font-semibold text-ink-plum hover:bg-canvas-peach"
            >
              {copied ? (
                <Check className="size-3.5 text-[#244D32]" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5 text-accent-terracotta" aria-hidden="true" />
              )}
              <span>{copied ? copy.copiedLink : copy.copyLink}</span>
            </button>
            <Link
              href={returnTarget.href}
              data-testid="storefront-return-btn"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border-warm bg-white px-4 text-xs font-semibold text-ink-plum hover:bg-canvas-peach"
            >
              <ArrowLeft className="size-3.5 text-accent-terracotta" aria-hidden="true" />
              <span>{allCopy.nav[returnTarget.labelKey]}</span>
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-border-warm bg-white p-3.5 text-center shadow-xs">
          <QRCodeSVG value={shareUrl} size={116} />
          <p className="mt-1.5 text-[11px] font-semibold text-ink-body">{copy.scanQr}</p>
        </div>
      </header>

      {/* Success Banner */}
      {submitted && (
        <div
          role="status"
          className="space-y-2 rounded-3xl border border-[#BDD3B9] bg-[#E6EFE4] p-5 text-[#1E4029]"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-[#244D32]" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-serif text-lg font-bold">{copy.successTitle}</p>
              <p className="text-xs sm:text-sm">{copy.successBody}</p>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#244D32]">
                <Sparkles className="size-3.5" aria-hidden="true" />
                {submitted.precheck_result?.allocation_agent}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {filterOptions.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={cn(
              "min-h-9 cursor-pointer rounded-full border px-4 text-xs font-semibold transition-colors",
              categoryFilter === cat
                ? "border-accent-terracotta bg-accent-terracotta text-white"
                : "border-border-warm bg-surface-ivory text-ink-plum hover:bg-canvas-peach"
            )}
          >
            {cat === "all"
              ? allCopy.categories.all
              : getProductCategoryLabel(cat, allCopy.categories)}
          </button>
        ))}
      </div>

      {/* Catalog Grid */}
      {visibleCatalog.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border-warm bg-surface-ivory p-10 text-center">
          <Package className="mx-auto size-9 text-accent-terracotta/60" aria-hidden="true" />
          <p className="mt-3 text-sm text-ink-body">{copy.emptyCatalog}</p>
        </div>
      ) : (
        <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleCatalog.map((item) => {
            const firstPhoto = item.sample_photos?.[0];
            return (
              <article
                key={item.id}
                className="flex flex-col overflow-hidden rounded-3xl border border-border-warm bg-surface-ivory transition-colors hover:border-accent-terracotta/60"
              >
                <div className="relative h-44 w-full bg-canvas-peach/60">
                  {firstPhoto ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={firstPhoto}
                      alt={item.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <Package className="size-10 text-accent-terracotta/50" aria-hidden="true" />
                    </div>
                  )}
                  <span className="absolute top-3 left-3 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-ink-plum">
                    {getProductCategoryLabel(item.category, allCopy.categories)}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div className="space-y-2">
                    <h2 className="font-serif text-xl font-bold text-ink-plum">
                      {item.title}
                    </h2>
                    {item.description && (
                      <p className="line-clamp-2 text-xs leading-relaxed text-ink-body">
                        {item.description}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      <span className="rounded-full bg-canvas-peach/80 px-2.5 py-0.5 font-semibold text-ink-plum">
                        {copy.moqLabel}: {item.moq}
                      </span>
                      <span className="font-bold text-ink-plum tabular-nums">
                        {formatInrExact(item.approx_price_min)} – {formatInrExact(item.approx_price_max)}
                        <span className="ml-1 font-normal text-muted-foreground">
                          {copy.perUnit}
                        </span>
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelected(item);
                      setQuantity(item.moq);
                      setFormError(null);
                    }}
                    className="mt-4 inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-accent-terracotta px-4 text-sm font-semibold text-white hover:bg-ink-plum"
                  >
                    <ShoppingBag className="size-4" aria-hidden="true" />
                    <span>{copy.orderBtn}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Order Request Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <form
            onSubmit={placeOrder}
            className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-3xl border border-border-warm bg-surface-ivory p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-accent-terracotta uppercase">
                  {copy.modalTitle}
                </p>
                <h2 className="font-serif text-2xl font-bold text-ink-plum">
                  {selected.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label={copy.cancelBtn}
                className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full border border-border-warm bg-white text-ink-plum"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs font-semibold text-ink-plum">
                <span>{copy.quantityLabel} (min {selected.moq}) *</span>
                <input
                  type="number"
                  min={selected.moq}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(selected.moq, Number(e.target.value) || selected.moq))}
                  className="h-10 w-full rounded-xl border border-border-warm bg-white px-3 text-sm tabular-nums"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-ink-plum">
                <span>{copy.deadlineLabel} *</span>
                <input
                  type="date"
                  required
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="h-10 w-full rounded-xl border border-border-warm bg-white px-3 text-sm"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-ink-plum">
                <span>{copy.buyerNameLabel} *</span>
                <input
                  type="text"
                  required
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  className="h-10 w-full rounded-xl border border-border-warm bg-white px-3 text-sm"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-ink-plum">
                <span>{copy.contactLabel} *</span>
                <input
                  type="text"
                  required
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  className="h-10 w-full rounded-xl border border-border-warm bg-white px-3 text-sm"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-ink-plum sm:col-span-2">
                <span>{copy.deliveryAddressLabel}</span>
                <input
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  className="h-10 w-full rounded-xl border border-border-warm bg-white px-3 text-sm"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-ink-plum">
                <span>{copy.budgetLabel}</span>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className="h-10 w-full rounded-xl border border-border-warm bg-white px-3 text-sm tabular-nums"
                />
              </label>
              <ReferencePhotoField
                idPrefix="sf"
                value={photoUrl}
                onChange={setPhotoUrl}
                urlLabel={copy.photoUrlLabel}
                uploadLabel={copy.uploadPhotoLabel}
                removeLabel={copy.removePhotoBtn}
                hintLabel={copy.photoUploadHint}
                compact
              />
              <label className="space-y-1 text-xs font-semibold text-ink-plum sm:col-span-2">
                <span>{copy.notesLabel}</span>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-border-warm bg-white p-3 text-sm"
                />
              </label>
            </div>

            {formError && (
              <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {formError}
              </p>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-accent-terracotta px-5 text-sm font-semibold text-white hover:bg-ink-plum disabled:opacity-60"
              >
                {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                <span>{busy ? copy.sendingBtn : copy.sendRequestBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full border border-border-warm bg-white px-5 text-sm font-semibold text-ink-plum"
              >
                {copy.cancelBtn}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function ShgStorefrontPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl p-8 text-sm text-ink-body">Loading SHG storefront…</div>}>
      <StorefrontContent />
    </Suspense>
  );
}
