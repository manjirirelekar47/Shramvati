"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Building2,
  Check,
  FileText,
  Globe,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  ShoppingBag,
  Store,
  UserRound,
  Wallet,
} from "lucide-react";
import { apiClient } from "@/lib/api";
import { getBuyerCopy } from "@/lib/buyer-i18n";
import { LOCALE_OPTIONS, type Locale, useI18n } from "@/lib/i18n";
import { formatInrExact, marketplaceApi, toPaise } from "@/lib/marketplace-api";
import { useRole } from "@/lib/role-context";
import { cn } from "@/lib/utils";
import type { ProfileMeResponse, PublicShgSummary } from "@/types/api";

export function BuyerProfileView() {
  const router = useRouter();
  const { locale, setLocale } = useI18n();
  const { role, setRole, setUserProfile, logout, canSwitchRole } = useRole();
  const copy = useMemo(() => getBuyerCopy(locale).buyerProfile, [locale]);

  const [profile, setProfile] = useState<ProfileMeResponse | null>(null);
  const [storefronts, setStorefronts] = useState<PublicShgSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [savedSlugs, setSavedSlugs] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [computedStats, setComputedStats] = useState<{
    active_orders: number;
    total_spent: string;
    pending_balance: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiClient.getMyProfile({ role: "buyer", locale }),
      marketplaceApi.listStorefronts().catch(() => [] as PublicShgSummary[]),
      marketplaceApi.listBuyerMyOrders({ role: "buyer" }).catch(() => []),
    ])
      .then(([res, shops, orders]) => {
        if (!active) return;
        setProfile(res);
        setUserProfile(res);
        setDisplayName(res.display_name || "Buyer (Demo)");
        setBusinessName(res.business_name || "");
        setPhone(res.phone || "");
        setEmail(res.email || "");
        setDeliveryAddress(res.delivery_address || "");
        setGstNumber(res.gst_number || "");
        setSavedSlugs(res.saved_shg_slugs || []);
        setStorefronts(shops);
        if (orders.length > 0) {
          let activeCount = 0;
          let spentPaise = 0;
          let balancePaise = 0;
          for (const ord of orders) {
            if (ord.status !== "declined" && ord.status !== "buyer_declined" && !ord.buyer_paid) {
              activeCount += 1;
            }
            if (ord.ledger) {
              spentPaise += toPaise(ord.ledger.advance_paid);
              balancePaise += toPaise(ord.ledger.balance_pending);
            }
          }
          setComputedStats({
            active_orders: activeCount,
            total_spent: (spentPaise / 100).toFixed(2),
            pending_balance: (balancePaise / 100).toFixed(2),
          });
        }
        setLoadError(null);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : "Could not load buyer profile.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [locale, role, setUserProfile]);

  const savedStorefronts = useMemo(() => {
    if (!savedSlugs.length) return [];
    const bySlug = new Map(storefronts.map((s) => [s.slug, s]));
    return savedSlugs.map((slug) => bySlug.get(slug)).filter(Boolean) as PublicShgSummary[];
  }, [savedSlugs, storefronts]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setSaveError(null);
    setSaveMessage(null);
    try {
      const updated = await apiClient.updateMyProfile(
        {
          display_name: displayName.trim() || "Buyer",
          business_name: businessName.trim(),
          phone: phone.trim() || null,
          email: email.trim() || null,
          delivery_address: deliveryAddress.trim(),
          gst_number: gstNumber.trim().toUpperCase() || null,
          saved_shg_slugs: savedSlugs,
        },
        { role: "buyer", locale }
      );
      setProfile(updated);
      setUserProfile(updated);
      setSaveMessage(copy.savedNote);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  };

  const stats = computedStats ?? profile?.buyer_stats ?? {};

  return (
    <div
      className="mx-auto w-full max-w-3xl space-y-6"
      data-testid="profile-view-buyer"
    >
      {/* Centered Editorial Heading */}
      <div className="mx-auto max-w-xl space-y-2 text-center">
        <span className="mx-auto inline-flex size-11 items-center justify-center rounded-2xl border border-border-warm bg-canvas-peach text-accent-terracotta shadow-xs">
          <ShoppingBag className="size-5" aria-hidden="true" />
        </span>
        <h1 className="font-serif text-2xl font-bold tracking-tight text-ink-plum sm:text-3xl">
          {copy.heading}
        </h1>
        <p className="text-xs leading-relaxed text-ink-body sm:text-sm">
          {copy.subheading}
        </p>
      </div>

      {/* Order Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-border-warm bg-surface-ivory p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <Package className="size-4 text-accent-terracotta" aria-hidden="true" />
            <span>{copy.activeOrders}</span>
          </div>
          <p className="mt-1.5 font-sans text-2xl font-bold text-ink-plum tabular-nums">
            {stats.active_orders ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-border-warm bg-surface-ivory p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <Wallet className="size-4 text-[#244D32]" aria-hidden="true" />
            <span>{copy.totalSpent}</span>
          </div>
          <p className="mt-1.5 font-sans text-2xl font-bold text-ink-plum tabular-nums">
            {formatInrExact(stats.total_spent ?? "0.00")}
          </p>
        </div>
        <div className="rounded-2xl border border-border-warm bg-surface-ivory p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <ShoppingBag className="size-4 text-accent-terracotta" aria-hidden="true" />
            <span>{copy.pendingBalance}</span>
          </div>
          <p className="mt-1.5 font-sans text-2xl font-bold text-ink-plum tabular-nums">
            {formatInrExact(stats.pending_balance ?? "0.00")}
          </p>
        </div>
      </div>

      {/* Main Buyer Profile Card */}
      <div className="rounded-3xl border border-border-warm bg-surface-ivory p-5 shadow-sm sm:p-7">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-border-warm/70 pb-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex size-10 items-center justify-center rounded-2xl bg-accent-terracotta text-white">
              <UserRound className="size-5" aria-hidden="true" />
            </span>
            <div>
              <span className="inline-flex items-center rounded-full bg-canvas-peach px-2.5 py-0.5 text-[11px] font-semibold text-accent-terracotta">
                {copy.roleBadge}
              </span>
              <h2 className="mt-0.5 font-serif text-xl font-bold text-ink-plum">
                {displayName || "Buyer"}
              </h2>
            </div>
          </div>
          <Link
            href="/buyer"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border-warm bg-canvas-peach/60 px-4 text-xs font-semibold text-ink-plum transition-colors hover:bg-canvas-peach"
          >
            <Store className="size-3.5 text-accent-terracotta" aria-hidden="true" />
            <span>{copy.browseShgsCta}</span>
          </Link>
        </div>

        {loading ? (
          <div className="space-y-3">
            <div className="h-12 animate-pulse rounded-xl bg-canvas-peach/60" />
            <div className="h-12 animate-pulse rounded-xl bg-canvas-peach/60" />
            <div className="h-24 animate-pulse rounded-xl bg-canvas-peach/60" />
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
          >
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            <span>{loadError}</span>
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            <h3 className="font-sans text-sm font-bold text-ink-plum">
              {copy.identityTitle}
            </h3>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="buyer-display-name" className="block text-xs font-semibold text-ink-plum">
                  {copy.displayNameLabel}
                </label>
                <div className="flex h-11 items-center gap-2 rounded-xl border border-border-warm bg-white px-3 focus-within:border-accent-terracotta focus-within:ring-2 focus-within:ring-accent-terracotta/20">
                  <UserRound className="size-4 shrink-0 text-accent-terracotta" aria-hidden="true" />
                  <input
                    id="buyer-display-name"
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="h-full w-full bg-transparent text-sm text-ink-plum focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="buyer-business-name" className="block text-xs font-semibold text-ink-plum">
                  {copy.businessNameLabel}
                </label>
                <div className="flex h-11 items-center gap-2 rounded-xl border border-border-warm bg-white px-3 focus-within:border-accent-terracotta focus-within:ring-2 focus-within:ring-accent-terracotta/20">
                  <Building2 className="size-4 shrink-0 text-accent-terracotta" aria-hidden="true" />
                  <input
                    id="buyer-business-name"
                    type="text"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder={copy.businessNamePlaceholder}
                    className="h-full w-full bg-transparent text-sm text-ink-plum placeholder:text-muted-foreground focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="buyer-phone" className="block text-xs font-semibold text-ink-plum">
                  {copy.phoneLabel}
                </label>
                <div className="flex h-11 items-center gap-2 rounded-xl border border-border-warm bg-white px-3 focus-within:border-accent-terracotta focus-within:ring-2 focus-within:ring-accent-terracotta/20">
                  <Phone className="size-4 shrink-0 text-accent-terracotta" aria-hidden="true" />
                  <input
                    id="buyer-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9823011299"
                    className="h-full w-full bg-transparent text-sm text-ink-plum placeholder:text-muted-foreground focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="buyer-email" className="block text-xs font-semibold text-ink-plum">
                  {copy.emailLabel}
                </label>
                <div className="flex h-11 items-center gap-2 rounded-xl border border-border-warm bg-white px-3 focus-within:border-accent-terracotta focus-within:ring-2 focus-within:ring-accent-terracotta/20">
                  <Mail className="size-4 shrink-0 text-accent-terracotta" aria-hidden="true" />
                  <input
                    id="buyer-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={copy.emailPlaceholder}
                    className="h-full w-full bg-transparent text-sm text-ink-plum placeholder:text-muted-foreground focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="buyer-address" className="block text-xs font-semibold text-ink-plum">
                {copy.deliveryAddressLabel}
              </label>
              <div className="flex items-start gap-2 rounded-xl border border-border-warm bg-white px-3 py-2.5 focus-within:border-accent-terracotta focus-within:ring-2 focus-within:ring-accent-terracotta/20">
                <MapPin className="mt-0.5 size-4 shrink-0 text-accent-terracotta" aria-hidden="true" />
                <textarea
                  id="buyer-address"
                  rows={2}
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder={copy.deliveryAddressPlaceholder}
                  className="w-full resize-none bg-transparent text-sm text-ink-plum placeholder:text-muted-foreground focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="buyer-gst" className="block text-xs font-semibold text-ink-plum">
                {copy.gstLabel}
              </label>
              <div className="flex h-11 items-center gap-2 rounded-xl border border-border-warm bg-white px-3 focus-within:border-accent-terracotta focus-within:ring-2 focus-within:ring-accent-terracotta/20">
                <FileText className="size-4 shrink-0 text-accent-terracotta" aria-hidden="true" />
                <input
                  id="buyer-gst"
                  type="text"
                  value={gstNumber}
                  onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                  placeholder={copy.gstPlaceholder}
                  className="h-full w-full bg-transparent font-mono text-sm text-ink-plum placeholder:text-muted-foreground focus:outline-none"
                />
              </div>
            </div>

            {saveError && (
              <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2 text-xs font-medium text-destructive">
                {saveError}
              </p>
            )}
            {saveMessage && (
              <p role="status" className="inline-flex items-center gap-1.5 rounded-xl border border-[#BDD3B9] bg-[#E6EFE4] px-3.5 py-2 text-xs font-semibold text-[#244D32]">
                <Check className="size-3.5" aria-hidden="true" />
                <span>{saveMessage}</span>
              </p>
            )}

            <div className="pt-1">
              <button
                type="submit"
                disabled={saving}
                data-testid="save-buyer-profile-btn"
                className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-accent-terracotta px-6 text-sm font-semibold text-white transition-colors hover:bg-ink-plum disabled:opacity-60 sm:w-auto"
              >
                {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
                <span>{saving ? copy.savingBtn : copy.saveBtn}</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Saved & Recent SHGs */}
      <div className="rounded-3xl border border-border-warm bg-surface-ivory p-5 sm:p-6">
        <h3 className="font-sans text-sm font-bold text-ink-plum">
          {copy.savedShgsTitle}
        </h3>
        {savedStorefronts.length === 0 ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-border-warm bg-canvas-peach/40 p-4 text-xs text-ink-body">
            <span>{copy.noSavedShgs}</span>
            <Link
              href="/buyer"
              className="rounded-full bg-ink-plum px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              {copy.browseShgsCta}
            </Link>
          </div>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {savedStorefronts.map((shop) => (
              <Link
                key={shop.slug}
                href={`/shg/${shop.slug}`}
                className="flex items-center justify-between gap-3 rounded-2xl border border-border-warm bg-white p-3.5 transition-colors hover:border-accent-terracotta/60 hover:bg-canvas-peach/30"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink-plum">{shop.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {shop.village_area || "Shramvati Verified SHG"}
                  </p>
                </div>
                <Store className="size-4 shrink-0 text-accent-terracotta" aria-hidden="true" />
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Language & Account Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-border-warm bg-surface-ivory p-5 sm:p-6">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-plum">
            <Globe className="size-4 text-accent-terracotta" aria-hidden="true" />
            <span>{copy.languageTitle}</span>
          </p>
          <div className="inline-flex items-center rounded-full border border-border-warm bg-white p-0.5">
            {LOCALE_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => setLocale(opt.code as Locale)}
                className={cn(
                  "min-h-9 cursor-pointer rounded-full px-3 text-xs font-semibold transition-colors",
                  locale === opt.code
                    ? "bg-ink-plum text-white"
                    : "text-ink-plum hover:bg-canvas-peach/60"
                )}
              >
                {opt.shortLabel === "EN" ? "EN" : opt.nativeLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canSwitchRole && (
            <button
              type="button"
              onClick={() => {
                setRole("leader");
                router.push("/profile");
              }}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-border-warm bg-white px-4 text-xs font-semibold text-ink-plum hover:bg-canvas-peach"
            >
              <RefreshCw className="size-3.5 text-accent-terracotta" aria-hidden="true" />
              <span>{copy.switchRoleCta}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              logout();
              router.push("/login");
            }}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-border-warm bg-white px-4 text-xs font-semibold text-ink-plum hover:bg-canvas-peach"
          >
            <LogOut className="size-3.5 text-accent-terracotta" aria-hidden="true" />
            <span>{copy.logoutCta}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
