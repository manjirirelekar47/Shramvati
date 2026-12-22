"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  Printer,
  Receipt,
  ShieldCheck,
} from "lucide-react";
import { ReferencePhotoField } from "@/components/marketplace/ReferencePhotoField";
import { getBuyerCopy } from "@/lib/buyer-i18n";
import { useI18n } from "@/lib/i18n";
import { formatInrExact, marketplaceApi } from "@/lib/marketplace-api";
import { useRole } from "@/lib/role-context";
import { cn } from "@/lib/utils";
import type { BuyerOrderItem } from "@/types/api";

export default function BuyerPaymentsPage() {
  const { locale } = useI18n();
  const { role } = useRole();
  const allCopy = useMemo(() => getBuyerCopy(locale), [locale]);
  const copy = allCopy.payments;

  const [orders, setOrders] = useState<BuyerOrderItem[]>([]);
  const [razorpayConfigured, setRazorpayConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [utr, setUtr] = useState("");
  const [screenshotUrl, setScreenshotUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const [list, rzp] = await Promise.all([
        marketplaceApi.listBuyerMyOrders({ role }),
        marketplaceApi.getRazorpayStatus(),
      ]);
      setOrders(list.filter((o) => o.internal_order_id && o.ledger));
      setRazorpayConfigured(rzp.configured);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load payment ledger.");
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    let active = true;
    Promise.all([
      marketplaceApi.listBuyerMyOrders({ role }),
      marketplaceApi.getRazorpayStatus(),
    ])
      .then(([list, rzp]) => {
        if (!active) return;
        setOrders(list.filter((o) => o.internal_order_id && o.ledger));
        setRazorpayConfigured(rzp.configured);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load payment ledger.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [role]);

  const handleSubmitProof = async (e: React.FormEvent, orderId: string) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const cleanUtr = utr.trim();
    if (!/^\d{12}$/.test(cleanUtr)) {
      setError("Please enter a valid 12-digit UTR number.");
      return;
    }
    setSubmitting(true);
    try {
      await marketplaceApi.submitBuyerPaymentProof(
        orderId,
        {
          amount,
          utr: cleanUtr,
          screenshot_url: screenshotUrl.trim() || undefined,
        },
        { role }
      );
      setSuccess("Payment proof submitted! The SHG leader will verify and update your balance.");
      setUtr("");
      setScreenshotUrl("");
      setActiveOrderId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit payment proof.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div data-testid="buyer-payments-ledger" className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-canvas-peach px-3 py-1 text-xs font-semibold text-accent-terracotta">
            <CreditCard className="size-3.5" aria-hidden="true" />
            {copy.eyebrow}
          </span>
          <h1 className="font-serif text-2xl font-bold text-ink-plum sm:text-3xl">
            {copy.title}
          </h1>
          <p className="text-sm text-ink-body">{copy.subtitle}</p>
        </div>
        <Link
          href="/buyer/orders"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border-warm bg-surface-ivory px-4 text-xs font-semibold text-ink-plum hover:bg-canvas-peach"
        >
          <ArrowLeft className="size-3.5 text-accent-terracotta" aria-hidden="true" />
          <span>{allCopy.nav.backToMyOrders}</span>
        </Link>
      </div>

      {error && (
        <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="inline-flex items-center gap-2 rounded-2xl border border-[#BDD3B9] bg-[#E6EFE4] p-4 text-sm font-semibold text-[#244D32]">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          <span>{success}</span>
        </p>
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="h-48 animate-pulse rounded-3xl border border-border-warm bg-surface-ivory" />
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border-warm bg-surface-ivory p-10 text-center">
          <CreditCard className="mx-auto size-10 text-accent-terracotta/60" aria-hidden="true" />
          <h2 className="mt-3 font-serif text-lg font-bold text-ink-plum">{copy.emptyTitle}</h2>
          <p className="mt-1 text-sm text-ink-body">{copy.emptyBody}</p>
          <Link
            href="/buyer/orders"
            className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-full bg-accent-terracotta px-5 text-sm font-semibold text-white"
          >
            {allCopy.nav.myOrders}
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((ord) => {
            const oid = ord.internal_order_id!;
            const ledger = ord.ledger!;
            const statusLabel =
              allCopy.paymentStatuses[ledger.payment_status as keyof typeof allCopy.paymentStatuses] ??
              ledger.payment_status;
            const upiId = ord.shg_upi_id || "shramvati.shg@upi";
            const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
              ord.shg_name || "SHRAMVATI SHG"
            )}&am=${encodeURIComponent(ledger.balance_pending)}&cu=INR`;
            const isFormOpen = activeOrderId === oid;

            return (
              <article
                key={oid}
                className="space-y-5 rounded-3xl border border-border-warm bg-surface-ivory p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border-warm/60 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-serif text-xl font-bold text-ink-plum">
                        {ord.item}
                      </h2>
                      <span
                        className={cn(
                          "rounded-full px-3 py-0.5 text-xs font-semibold",
                          ledger.payment_status === "fully_paid"
                            ? "bg-[#E6EFE4] text-[#244D32]"
                            : ledger.payment_status === "balance_due"
                            ? "bg-[#FFF3E0] text-[#8A4B08]"
                            : "bg-canvas-peach text-accent-terracotta"
                        )}
                      >
                        {statusLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink-body">
                      {ord.shg_name || ord.shg_slug} · {ord.quantity} units
                      {ord.order_code ? ` · ${ord.order_code}` : ""}
                    </p>
                  </div>

                  <div className="grid w-full grid-cols-3 gap-2 text-left text-xs sm:w-auto sm:gap-4 sm:text-right">
                    <div>
                      <p className="text-muted-foreground">{copy.totalOrder}</p>
                      <p className="font-bold text-ink-plum tabular-nums">
                        {formatInrExact(ledger.total_amount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">{copy.paidSoFar}</p>
                      <p className="font-bold text-[#244D32] tabular-nums">
                        {formatInrExact(ledger.advance_paid)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">{copy.balanceDue}</p>
                      <p className="font-bold text-accent-terracotta tabular-nums">
                        {formatInrExact(ledger.balance_pending)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Pending confirmation banner */}
                {ledger.pending_confirmation && (
                  <div className="inline-flex flex-wrap items-center gap-2 rounded-2xl border border-[#E5B88B] bg-[#FFF8F0] px-4 py-2.5 text-xs font-semibold text-[#7A3E0A]">
                    <Clock className="size-4 shrink-0" aria-hidden="true" />
                    <span>
                      {copy.awaitingVerification}: {formatInrExact(ledger.pending_confirmation)} (UTR: {ledger.utr})
                    </span>
                  </div>
                )}

                {/* Payment Methods when Balance Remains */}
                {ledger.payment_status !== "fully_paid" && (
                  <div className="grid gap-4 lg:grid-cols-[auto_1fr]">
                    <div className="flex flex-col items-center justify-center rounded-2xl border border-border-warm bg-white p-4 text-center">
                      <QRCodeSVG value={upiUri} size={120} />
                      <p className="mt-2 font-mono text-xs font-semibold text-ink-plum">
                        {upiId}
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-ink-plum">
                          {copy.upiSectionTitle}
                        </h3>
                        {!isFormOpen && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveOrderId(oid);
                              setAmount(ledger.balance_pending);
                            }}
                            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-accent-terracotta px-4 text-xs font-semibold text-white hover:bg-ink-plum"
                          >
                            <ShieldCheck className="size-3.5" aria-hidden="true" />
                            <span>{copy.submitProofBtn}</span>
                          </button>
                        )}
                      </div>

                      {isFormOpen && (
                        <form
                          onSubmit={(e) => void handleSubmitProof(e, oid)}
                          className="grid gap-3 rounded-2xl border border-border-warm bg-white p-4 sm:grid-cols-2"
                        >
                          <label className="space-y-1 text-xs font-semibold text-ink-plum">
                            <span>{copy.amountLabel}</span>
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              required
                              value={amount}
                              onChange={(e) => setAmount(e.target.value)}
                              className="h-10 w-full rounded-xl border border-border-warm bg-canvas-peach/30 px-3 font-mono text-sm tabular-nums"
                            />
                          </label>
                          <label className="space-y-1 text-xs font-semibold text-ink-plum">
                            <span>{copy.utrLabel}</span>
                            <input
                              type="text"
                              required
                              pattern="\d{12}"
                              maxLength={12}
                              value={utr}
                              onChange={(e) => setUtr(e.target.value.replace(/\D/g, ""))}
                              placeholder={copy.utrPlaceholder}
                              className="h-10 w-full rounded-xl border border-border-warm bg-canvas-peach/30 px-3 font-mono text-sm"
                            />
                          </label>
                          <ReferencePhotoField
                            idPrefix={`utr-${oid}`}
                            value={screenshotUrl}
                            onChange={setScreenshotUrl}
                            urlLabel={copy.screenshotLabel}
                            uploadLabel={allCopy.storefront.uploadPhotoLabel}
                            removeLabel={allCopy.storefront.removePhotoBtn}
                            hintLabel={allCopy.storefront.photoUploadHint}
                            compact
                          />
                          <div className="flex flex-wrap gap-2 sm:col-span-2">
                            <button
                              type="submit"
                              disabled={submitting}
                              className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-accent-terracotta px-5 text-xs font-semibold text-white disabled:opacity-60"
                            >
                              {copy.submitProofBtn}
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveOrderId(null)}
                              className="inline-flex min-h-10 cursor-pointer items-center rounded-full border border-border-warm px-4 text-xs font-semibold text-ink-plum"
                            >
                              {allCopy.storefront.cancelBtn}
                            </button>
                          </div>
                        </form>
                      )}

                      {ledger.razorpay_link_url ? (
                        <a
                          href={ledger.razorpay_link_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border-warm bg-white px-4 text-xs font-semibold text-ink-plum hover:bg-canvas-peach"
                        >
                          <ExternalLink className="size-3.5 text-accent-terracotta" aria-hidden="true" />
                          <span>{copy.openPaymentLink}</span>
                        </a>
                      ) : !razorpayConfigured ? (
                        <p className="text-xs text-muted-foreground">
                          {copy.razorpayUnavailable}
                        </p>
                      ) : null}
                    </div>
                  </div>
                )}

                {/* Verified Receipts */}
                <div className="border-t border-border-warm/60 pt-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-plum">
                      <Receipt className="size-3.5 text-accent-terracotta" aria-hidden="true" />
                      <span>{copy.receiptsTitle}</span>
                    </p>
                    {ledger.receipts && ledger.receipts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border-warm bg-white px-3 py-1 text-[11px] font-semibold text-ink-plum hover:bg-canvas-peach print:hidden"
                      >
                        <Printer className="size-3" aria-hidden="true" />
                        <span>{copy.downloadReceipt}</span>
                      </button>
                    )}
                  </div>
                  {!ledger.receipts || ledger.receipts.length === 0 ? (
                    <p className="text-xs text-muted-foreground">{copy.noReceipts}</p>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {ledger.receipts.map((rcpt) => (
                        <div
                          key={rcpt.receipt_id}
                          className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-[#BDD3B9] bg-[#E6EFE4]/70 px-3.5 py-2.5 text-xs text-[#244D32]"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-mono font-bold">{rcpt.receipt_id}</p>
                            <p className="truncate text-[11px] opacity-85">
                              {rcpt.method} · {rcpt.reference}
                            </p>
                          </div>
                          <span className="shrink-0 font-sans text-sm font-bold tabular-nums">
                            {formatInrExact(rcpt.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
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
