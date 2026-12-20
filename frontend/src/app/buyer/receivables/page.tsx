"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Image as ImageIcon,
  Search,
  Wallet,
  X,
} from "lucide-react";
import { LeaderOrdersSubTabs } from "@/components/orders/LeaderOrdersSubTabs";
import { getBuyerCopy } from "@/lib/buyer-i18n";
import { useI18n } from "@/lib/i18n";
import { formatInrExact, marketplaceApi, toPaise } from "@/lib/marketplace-api";
import { useRole } from "@/lib/role-context";
import { cn } from "@/lib/utils";
import type { BuyerReceivableRow } from "@/types/api";

export default function BuyerReceivablesPage() {
  const { locale } = useI18n();
  const { role } = useRole();
  const allCopy = useMemo(() => getBuyerCopy(locale), [locale]);
  const copy = allCopy.receivables;

  const [items, setItems] = useState<BuyerReceivableRow[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [razorpayConfigured, setRazorpayConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [previewProof, setPreviewProof] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [rows, rzp] = await Promise.all([
        marketplaceApi.listBuyerReceivables({ role }),
        marketplaceApi.getRazorpayStatus(),
      ]);
      setItems(rows);
      setRazorpayConfigured(rzp.configured);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load buyer receivables.");
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    let active = true;
    Promise.all([
      marketplaceApi.listBuyerReceivables({ role }),
      marketplaceApi.getRazorpayStatus(),
    ])
      .then(([rows, rzp]) => {
        if (!active) return;
        setItems(rows);
        setRazorpayConfigured(rzp.configured);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load buyer receivables.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [role]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((row) => {
      if (statusFilter !== "all" && row.payment_status !== statusFilter) return false;
      if (!q) return true;
      return (
        row.buyer_name.toLowerCase().includes(q) ||
        row.buyer_contact.toLowerCase().includes(q) ||
        row.order.toLowerCase().includes(q) ||
        (row.utr ?? "").toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  const totals = useMemo(() => {
    let totalPaise = 0;
    let collectedPaise = 0;
    let pendingProofCount = 0;
    for (const r of items) {
      totalPaise += toPaise(r.total_amount);
      collectedPaise += toPaise(r.advance_paid);
      if (r.pending_confirmation) pendingProofCount += 1;
    }
    return {
      total: totalPaise / 100,
      collected: collectedPaise / 100,
      pendingProofs: pendingProofCount,
    };
  }, [items]);

  const handleConfirmUtr = async (orderId: string) => {
    setBusyOrderId(orderId);
    setError(null);
    try {
      await marketplaceApi.confirmBuyerPaymentProof(orderId, { role });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify UTR proof.");
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCreateLink = async (item: BuyerReceivableRow, partial: boolean) => {
    setBusyOrderId(item.order_id);
    setError(null);
    try {
      const advAmount = partial
        ? ((toPaise(item.total_amount) * 30) / 100 / 100).toFixed(2)
        : undefined;
      await marketplaceApi.createRazorpayLink(
        item.order_id,
        {
          amount: item.total_amount,
          allow_partial: partial,
          first_min_partial_amount: advAmount,
        },
        { role }
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.razorpayDisabledHint);
    } finally {
      setBusyOrderId(null);
    }
  };

  return (
    <div className="min-w-0 space-y-6">
      <LeaderOrdersSubTabs />

      <div className="space-y-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-canvas-peach px-3 py-1 text-xs font-semibold text-accent-terracotta">
          <Wallet className="size-3.5" aria-hidden="true" />
          {copy.eyebrow}
        </span>
        <h1 className="font-serif text-2xl font-bold text-ink-plum sm:text-3xl">
          {copy.title}
        </h1>
        <p className="text-sm text-ink-body">{copy.subtitle}</p>
      </div>

      {/* KPI Strip */}
      <div
        data-testid="receivables-kpi-strip"
        className="grid grid-cols-1 gap-3 sm:grid-cols-3"
      >
        <div className="rounded-2xl border border-border-warm bg-surface-ivory p-4">
          <p className="text-xs font-medium text-muted-foreground">{copy.totalReceivable}</p>
          <p className="mt-1 font-sans text-2xl font-bold text-ink-plum tabular-nums">
            {formatInrExact(totals.total)}
          </p>
        </div>
        <div className="rounded-2xl border border-border-warm bg-surface-ivory p-4">
          <p className="text-xs font-medium text-muted-foreground">{copy.totalCollected}</p>
          <p className="mt-1 font-sans text-2xl font-bold text-[#244D32] tabular-nums">
            {formatInrExact(totals.collected)}
          </p>
        </div>
        <div className="rounded-2xl border border-border-warm bg-surface-ivory p-4">
          <p className="text-xs font-medium text-muted-foreground">{copy.pendingProofs}</p>
          <p className="mt-1 font-sans text-2xl font-bold text-accent-terracotta tabular-nums">
            {totals.pendingProofs}
          </p>
        </div>
      </div>

      {/* Search & Status Filter */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-11 min-w-[240px] flex-1 max-w-sm items-center gap-2 rounded-full border border-border-warm bg-surface-ivory px-4">
          <Search className="size-4 text-accent-terracotta" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={copy.searchPlaceholder}
            className="h-full w-full bg-transparent text-sm text-ink-plum placeholder:text-muted-foreground focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-11 rounded-full border border-border-warm bg-surface-ivory px-4 text-xs font-semibold text-ink-plum"
        >
          <option value="all">{copy.filterAll}</option>
          <option value="unpaid">{allCopy.paymentStatuses.unpaid}</option>
          <option value="advance_paid">{allCopy.paymentStatuses.advance_paid}</option>
          <option value="balance_due">{allCopy.paymentStatuses.balance_due}</option>
          <option value="fully_paid">{allCopy.paymentStatuses.fully_paid}</option>
        </select>
      </div>

      {error && (
        <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </p>
      )}

      {/* Receivables Table */}
      <div className="overflow-x-auto rounded-3xl border border-border-warm bg-surface-ivory">
        {loading ? (
          <div className="h-44 animate-pulse bg-surface-ivory" />
        ) : filtered.length === 0 ? (
          <p className="p-8 text-center text-sm text-ink-body">{copy.emptyBody}</p>
        ) : (
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead className="border-b border-border-warm bg-canvas-peach/65 text-xs font-semibold text-ink-plum">
              <tr>
                <th className="p-3.5">{copy.cols.buyer}</th>
                <th className="p-3.5">{copy.cols.contact}</th>
                <th className="p-3.5">{copy.cols.orderQty}</th>
                <th className="p-3.5 text-right">{copy.cols.total}</th>
                <th className="p-3.5 text-right">{copy.cols.advancePaid}</th>
                <th className="p-3.5 text-right">{copy.cols.balance}</th>
                <th className="p-3.5">{copy.cols.status}</th>
                <th className="p-3.5">{copy.cols.proof}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-warm/60 text-xs">
              {filtered.map((item) => {
                const statusLabel =
                  allCopy.paymentStatuses[
                    item.payment_status as keyof typeof allCopy.paymentStatuses
                  ] ?? item.payment_status;
                return (
                  <tr key={item.order_id} className="hover:bg-canvas-peach/25">
                    <td className="p-3.5 font-semibold text-ink-plum">{item.buyer_name}</td>
                    <td className="p-3.5 text-ink-body">{item.buyer_contact || "—"}</td>
                    <td className="p-3.5 text-ink-plum">
                      {item.order} · <span className="font-mono">{item.quantity}</span>
                    </td>
                    <td className="p-3.5 text-right font-semibold text-ink-plum tabular-nums">
                      {formatInrExact(item.total_amount)}
                    </td>
                    <td className="p-3.5 text-right font-semibold text-[#244D32] tabular-nums">
                      {formatInrExact(item.advance_paid)}
                    </td>
                    <td className="p-3.5 text-right font-semibold text-accent-terracotta tabular-nums">
                      {formatInrExact(item.balance_pending)}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                          item.payment_status === "fully_paid"
                            ? "bg-[#E6EFE4] text-[#244D32]"
                            : item.payment_status === "balance_due"
                            ? "bg-[#FFF3E0] text-[#8A4B08]"
                            : "bg-canvas-peach text-accent-terracotta"
                        )}
                      >
                        {item.payment_status === "fully_paid" ? (
                          <CheckCircle2 className="size-3" />
                        ) : (
                          <Clock className="size-3" />
                        )}
                        {statusLabel}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.utr && (
                          <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] text-ink-plum border border-border-warm">
                            {item.utr}
                          </span>
                        )}
                        {item.proof_url && (
                          <button
                            type="button"
                            onClick={() => setPreviewProof(item.proof_url!)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border-warm bg-white px-2.5 py-1 text-[11px] font-semibold text-ink-plum hover:bg-canvas-peach"
                          >
                            <ImageIcon className="size-3 text-accent-terracotta" />
                            <span>{copy.viewProofBtn}</span>
                          </button>
                        )}
                        {item.pending_confirmation && (
                          <button
                            type="button"
                            disabled={busyOrderId === item.order_id}
                            onClick={() => void handleConfirmUtr(item.order_id)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#244D32] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
                          >
                            <CheckCircle2 className="size-3" />
                            <span>
                              {copy.confirmUtrBtn} ({formatInrExact(item.pending_confirmation)})
                            </span>
                          </button>
                        )}
                        {item.razorpay_link_url && (
                          <a
                            href={item.razorpay_link_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-full border border-border-warm bg-white px-2.5 py-1 text-[11px] font-semibold text-ink-plum hover:bg-canvas-peach"
                          >
                            <ExternalLink className="size-3 text-accent-terracotta" />
                            <span>Link</span>
                          </a>
                        )}
                        {razorpayConfigured && item.payment_status !== "fully_paid" && (
                          <>
                            <button
                              type="button"
                              disabled={busyOrderId === item.order_id}
                              onClick={() => void handleCreateLink(item, true)}
                              className="cursor-pointer rounded-full border border-border-warm bg-white px-2.5 py-1 text-[11px] font-semibold text-ink-plum hover:bg-canvas-peach"
                            >
                              {copy.partialLinkBtn}
                            </button>
                            <button
                              type="button"
                              disabled={busyOrderId === item.order_id}
                              onClick={() => void handleCreateLink(item, false)}
                              className="cursor-pointer rounded-full border border-border-warm bg-white px-2.5 py-1 text-[11px] font-semibold text-ink-plum hover:bg-canvas-peach"
                            >
                              {copy.fullLinkBtn}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Proof Preview Modal */}
      {previewProof && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setPreviewProof(null)}
        >
          <div
            className="relative max-w-lg rounded-3xl border border-border-warm bg-surface-ivory p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewProof(null)}
              className="absolute top-3 right-3 inline-flex size-8 cursor-pointer items-center justify-center rounded-full bg-white text-ink-plum shadow"
            >
              <X className="size-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewProof}
              alt="UPI payment screenshot proof"
              className="max-h-[75vh] w-full rounded-2xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
