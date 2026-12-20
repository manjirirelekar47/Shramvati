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
  Store,
  Users,
} from "lucide-react";
import { apiClient } from "@/lib/api";
import { getBuyerCopy } from "@/lib/buyer-i18n";
import { useI18n } from "@/lib/i18n";
import { marketplaceApi } from "@/lib/marketplace-api";
import { useRole } from "@/lib/role-context";
import { cn } from "@/lib/utils";
import type { PublicShgSummary } from "@/types/api";

export default function BuyerBrowseShgsPage() {
  const { locale } = useI18n();
  const { role, userProfile, setUserProfile } = useRole();
  const copy = useMemo(() => getBuyerCopy(locale).browse, [locale]);

  const [groups, setGroups] = useState<PublicShgSummary[]>([]);
  const [search, setSearch] = useState("");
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
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        (g.village_area ?? "").toLowerCase().includes(q) ||
        g.slug.toLowerCase().includes(q)
    );
  }, [groups, search]);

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

      {/* Search Bar */}
      <div className="flex h-12 max-w-md items-center gap-2.5 rounded-full border border-border-warm bg-surface-ivory px-4 focus-within:border-accent-terracotta focus-within:ring-2 focus-within:ring-accent-terracotta/20">
        <Search className="size-4 shrink-0 text-accent-terracotta" aria-hidden="true" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={copy.searchPlaceholder}
          className="h-full w-full bg-transparent text-sm text-ink-plum placeholder:text-muted-foreground focus:outline-none"
        />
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
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border-warm bg-surface-ivory p-10 text-center">
          <Store className="mx-auto size-9 text-accent-terracotta/60" aria-hidden="true" />
          <h2 className="mt-3 font-serif text-lg font-bold text-ink-plum">{copy.emptyTitle}</h2>
          <p className="mt-1 text-sm text-ink-body">{copy.emptyBody}</p>
        </div>
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((group) => {
            const isSaved = savedSlugs.includes(group.slug);
            return (
              <article
                key={group.id}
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
