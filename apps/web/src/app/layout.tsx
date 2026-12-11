import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "VeriWard — Clinic & Vendor Compliance Platform",
  description:
    "Security-first multi-tenant clinic & vendor compliance engine with PostgreSQL FORCE RLS, anti-escalation RBAC, and SHA-256 tamper-evident auditing.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
