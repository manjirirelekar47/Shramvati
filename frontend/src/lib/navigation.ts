import type { LucideIcon } from "lucide-react";
import {
  Activity,
  Briefcase,
  Calculator,
  Camera,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Inbox,
  LayoutGrid,
  Megaphone,
  Package,
  ShieldCheck,
  ShoppingBag,
  Store,
  Users,
  Wallet,
} from "lucide-react";
import type { TranslationDictionary } from "@/lib/i18n";

export type NavGroupKey = keyof TranslationDictionary["navGroups"];
export type NavLabelKey = keyof TranslationDictionary["nav"];

export interface NavRouteItem {
  href: string;
  labelKey: NavLabelKey;
  group: NavGroupKey;
  owner: "Manjiri" | "Samruddhi" | "Sharvari";
  icon: LucideIcon;
  primaryDesktop?: boolean;
  primaryMobile?: boolean;
  summary: string;
}

export const NAV_ROUTES: NavRouteItem[] = [
  {
    href: "/",
    labelKey: "dashboard",
    group: "core",
    owner: "Manjiri",
    icon: LayoutGrid,
    primaryDesktop: true,
    primaryMobile: true,
    summary: "Universal SHG overview, enterprise examples, and live readiness",
  },
  {
    href: "/orders",
    labelKey: "orders",
    group: "core",
    owner: "Manjiri",
    icon: ShoppingBag,
    primaryDesktop: true,
    primaryMobile: true,
    summary: "Bulk buyer orders with product-specific units and checklists",
  },
  {
    href: "/proposals",
    labelKey: "proposals",
    group: "core",
    owner: "Manjiri",
    icon: Inbox,
    primaryDesktop: true,
    primaryMobile: true,
    summary: "Suggested quotes, plans, and requests waiting for group approval",
  },
  {
    href: "/payouts",
    labelKey: "payouts",
    group: "core",
    owner: "Manjiri",
    icon: Wallet,
    primaryDesktop: true,
    primaryMobile: true,
    summary: "4-stage payout stepper, plain-language explanations, and group release",
  },
  {
    href: "/agents",
    labelKey: "agents",
    group: "core",
    owner: "Manjiri",
    icon: Activity,
    primaryDesktop: true,
    summary: "Live activity timeline showing automated steps and human approvals",
  },
  {
    href: "/announcements",
    labelKey: "announcements",
    group: "core",
    owner: "Sharvari",
    icon: Megaphone,
    summary: "Shared SHG announcements for new orders, payments, billing, and meetings",
  },
  {
    href: "/costing",
    labelKey: "costing",
    group: "planning",
    owner: "Samruddhi",
    icon: Calculator,
    summary: "Raw materials, fair daily wages, and suggested price calculator",
  },
  {
    href: "/allocation",
    labelKey: "allocation",
    group: "planning",
    owner: "Samruddhi",
    icon: Users,
    summary: "Skill- and capacity-aware work sharing across group members",
  },
  {
    href: "/work-log",
    labelKey: "workLog",
    group: "execution",
    owner: "Sharvari",
    icon: ClipboardList,
    summary: "Simple daily production check-ins in your product's own units",
  },
  {
    href: "/work-offers",
    labelKey: "workOffers",
    group: "execution",
    owner: "Sharvari",
    icon: Briefcase,
    summary: "View active group orders, accept work, and commit units before deadline",
  },
  {
    href: "/quality",
    labelKey: "quality",
    group: "execution",
    owner: "Sharvari",
    icon: ShieldCheck,
    summary: "Order-specific quality checklists and batch inspection",
  },
  {
    href: "/approvals",
    labelKey: "approvals",
    group: "execution",
    owner: "Sharvari",
    icon: CheckCircle2,
    summary: "Group quorum sign-offs where silence never counts as consent",
  },
  {
    href: "/evidence",
    labelKey: "evidence",
    group: "execution",
    owner: "Sharvari",
    icon: Camera,
    summary: "Photo records, batch packaging proof, and dispatch receipts",
  },
  {
    href: "/incoming-requests",
    labelKey: "incoming",
    group: "core",
    owner: "Manjiri",
    icon: Inbox,
    primaryDesktop: true,
    summary: "Leader inbox for public and direct buyer requests with AI pre-check results",
  },
  {
    href: "/buyer/receivables",
    labelKey: "receivables",
    group: "core",
    owner: "Manjiri",
    icon: Wallet,
    summary: "Exact-paise buyer payment ledger and pending UPI proof confirmations",
  },
  {
    href: "/storefront/manage",
    labelKey: "storefront",
    group: "core",
    owner: "Manjiri",
    icon: Store,
    primaryDesktop: true,
    summary: "Manage catalog items, prices, MOQs and shareable QR storefront",
  },
  {
    href: "/buyer",
    labelKey: "browseShgs",
    group: "core",
    owner: "Manjiri",
    icon: Store,
    primaryDesktop: true,
    primaryMobile: true,
    summary: "Browse verified SHG storefronts, MOQs, and price ranges",
  },
  {
    href: "/buyer/place-order",
    labelKey: "placeOrder",
    group: "core",
    owner: "Manjiri",
    icon: ShoppingBag,
    primaryDesktop: true,
    primaryMobile: true,
    summary: "Send a direct bulk order request to any SHG",
  },
  {
    href: "/buyer/orders",
    labelKey: "myOrders",
    group: "core",
    owner: "Manjiri",
    icon: Package,
    primaryDesktop: true,
    primaryMobile: true,
    summary: "Track quotes, live QC proof gallery, and active bulk orders",
  },
  {
    href: "/buyer/payments",
    labelKey: "payments",
    group: "core",
    owner: "Manjiri",
    icon: CreditCard,
    primaryDesktop: true,
    primaryMobile: true,
    summary: "Pay advance or balance via UPI QR + UTR or payment link and view receipts",
  },
];

export const NAV_GROUP_ORDER: NavGroupKey[] = ["core", "planning", "execution"];
