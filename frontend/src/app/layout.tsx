import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Suspense } from "react";
import {
  Lora,
  Noto_Sans_Devanagari,
  Noto_Serif_Devanagari,
  Plus_Jakarta_Sans,
} from "next/font/google";
import { AppShell } from "@/components/layout/AppShell";
import { Providers } from "@/components/providers/Providers";
import "./globals.css";

const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const serif = Lora({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-lora",
  display: "swap",
});

const devanagariSans = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-devanagari-sans",
  display: "swap",
});

const devanagariSerif = Noto_Serif_Devanagari({
  subsets: ["devanagari"],
  weight: ["500", "600", "700"],
  variable: "--font-devanagari-serif",
  display: "swap",
});

const LOCALE_INIT_SCRIPT = `(function(){try{var l=window.localStorage.getItem("shramvati_locale")||window.localStorage.getItem("unnati_locale");if(l==="mr"||l==="hi"||l==="en"){document.documentElement.lang=l;}}catch(e){}})();`;

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://unnati-two.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "SHRAMVATI — Every Effort. Shared Growth.",
  description:
    "Organised bulk orders, fair costing, simple work tracking, and transparent group-approved payouts for Women’s Self-Help Groups.",
  applicationName: "SHRAMVATI",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "SHRAMVATI",
  },
  openGraph: {
    title: "SHRAMVATI — Every Effort. Shared Growth.",
    description:
      "Organised bulk orders, fair costing, simple work tracking, and transparent group-approved payouts for Women’s Self-Help Groups.",
    siteName: "SHRAMVATI",
    type: "website",
    images: [
      {
        url: "/images/brand/shramvati-logo-full.png",
        width: 684,
        height: 663,
        alt: "SHRAMVATI — Every Effort. Shared Growth.",
      },
    ],
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#C9736D",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${sans.variable} ${serif.variable} ${devanagariSans.variable} ${devanagariSerif.variable} h-full`}
    >
      <body className="min-h-full bg-canvas-peach text-ink-body">
        <Script id="shramvati-locale-init" strategy="beforeInteractive">
          {LOCALE_INIT_SCRIPT}
        </Script>
        <Suspense fallback={null}>
          <Providers>
            <AppShell>{children}</AppShell>
          </Providers>
        </Suspense>
      </body>
    </html>
  );
}
