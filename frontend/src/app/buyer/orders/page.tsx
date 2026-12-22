"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Camera,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Package,
  Store,
  XCircle,
} from "lucide-react";
import { getBuyerCopy } from "@/lib/buyer-i18n";
import { useI18n } from "@/lib/i18n";
import { formatInrExact, marketplaceApi } from "@/lib/marketplace-api";
import { useRole } from "@/lib/role-context";
import { cn } from "@/lib/utils";
import type { BuyerEvidencePhoto, BuyerOrderItem } from "@/types/api";

export default function BuyerMyOrdersPage() {
  const { locale } = useI18n();
  const { role } = useRole();
  const allCopy = useMemo(() => getBuyerCopy(locale), [locale]);
  const copy = allCopy.myOrders;

  const [orders, setOrders] = useState<BuyerOrderItem[]>([]);
  const [evidenceMap, setEvidenceMap] = useState<Record<string, BuyerEvidencePhoto[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const list = await marketplaceApi.listBuyerMyOrders({ role });
      setOrders(list);
      const photoEntries = await Promise.all(
        list
          .filter((o) => Boolean(o.internal_order_id))
          .slice(0, 12)
          .map(async (o) => {
            const oid = o.internal_order_id!;
            const photos = await marketplaceApi.getBuyerOrderEvidence(oid, { role });
            return [oid, photos] as const;
          })
      );
      setEvidenceMap(Object.fromEntries(photoEntries));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your orders.");
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    let active = true;
    marketplaceApi
      .listBuyerMyOrders({ role })
      .then(async (list) => {
        if (!active) return;
        setOrders(list);
        const photoEntries = await Promise.all(
          list
            .filter((o) => Boolean(o.internal_order_id))
            .slice(0, 12)
            .map(async (o) => {
              const oid = o.internal_order_id!;
              const photos = await marketplaceApi.getBuyerOrderEvidence(oid, { role });
              return [oid, photos] as const;
            })
        );
        if (!active) return;
        setEvidenceMap(Object.fromEntries(photoEntries));
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load your orders.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [role]);

  const respondQuote = async (requestId: string, action: "accept" | "decline") => {
    setBusyId(requestId);
    try {
      await marketplaceApi.respondToShgQuote(requestId, { action }, { role });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update quote response.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div data-testid="buyer-orders-section" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-canvas-peach px-3 py-1 text-xs font-semibold text-accent-terracotta">
            <Package className="size-3.5" aria-hidden="true" />
            {copy.eyebrow}
          </span>
          <h1 className="font-serif text-2xl font-bold text-ink-plum sm:text-3xl">
            {copy.title}
          </h1>
          <p className="text-sm text-ink-body">{copy.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/buyer/payments"
            className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border-warm bg-surface-ivory px-4 text-sm font-semibold text-ink-plum hover:bg-canvas-peach"
          >
            <CreditCard className="size-4 text-accent-terracotta" aria-hidden="true" />
            <span>{allCopy.nav.payments}</span>
          </Link>
          <Link
            href="/buyer"
            className="inline-flex min-h-10 items-center gap-2 rounded-full bg-accent-terracotta px-5 text-sm font-semibold text-white hover:bg-ink-plum"
          >
            <Store className="size-4" aria-hidden="true" />
            <span>{allCopy.nav.browseShgs}</span>
          </Link>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </p>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-3xl border border-border-warm bg-surface-ivory" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border-warm bg-surface-ivory p-10 text-center">
          <Package className="mx-auto size-10 text-accent-terracotta/60" aria-hidden="true" />
          <h2 className="mt-3 font-serif text-lg font-bold text-ink-plum">{copy.emptyTitle}</h2>
          <p className="mt-1 text-sm text-ink-body">{copy.emptyBody}</p>
          <Link
            href="/buyer/place-order"
            className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-full bg-accent-terracotta px-5 text-sm font-semibold text-white"
          >
            {allCopy.nav.placeOrder}
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((ord) => {
            const reqStatusLabel =
              allCopy.requestStatuses[ord.status as keyof typeof allCopy.requestStatuses] ??
              ord.status;
            const payStatus = ord.ledger?.payment_status ?? "unpaid";
            const payLabel =
              allCopy.paymentStatuses[payStatus as keyof typeof allCopy.paymentStatuses] ??
              payStatus;
            const awaitingBuyerResponse =
              ord.status === "quote_ready" || ord.status === "counter_quote_sent";
            const photos = ord.internal_order_id ? evidenceMap[ord.internal_order_id] ?? [] : [];

            return (
              <article
                key={ord.id}
                className="space-y-4 rounded-3xl border border-border-warm bg-surface-ivory p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-serif text-xl font-bold text-ink-plum">
                        {ord.item}
                      </h2>
                      <span className="rounded-full bg-canvas-peach px-2.5 py-0.5 text-xs font-semibold text-accent-terracotta">
                        {reqStatusLabel}
                      </span>
                      {ord.ledger && (
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                            payStatus === "fully_paid"
                              ? "bg-[#E6EFE4] text-[#244D32]"
                              : payStatus === "balance_due"
                              ? "bg-[#FFF3E0] text-[#8A4B08]"
                              : "bg-white border border-border-warm text-ink-plum"
                          )}
                        >
                          {payLabel}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-body">
                      {ord.shg_name || ord.shg_slug} · {ord.quantity} units · Due {ord.target_deadline}
                    </p>
                  </div>

                  {(ord.quote_total || ord.ledger?.total_amount) && (
                    <div className="rounded-2xl bg-canvas-peach/65 px-4 py-2 text-right">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        {copy.quoteOffered}
                      </p>
                      <p className="font-sans text-lg font-bold text-ink-plum tabular-nums">
                        {formatInrExact(ord.quote_total || ord.ledger?.total_amount)}
                      </p>
                    </div>
                  )}
                </div>

                {/* Quote Terms Strip */}
                {(ord.advance_pct || ord.proposed_deadline) && (
                  <div className="flex flex-wrap gap-3 rounded-2xl border border-border-warm/70 bg-white p-3 text-xs text-ink-plum">
                    {ord.advance_pct !== null && ord.advance_pct !== undefined && ord.advance_pct > 0 && (
                      <span>
                        <strong>{copy.advanceTerms}:</strong> {ord.advance_pct}%
                      </span>
                    )}
                    {ord.proposed_deadline && (
                      <span>
                        <strong>{copy.proposedDeadline}:</strong> {ord.proposed_deadline}
                      </span>
                    )}
                  </div>
                )}

                {/* QC Evidence Thumbnails */}
                {photos.length > 0 && (
                  <div className="space-y-2">
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-plum">
                      <Camera className="size-3.5 text-accent-terracotta" aria-hidden="true" />
                      <span>
                        {copy.qcProofCount} ({photos.length})
                      </span>
                    </p>
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {photos.map((p) => (
                        <div key={p.id} className="shrink-0 overflow-hidden rounded-xl border border-border-warm bg-white">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={p.photo_url} alt={p.caption || p.stage} className="h-20 w-24 object-cover" />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Action Row */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {awaitingBuyerResponse && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === ord.id}
                        onClick={() => void respondQuote(ord.id, "accept")}
                        className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full bg-[#244D32] px-4 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
                      >
                        <CheckCircle2 className="size-3.5" aria-hidden="true" />
                        <span>{copy.acceptQuoteBtn}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === ord.id}
                        onClick={() => void respondQuote(ord.id, "decline")}
                        className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-border-warm bg-white px-4 text-xs font-semibold text-ink-plum hover:bg-canvas-peach"
                      >
                        <XCircle className="size-3.5 text-destructive" aria-hidden="true" />
                        <span>{copy.declineQuoteBtn}</span>
                      </button>
                    </>
                  )}
                  {ord.internal_order_id && (
                    <>
                      <Link
                        href="/buyer/payments"
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-accent-terracotta px-4 text-xs font-semibold text-white hover:bg-ink-plum"
                      >
                        <CreditCard className="size-3.5" aria-hidden="true" />
                        <span>{copy.payNowBtn}</span>
                      </Link>
                      <Link
                        href={`/buyer/${ord.internal_order_id}`}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border-warm bg-white px-4 text-xs font-semibold text-ink-plum hover:bg-canvas-peach"
                      >
                        <ExternalLink className="size-3.5 text-accent-terracotta" aria-hidden="true" />
                        <span>{copy.viewLiveBtn}</span>
                      </Link>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
