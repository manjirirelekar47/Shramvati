"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Inbox, ShoppingBag, Wallet } from "lucide-react";
import { getBuyerCopy } from "@/lib/buyer-i18n";
import { useI18n } from "@/lib/i18n";
import {
  INCOMING_REQUESTS_CHANGED_EVENT,
  marketplaceApi,
} from "@/lib/marketplace-api";
import { useRole } from "@/lib/role-context";
import { cn } from "@/lib/utils";

export function LeaderOrdersSubTabs() {
  const pathname = usePathname();
  const { locale } = useI18n();
  const { role } = useRole();
  const copy = getBuyerCopy(locale).nav;
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    if (role !== "leader") return;
    let active = true;
    const load = () => {
      marketplaceApi
        .listIncomingOrders({ role: "leader" })
        .then((rows) => {
          if (!active) return;
          setPendingCount(rows.filter((r) => r.status === "incoming").length);
        })
        .catch(() => {});
    };
    load();
    window.addEventListener(INCOMING_REQUESTS_CHANGED_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(INCOMING_REQUESTS_CHANGED_EVENT, load);
    };
  }, [role, pathname]);

  if (role !== "leader") return null;

  const tabs = [
    {
      href: "/orders",
      label: copy.activeOrdersTab,
      icon: ShoppingBag,
      active: pathname === "/orders" || pathname.startsWith("/orders/"),
      badge: 0,
    },
    {
      href: "/incoming-requests",
      label: copy.incomingRequestsTab,
      icon: Inbox,
      active: pathname.startsWith("/incoming-requests"),
      badge: pendingCount,
    },
    {
      href: "/buyer/receivables",
      label: copy.receivablesTab,
      icon: Wallet,
      active: pathname.startsWith("/buyer/receivables"),
      badge: 0,
    },
  ];

  return (
    <div
      role="tablist"
      aria-label="Order workspace views"
      data-testid="leader-orders-subtabs"
      className="mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-border-warm bg-surface-ivory p-1.5"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            role="tab"
            aria-selected={tab.active}
            className={cn(
              "inline-flex min-h-10 items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors sm:text-sm",
              tab.active
                ? "bg-accent-terracotta text-white shadow-xs"
                : "text-ink-plum hover:bg-canvas-peach/70"
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            <span>{tab.label}</span>
            {tab.badge > 0 && (
              <span
                className={cn(
                  "inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] leading-none font-bold tabular-nums",
                  tab.active
                    ? "bg-white text-accent-terracotta"
                    : "bg-accent-terracotta text-white"
                )}
              >
                {tab.badge}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}
