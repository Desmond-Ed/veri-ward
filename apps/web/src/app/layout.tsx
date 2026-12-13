import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL ?? "https://veri-ward.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: "VeriWard — Clinic & Vendor Compliance Platform",
    template: "%s | VeriWard",
  },
  description:
    "Security-first multi-tenant clinic & vendor compliance engine with PostgreSQL FORCE RLS, anti-escalation RBAC, OWASP nonce CSP, and SHA-256 tamper-evident auditing.",
  applicationName: "VeriWard",
  openGraph: {
    type: "website",
    siteName: "VeriWard",
    title: "VeriWard — Clinic & Vendor Compliance Platform",
    description:
      "Multi-tenant healthcare clinic & vendor compliance tracker featuring PostgreSQL FORCE RLS isolation, anti-escalation RBAC, and a SHA-256 hash-chained audit ledger.",
    url: APP_URL,
  },
  twitter: {
    card: "summary",
    title: "VeriWard — Clinic & Vendor Compliance Platform",
    description:
      "Multi-tenant clinic & vendor compliance engine with PostgreSQL FORCE RLS, anti-escalation RBAC, and SHA-256 tamper-evident auditing.",
  },
};

export const viewport: Viewport = {
  themeColor: "#0b1220",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
