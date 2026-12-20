"use client";

import React from "react";
import { ShoppingBag } from "lucide-react";
import type { CanonicalRole } from "@/lib/role-access";
import { TOUR_ROLE_PORTRAIT } from "@/lib/tour-data";
import { cn } from "@/lib/utils";

interface TourRoleAvatarProps {
  role: CanonicalRole;
  alt: string;
  className?: string;
  iconClassName?: string;
  ariaHidden?: boolean;
}

export function TourRoleAvatar({
  role,
  alt,
  className,
  iconClassName,
  ariaHidden = false,
}: TourRoleAvatarProps) {
  const portraitSrc = TOUR_ROLE_PORTRAIT[role];

  if (!portraitSrc) {
    return (
      <span
        role={ariaHidden ? undefined : "img"}
        aria-label={ariaHidden ? undefined : alt}
        aria-hidden={ariaHidden || undefined}
        data-testid={`tour-role-avatar-${role}`}
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full border border-border-warm bg-canvas-peach text-accent-terracotta",
          className
        )}
      >
        <ShoppingBag className={cn("size-3.5", iconClassName)} aria-hidden="true" />
      </span>
    );
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={portraitSrc}
      alt={ariaHidden ? "" : alt}
      aria-hidden={ariaHidden || undefined}
      data-testid={`tour-role-avatar-${role}`}
      className={cn("shrink-0 rounded-full object-cover object-top", className)}
    />
  );
}
