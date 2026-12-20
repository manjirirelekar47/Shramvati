"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, Package } from "lucide-react";
import {
  INCOMING_REQUESTS_CHANGED_EVENT,
  marketplaceApi,
} from "@/lib/marketplace-api";
import { useRole } from "@/lib/role-context";
import type { LeaderNotificationItem } from "@/types/api";

export function LeaderOrderAlertsBanner() {
  const { role, isAuthenticated, isHydrated } = useRole();
  const [unread, setUnread] = useState<LeaderNotificationItem[]>([]);

  const isLeader = isHydrated && isAuthenticated && role === "leader";

  useEffect(() => {
    if (!isLeader) return;
    let active = true;
    const load = () => {
      marketplaceApi
        .listLeaderNotifications({ role: "leader" })
        .then((res) => {
          if (!active) return;
          setUnread(res.notifications.filter((n) => !n.is_read));
        })
        .catch(() => {
          // Ignore offline errors
        });
    };
    load();
    window.addEventListener(INCOMING_REQUESTS_CHANGED_EVENT, load);
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key.includes("leader_notifications") || e.key.includes("mock_incoming")) {
        load();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      active = false;
      window.removeEventListener(INCOMING_REQUESTS_CHANGED_EVENT, load);
      window.removeEventListener("storage", onStorage);
    };
  }, [isLeader]);

  // Strict role scoping: never render for Member, Quality Checker, or Buyer
  if (!isLeader || unread.length === 0) return null;

  const latest = unread[0];

  return (
    <div
      role="status"
      data-testid="leader-order-alert-banner"
      className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 lg:px-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent-terracotta/40 bg-gradient-to-r from-[#FFF4EC] to-surface-ivory p-4 shadow-xs">
        <div className="flex min-w-0 items-start gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-accent-terracotta text-white">
            <Bell className="size-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-0.5">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-accent-terracotta uppercase tracking-wide">
              <Package className="size-3.5" aria-hidden="true" />
              <span>
                {unread.length === 1
                  ? "New Buyer Order Request"
                  : `${unread.length} New Buyer Order Requests`}
              </span>
            </p>
            <p className="text-sm font-bold text-ink-plum">
              {latest.buyer_name} requested {latest.quantity} units of {latest.item}
            </p>
          </div>
        </div>

        <Link
          href="/incoming-requests"
          data-testid="leader-alert-review-btn"
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-accent-terracotta px-5 text-xs font-semibold text-white transition-colors hover:bg-ink-plum"
        >
          <span>Review Request</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
