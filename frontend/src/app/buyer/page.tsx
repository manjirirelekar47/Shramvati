"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  MapPin,
  Package,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  Users,
} from "lucide-react";
import { apiClient } from "@/lib/api";
import { getBuyerCopy } from "@/lib/buyer-i18n";
import { useI18n } from "@/lib/i18n";
import { marketplaceApi } from "@/lib/marketplace-api";
import {
  getProductCategoryLabel,
  normalizeProductCategory,
  PRODUCT_CATEGORY_CODES,
} from "@/lib/product-categories";
import { useRole } from "@/lib/role-context";
import { cn } from "@/lib/utils";
import type { PublicShgSummary } from "@/types/api";

function tokenizeLocation(value: string | null | undefined): string[] {
  return (value ?? "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 3 && !["maharashtra", "india", "road", "near"].includes(tok));
}

export default function BuyerBrowseShgsPage() {
  const { locale } = useI18n();
  const { role, userProfile, setUserProfile } = useRole();
  const allCopy = useMemo(() => getBuyerCopy(locale), [locale]);
  const copy = allCopy.browse;

  const [groups, setGroups] = useState<PublicShgSummary[]>([]);
  const [pastCategories, setPastCategories] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savedSlugsOverride, setSavedSlugsOverride] = useState<string[] | null>(null);
  const savedSlugs = useMemo(
    () => savedSlugsOverride ?? userProfile?.saved_shg_slugs ?? [],
    [savedSlugsOverride, userProfile?.saved_shg_slugs]
  );

  useEffect(() => {
    let active = true;
    marketplaceApi
      .listStorefronts()
      .then((list) => {
        if (active) setGroups(list);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load SHG storefronts.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    if (role === "buyer") {
      marketplaceApi
        .listBuyerMyOrders({ role: "buyer" })
        .then((orders) => {
          if (!active) return;
          const cats = Array.from(
            new Set(orders.map((o) => normalizeProductCategory(o.category)).filter(Boolean))
          );
          setPastCategories(cats);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [role]);

  const buyerCityTokens = useMemo(
    () => new Set(tokenizeLocation(userProfile?.delivery_address)),
    [userProfile?.delivery_address]
  );
  const pastCategorySet = useMemo(() => new Set(pastCategories), [pastCategories]);

  const enriched = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groups
      .map((g) => {
        const shgCats = (g.categories ?? []).map((c) => normalizeProductCategory(c));
        const shgTitles = g.product_titles ?? [];
        const locTokens = tokenizeLocation(g.village_area);
        const nearYou =
          buyerCityTokens.size > 0 && locTokens.some((tok) => buyerCityTokens.has(tok));
        const matchesNeeds =
          pastCategorySet.size > 0 && shgCats.some((c) => pastCategorySet.has(c));
        const score = (nearYou ? 2 : 0) + (matchesNeeds ? 1 : 0);
        return {
          group: g,
          shgCats,
          shgTitles,
          nearYou,
          matchesNeeds,
          score,
        };
      })
      .filter((entry) => {
        if (categoryFilter !== "all" && !entry.shgCats.includes(categoryFilter)) {
          return false;
        }
        if (!q) return true;
        return (
          entry.group.name.toLowerCase().includes(q) ||
          (entry.group.village_area ?? "").toLowerCase().includes(q) ||
          entry.group.slug.toLowerCase().includes(q) ||
          entry.shgTitles.some((t) => t.toLowerCase().includes(q)) ||
          entry.shgCats.some((c) =>
            getProductCategoryLabel(c, allCopy.categories).toLowerCase().includes(q)
          )
        );
      })
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.group.name.localeCompare(b.group.name);
      });
  }, [allCopy.categories, buyerCityTokens, categoryFilter, groups, pastCategorySet, search]);

  const hasRecommendations = enriched.some((e) => e.score > 0);

  const toggleSaveShg = async (slug: string) => {
    const next = savedSlugs.includes(slug)
      ? savedSlugs.filter((s) => s !== slug)
      : [...savedSlugs, slug];
    setSavedSlugsOverride(next);
    if (role === "buyer") {
      try {
        const updated = await apiClient.updateMyProfile(
          { saved_shg_slugs: next },
          { role: "buyer", locale }
        );
        setUserProfile(updated);
      } catch {
        // Keep optimistic UI toggle
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section
        data-testid="buyer-browse-hero"
        className="rounded-3xl border border-border-warm bg-gradient-to-br from-[#FFF4EC] via-[#FDECE1] to-surface-ivory p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-accent-terracotta">
              <Store className="size-3.5" aria-hidden="true" />
              {copy.eyebrow}
            </span>
            <h1 className="font-serif text-2xl font-bold text-ink-plum sm:text-3xl">
              {copy.title}
            </h1>
            <p className="text-sm leading-relaxed text-ink-body">{copy.subtitle}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/buyer/place-order"
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-accent-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-ink-plum"
            >
              <ShoppingBag className="size-4" aria-hidden="true" />
              <span>{copy.placeDirectCta}</span>
            </Link>
            <Link
              href="/buyer/orders"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border-warm bg-white px-5 text-sm font-semibold text-ink-plum transition-colors hover:bg-canvas-peach"
            >
              <Package className="size-4 text-accent-terracotta" aria-hidden="true" />
              <span>{copy.myOrdersCta}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Search Bar & Category Filter Pills */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex h-12 w-full max-w-md items-center gap-2.5 rounded-full border border-border-warm bg-surface-ivory px-4 focus-within:border-accent-terracotta focus-within:ring-2 focus-within:ring-accent-terracotta/20">
            <Search className="size-4 shrink-0 text-accent-terracotta" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={copy.searchPlaceholder}
              data-testid="buyer-browse-search"
              className="h-full w-full bg-transparent text-sm text-ink-plum placeholder:text-muted-foreground focus:outline-none"
            />
          </div>
          {hasRecommendations && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-canvas-peach px-3 py-1.5 text-xs font-semibold text-ink-plum">
              <Sparkles className="size-3.5 text-accent-terracotta" aria-hidden="true" />
              {copy.recommendedHeading}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2" data-testid="buyer-category-filters">
          {(["all", ...PRODUCT_CATEGORY_CODES.filter((c) => c !== "other")] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={cn(
                "min-h-8 cursor-pointer rounded-full border px-3.5 text-xs font-semibold transition-colors",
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
      </div>

      {error && (
        <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </p>
      )}

      {/* SHG Grid */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-48 animate-pulse rounded-3xl border border-border-warm bg-surface-ivory" />
          ))}
        </div>
      ) : enriched.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border-warm bg-surface-ivory p-10 text-center">
          <Store className="mx-auto size-9 text-accent-terracotta/60" aria-hidden="true" />
          <h2 className="mt-3 font-serif text-lg font-bold text-ink-plum">{copy.emptyTitle}</h2>
          <p className="mt-1 text-sm text-ink-body">{copy.emptyBody}</p>
        </div>
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {enriched.map(({ group, nearYou, matchesNeeds, shgCats }) => {
            const isSaved = savedSlugs.includes(group.slug);
            return (
              <article
                key={group.id}
                data-testid={`shg-card-${group.slug}`}
                className="flex flex-col justify-between rounded-3xl border border-border-warm bg-surface-ivory p-5 transition-colors hover:border-accent-terracotta/60"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex size-10 items-center justify-center rounded-2xl bg-canvas-peach text-accent-terracotta">
                      <Store className="size-5" aria-hidden="true" />
                    </span>
                    <button
                      type="button"
                      onClick={() => void toggleSaveShg(group.slug)}
                      className={cn(
                        "inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-colors",
                        isSaved
                          ? "border-accent-terracotta/40 bg-canvas-peach text-accent-terracotta"
                          : "border-border-warm bg-white text-ink-plum hover:bg-canvas-peach/60"
                      )}
                    >
                      {isSaved ? (
                        <BookmarkCheck className="size-3.5" aria-hidden="true" />
                      ) : (
                        <Bookmark className="size-3.5" aria-hidden="true" />
                      )}
                      <span>{isSaved ? copy.savedShg : copy.saveShg}</span>
                    </button>
                  </div>

                  {(nearYou || matchesNeeds || (group.active_items ?? 0) === 0) && (
                    <div className="flex flex-wrap gap-1.5">
                      {nearYou && (
                        <span
                          data-testid={`badge-near-you-${group.slug}`}
                          className="inline-flex items-center gap-1 rounded-full border border-[#BCD4B8] bg-[#E6EFE4] px-2.5 py-0.5 text-[11px] font-bold text-[#244D32]"
                        >
                          <MapPin className="size-3" aria-hidden="true" />
                          {copy.nearYouBadge}
                        </span>
                      )}
                      {matchesNeeds && (
                        <span
                          data-testid={`badge-matches-needs-${group.slug}`}
                          className="inline-flex items-center gap-1 rounded-full border border-[#E7D099] bg-[#FBF2DB] px-2.5 py-0.5 text-[11px] font-bold text-[#8A5410]"
                        >
                          <Sparkles className="size-3" aria-hidden="true" />
                          {copy.matchesNeedsBadge}
                        </span>
                      )}
                      {(group.active_items ?? 0) === 0 && (
                        <span className="inline-flex items-center rounded-full border border-border-warm bg-canvas-peach/70 px-2.5 py-0.5 text-[11px] font-semibold text-ink-plum">
                          {copy.noItemsYetBadge}
                        </span>
                      )}
                    </div>
                  )}

                  <div>
                    <h2 className="font-serif text-xl font-bold text-ink-plum">
                      {group.name}
                    </h2>
                    {group.village_area && (
                      <p className="mt-1 inline-flex items-center gap-1 text-xs text-ink-body">
                        <MapPin className="size-3.5 text-accent-terracotta" aria-hidden="true" />
                        <span>{group.village_area}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 rounded-full bg-canvas-peach/60 px-2.5 py-1 font-medium text-ink-plum">
                      <Package className="size-3 text-accent-terracotta" aria-hidden="true" />
                      {group.active_items ?? 0} {copy.itemsCount}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-canvas-peach/60 px-2.5 py-1 font-medium text-ink-plum">
                      <Users className="size-3 text-accent-terracotta" aria-hidden="true" />
                      {group.member_count ?? 0} {copy.membersCount}
                    </span>
                  </div>

                  {shgCats.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {shgCats.slice(0, 3).map((cat) => (
                        <span
                          key={cat}
                          className="rounded-full border border-border-warm/80 bg-white px-2.5 py-0.5 text-[10.5px] font-semibold text-ink-body"
                        >
                          {getProductCategoryLabel(cat, allCopy.categories)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <Link
                  href={`/shg/${group.slug}`}
                  className="mt-5 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-full bg-accent-terracotta px-4 text-sm font-semibold text-white transition-colors hover:bg-ink-plum"
                >
                  <span>{copy.viewStorefront}</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
