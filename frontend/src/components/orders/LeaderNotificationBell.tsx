"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, ArrowRight, Package } from "lucide-react";
import {
  INCOMING_REQUESTS_CHANGED_EVENT,
  marketplaceApi,
} from "@/lib/marketplace-api";
import { useRole } from "@/lib/role-context";
import { cn } from "@/lib/utils";
import type { LeaderNotificationItem } from "@/types/api";

export function LeaderNotificationBell() {
  const { role, isAuthenticated, isHydrated } = useRole();
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<LeaderNotificationItem[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  const isLeader = isHydrated && isAuthenticated && role === "leader";

  useEffect(() => {
    if (!isLeader) return;
    let active = true;
    const load = () => {
      marketplaceApi
        .listLeaderNotifications({ role: "leader" })
        .then((res) => {
          if (!active) return;
          setUnreadCount(res.unread_count);
          setItems(res.notifications);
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

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const recentItems = useMemo(() => items.slice(0, 8), [items]);

  // Strict role scoping: never render for Member, Quality Checker, or Buyer
  if (!isLeader) return null;

  const handleMarkAllRead = async () => {
    await marketplaceApi.markAllLeaderNotificationsRead({ role: "leader" }).catch(() => {});
    setUnreadCount(0);
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  const handleMarkOneRead = async (id: string) => {
    await marketplaceApi.markLeaderNotificationRead(id, { role: "leader" }).catch(() => {});
    setItems((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    setUnreadCount((c) => Math.max(0, c - 1));
    setOpen(false);
  };

  return (
    <div className="relative shrink-0" ref={containerRef}>
      <button
        type="button"
        data-testid="leader-notification-bell"
        aria-label={`Buyer order notifications (${unreadCount} unread)`}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "relative inline-flex size-9 cursor-pointer items-center justify-center rounded-full border border-border-warm bg-surface-ivory text-ink-plum transition-colors hover:bg-canvas-peach focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-plum",
          open && "bg-canvas-peach"
        )}
      >
        <Bell className="size-4 text-accent-terracotta" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            data-testid="leader-notification-badge"
            className="absolute -top-1 -right-1 inline-flex min-w-4.5 items-center justify-center rounded-full bg-accent-terracotta px-1 py-0.5 text-[10px] leading-none font-bold text-white tabular-nums"
          >
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Incoming buyer order notifications"
          data-testid="leader-notification-dropdown"
          className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-border-warm bg-surface-ivory p-3 shadow-lg"
        >
          <div className="mb-2 flex items-center justify-between gap-2 border-b border-border-warm/70 pb-2">
            <p className="text-xs font-bold text-ink-plum">Buyer Order Alerts</p>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-accent-terracotta hover:underline"
              >
                <CheckCheck className="size-3.5" aria-hidden="true" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {recentItems.length === 0 ? (
            <p className="py-5 text-center text-xs text-muted-foreground">
              No buyer order notifications yet.
            </p>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
              {recentItems.map((n) => (
                <div
                  key={n.id}
                  className={cn(
                    "rounded-xl border p-2.5 text-xs transition-colors",
                    n.is_read
                      ? "border-border-warm/60 bg-white text-ink-body"
                      : "border-accent-terracotta/40 bg-canvas-peach/55 text-ink-plum"
                  )}
                >
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-lg bg-accent-terracotta/15 text-accent-terracotta">
                      <Package className="size-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="font-bold text-ink-plum">{n.item || n.title}</p>
                      <p className="text-[11px] text-ink-body">
                        {n.buyer_name} · {n.quantity} units
                      </p>
                      <Link
                        href="/incoming-requests"
                        onClick={() => {
                          if (!n.is_read) {
                            void handleMarkOneRead(n.id);
                          } else {
                            setOpen(false);
                          }
                        }}
                        className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-accent-terracotta hover:underline"
                      >
                        <span>Review Request</span>
                        <ArrowRight className="size-3" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
