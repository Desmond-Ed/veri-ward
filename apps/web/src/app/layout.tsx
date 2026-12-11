import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "VeriWard — Multi-Tenant Compliance Tracker",
  description:
    "Security-first multi-tenant clinic & vendor compliance engine with PostgreSQL FORCE RLS and SHA-256 tamper-evident auditing.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
