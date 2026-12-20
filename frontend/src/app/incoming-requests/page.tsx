"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Inbox,
  MessageSquare,
  Sparkles,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { LeaderOrdersSubTabs } from "@/components/orders/LeaderOrdersSubTabs";
import { getBuyerCopy } from "@/lib/buyer-i18n";
import { useI18n } from "@/lib/i18n";
import { formatInrExact, marketplaceApi } from "@/lib/marketplace-api";
import { useRole } from "@/lib/role-context";
import { cn } from "@/lib/utils";
import type { IncomingOrderRequest } from "@/types/api";

type ActionModalState = {
  request: IncomingOrderRequest;
  mode: "accept_quote" | "counter_quote" | "decline";
};

export default function IncomingRequestsPage() {
  const router = useRouter();
  const { locale } = useI18n();
  const { role } = useRole();
  const allCopy = useMemo(() => getBuyerCopy(locale), [locale]);
  const copy = allCopy.incoming;

  const [rows, setRows] = useState<IncomingOrderRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modal, setModal] = useState<ActionModalState | null>(null);
  const [quoteTotal, setQuoteTotal] = useState("");
  const [advancePct, setAdvancePct] = useState("30");
  const [proposedDeadline, setProposedDeadline] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await marketplaceApi.listIncomingOrders({ role });
      setRows(list);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load incoming requests.");
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    let active = true;
    marketplaceApi
      .listIncomingOrders({ role })
      .then((list) => {
        if (!active) return;
        setRows(list);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load incoming requests.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [role]);

  const openModal = (
    request: IncomingOrderRequest,
    mode: "accept_quote" | "counter_quote" | "decline"
  ) => {
    setModal({ request, mode });
    setQuoteTotal(
      request.quote_total ||
        request.budget ||
        request.precheck_result?.minimum_fair_total ||
        ""
    );
    setAdvancePct(String(request.advance_pct ?? 30));
    setProposedDeadline(request.proposed_deadline || request.target_deadline);
    setReason("");
    setError(null);
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const advNum = Number(advancePct);
      const res = await marketplaceApi.actOnIncomingOrder(
        modal.request.id,
        {
          action: modal.mode,
          quote_total: modal.mode === "decline" ? undefined : quoteTotal || undefined,
          advance_pct:
            modal.mode === "decline" || !Number.isFinite(advNum)
              ? undefined
              : Math.min(100, Math.max(0, Math.round(advNum))),
          proposed_deadline:
            modal.mode === "decline" ? undefined : proposedDeadline || undefined,
          reason: reason.trim() || undefined,
        },
        { role }
      );
      const acceptedId = res.internal_order_id || modal.request.internal_order_id;
      const wasAccept = modal.mode === "accept_quote";
      setModal(null);
      await load();
      if (wasAccept) {
        router.push(
          `/costing?incoming=${encodeURIComponent(modal.request.id)}${
            acceptedId ? `&orderId=${encodeURIComponent(acceptedId)}` : ""
          }`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process action.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div data-testid="incoming-requests-section" className="space-y-6">
      <LeaderOrdersSubTabs />

      <div className="space-y-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-canvas-peach px-3 py-1 text-xs font-semibold text-accent-terracotta">
          <Inbox className="size-3.5" aria-hidden="true" />
          {copy.eyebrow}
        </span>
        <h1 className="font-serif text-2xl font-bold text-ink-plum sm:text-3xl">
          {copy.title}
        </h1>
        <p className="text-sm text-ink-body">{copy.subtitle}</p>
      </div>

      {error && (
        <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </p>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-3xl border border-border-warm bg-surface-ivory" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border-warm bg-surface-ivory p-10 text-center">
          <Inbox className="mx-auto size-10 text-accent-terracotta/60" aria-hidden="true" />
          <h2 className="mt-3 font-serif text-lg font-bold text-ink-plum">{copy.emptyTitle}</h2>
          <p className="mt-1 text-sm text-ink-body">{copy.emptyBody}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {rows.map((req) => {
            const pre = req.precheck_result || {};
            const statusLabel =
              allCopy.requestStatuses[req.status as keyof typeof allCopy.requestStatuses] ??
              req.status;
            const isPending = req.status === "incoming";

            return (
              <article
                key={req.id}
                className="space-y-4 rounded-3xl border border-border-warm bg-surface-ivory p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-serif text-xl font-bold text-ink-plum">
                        {req.item} · {req.quantity} units
                      </h2>
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                          isPending
                            ? "bg-canvas-peach text-accent-terracotta"
                            : req.status === "declined" || req.status === "buyer_declined"
                            ? "bg-destructive/10 text-destructive"
                            : "bg-[#E6EFE4] text-[#244D32]"
                        )}
                      >
                        {statusLabel}
                      </span>
                      <span className="rounded-full border border-border-warm bg-white px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink-body">
                        {req.order_source}
                      </span>
                    </div>
                    <p className="text-xs text-ink-body">
                      {req.buyer_name} · {req.buyer_contact} · Due {req.target_deadline}
                      {req.budget ? ` · Budget ${formatInrExact(req.budget)}` : ""}
                    </p>
                  </div>

                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
                      req.precheck_status === "ready" || req.precheck_status === "complete"
                        ? "bg-[#E6EFE4] text-[#244D32]"
                        : "bg-[#FFF3E0] text-[#8A4B08]"
                    )}
                  >
                    <Sparkles className="size-3.5" aria-hidden="true" />
                    Pre-Check: {req.precheck_status}
                  </span>
                </div>

                {req.is_self_shg_order && (
                  <div className="flex items-start gap-2 rounded-2xl border border-[#E5B88B] bg-[#FFF8F0] p-3 text-xs font-medium text-[#7A3E0A]">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span>{req.conflict_of_interest_note || copy.conflictWarning}</span>
                  </div>
                )}

                {/* AI Pre-Check Summary Grid */}
                <section className="space-y-3 rounded-2xl border border-border-warm/80 bg-white p-4">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-plum uppercase tracking-wide">
                    <Sparkles className="size-3.5 text-accent-terracotta" aria-hidden="true" />
                    <span>{copy.precheckTitle}</span>
                  </p>
                  <div className="grid gap-3 text-xs sm:grid-cols-2">
                    <div className="rounded-xl bg-canvas-peach/40 p-3">
                      <p className="inline-flex items-center gap-1 font-bold text-ink-plum">
                        <Users className="size-3.5 text-accent-terracotta" aria-hidden="true" />
                        <span>{copy.capacityLabel}</span>
                      </p>
                      <p className="mt-1 text-ink-body">
                        {pre.allocation_agent || "Pending capacity check"}
                      </p>
                    </div>
                    <div className="rounded-xl bg-canvas-peach/40 p-3">
                      <p className="inline-flex items-center gap-1 font-bold text-ink-plum">
                        <Calculator className="size-3.5 text-accent-terracotta" aria-hidden="true" />
                        <span>{copy.wageFloorLabel}</span>
                      </p>
                      <p className="mt-1 text-ink-body">
                        {pre.pricing_agent || "Pending wage-floor estimate"}
                      </p>
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground">{copy.advisoryNote}</p>
                </section>

                {/* 3 Leader Actions */}
                {isPending && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openModal(req, "accept_quote")}
                      className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full bg-accent-terracotta px-4 text-xs font-semibold text-white hover:bg-ink-plum"
                    >
                      <CheckCircle2 className="size-3.5" aria-hidden="true" />
                      <span>{copy.acceptQuoteBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openModal(req, "counter_quote")}
                      className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-border-warm bg-white px-4 text-xs font-semibold text-ink-plum hover:bg-canvas-peach"
                    >
                      <MessageSquare className="size-3.5 text-accent-terracotta" aria-hidden="true" />
                      <span>{copy.counterQuoteBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openModal(req, "decline")}
                      className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-border-warm bg-white px-4 text-xs font-semibold text-destructive hover:bg-destructive/10"
                    >
                      <XCircle className="size-3.5" aria-hidden="true" />
                      <span>{copy.declineBtn}</span>
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Action Modal (no window.prompt!) */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <form
            onSubmit={handleConfirm}
            className="w-full max-w-md space-y-4 rounded-3xl border border-border-warm bg-surface-ivory p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-serif text-xl font-bold text-ink-plum">
                {modal.mode === "accept_quote"
                  ? copy.acceptQuoteBtn
                  : modal.mode === "counter_quote"
                  ? copy.counterQuoteBtn
                  : copy.declineBtn}
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full border border-border-warm bg-white"
              >
                <X className="size-4" />
              </button>
            </div>

            <p className="text-xs text-ink-body">
              {modal.request.item} · {modal.request.quantity} units · {modal.request.buyer_name}
            </p>

            {modal.mode !== "decline" && (
              <div className="space-y-3">
                <label className="block space-y-1 text-xs font-semibold text-ink-plum">
                  <span>{copy.quoteTotalLabel} {modal.mode === "counter_quote" ? "*" : ""}</span>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required={modal.mode === "counter_quote"}
                    value={quoteTotal}
                    onChange={(e) => setQuoteTotal(e.target.value)}
                    className="h-10 w-full rounded-xl border border-border-warm bg-white px-3 text-sm tabular-nums"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1 text-xs font-semibold text-ink-plum">
                    <span>{copy.advancePctLabel}</span>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={advancePct}
                      onChange={(e) => setAdvancePct(e.target.value)}
                      className="h-10 w-full rounded-xl border border-border-warm bg-white px-3 text-sm tabular-nums"
                    />
                  </label>
                  <label className="block space-y-1 text-xs font-semibold text-ink-plum">
                    <span>{copy.proposedDeadlineLabel}</span>
                    <input
                      type="date"
                      value={proposedDeadline}
                      onChange={(e) => setProposedDeadline(e.target.value)}
                      className="h-10 w-full rounded-xl border border-border-warm bg-white px-3 text-sm"
                    />
                  </label>
                </div>
              </div>
            )}

            <label className="block space-y-1 text-xs font-semibold text-ink-plum">
              <span>{copy.reasonLabel} {modal.mode === "decline" ? "*" : ""}</span>
              <textarea
                rows={2}
                required={modal.mode === "decline"}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-xl border border-border-warm bg-white p-3 text-sm"
              />
            </label>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-full bg-accent-terracotta px-5 text-xs font-semibold text-white hover:bg-ink-plum disabled:opacity-60"
              >
                {copy.confirmActionBtn}
              </button>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-full border border-border-warm bg-white px-4 text-xs font-semibold text-ink-plum"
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
