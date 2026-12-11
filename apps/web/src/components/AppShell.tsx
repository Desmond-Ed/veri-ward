"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  ChevronDown,
  ClipboardCheck,
  LayoutDashboard,
  Lock,
  LogOut,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import type { Role } from "@veriward/rbac";
import { DEMO_PERSONAS } from "@/lib/auth/personas";

interface AppShellProps {
  tenantName: string;
  userName: string;
  userEmail: string;
  role: Role;
  pageTitle?: string;
  children: ReactNode;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/vendors", label: "Vendor Matrix", icon: Building2 },
  { href: "/controls", label: "Controls & Evidence", icon: ClipboardCheck },
  { href: "/members", label: "RBAC & Isolation", icon: Users },
  { href: "/audit", label: "Audit Ledger", icon: ShieldCheck },
] as const;

const PAGE_LABELS: Record<string, string> = {
  "/dashboard": "Compliance Dashboard",
  "/vendors": "Vendor Compliance Matrix",
  "/controls": "Controls & Evidence",
  "/members": "Access Control & Isolation",
  "/audit": "SHA-256 Audit Ledger",
};

function initials(name: string): string {
  const parts = name.replace(/\(.*?\)/g, "").trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "V";
  const last = parts[parts.length - 1]?.[0] ?? "W";
  return (parts.length > 1 ? first + last : first).toUpperCase();
}

export function AppShell({
  tenantName,
  userName,
  userEmail,
  role,
  pageTitle,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  async function handleLogout(): Promise<void> {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  async function handleQuickSwitch(email: string): Promise<void> {
    setSwitching(true);
    try {
      const res = await fetch("/api/demo/switch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (res.ok) {
        setSwitcherOpen(false);
        router.refresh();
      }
    } finally {
      setSwitching(false);
    }
  }

  const breadcrumb = pageTitle ?? PAGE_LABELS[pathname] ?? "Workspace";

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Dark Navy Security Sidebar */}
      <aside className="flex w-64 shrink-0 flex-col bg-[#0b1220] text-slate-200">
        <div className="flex items-center gap-2.5 border-b border-slate-800/80 px-5 py-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 to-indigo-500 text-slate-950 shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-base font-semibold tracking-tight text-white">
              VeriWard
            </p>
            <p className="truncate text-[11px] text-slate-400">
              Clinic &amp; Vendor Compliance
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-slate-800/90 text-white shadow-xs"
                    : "text-slate-400 hover:bg-slate-800/40 hover:text-slate-100"
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${active ? "text-emerald-400" : "text-slate-400"}`}
                />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-semibold text-emerald-300 ring-1 ring-slate-700">
              {initials(userName)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">
                {userName.replace(/\s*\(.*?\)\s*/g, "")}
              </p>
              <p className="truncate text-[11px] text-slate-400">{role}</p>
            </div>
            <button
              type="button"
              title="Sign out"
              onClick={handleLogout}
              className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-rose-300"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column with Persistent Tenant & RLS Context Bar */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-8 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>Workspace</span>
              <span>/</span>
              <span className="font-semibold text-slate-900">{breadcrumb}</span>
            </div>

            <span className="hidden h-4 w-px bg-slate-200 sm:inline-block" />

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800">
                <Building2 className="h-3.5 w-3.5 text-emerald-600" />
                {tenantName}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                <Lock className="h-3 w-3" />
                RLS Isolated
              </span>
            </div>

            {/* Persistent Instant Demo Persona Switcher */}
            <div className="relative">
              <button
                type="button"
                disabled={switching}
                onClick={() => setSwitcherOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50"
              >
                <span>
                  Demo Persona: <strong className="text-slate-900">{role}</strong>
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {switcherOpen && (
                <div className="absolute left-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Switch Tenant &amp; Role (Live RLS)
                  </p>
                  <div className="mt-1 space-y-1">
                    {DEMO_PERSONAS.map((p) => {
                      const isCurrent = p.email === userEmail;
                      return (
                        <button
                          key={p.email}
                          type="button"
                          disabled={switching}
                          onClick={() => handleQuickSwitch(p.email)}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                            isCurrent
                              ? "bg-emerald-50 text-emerald-900"
                              : "hover:bg-slate-50 text-slate-700"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{p.name}</p>
                            <p className="truncate text-[11px] text-slate-500">
                              {p.tenantName}
                            </p>
                          </div>
                          <span className="ml-2 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                            {p.role}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/vendors"
              className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 transition hover:border-slate-300 hover:bg-white md:inline-flex"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Search vendors, BAAs, controls...</span>
              <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                ⌘K
              </kbd>
            </Link>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200">
              {initials(userName)}
            </div>
          </div>
        </header>

        <main className="flex-1 px-8 py-7">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
