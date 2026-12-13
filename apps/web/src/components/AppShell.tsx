"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  Check,
  ChevronDown,
  ClipboardCheck,
  ExternalLink,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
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

const GITHUB_URL = "https://github.com/Desmond-Ed/veri-ward";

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
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);

  // Close menus on route change
  useEffect(() => {
    setMobileNavOpen(false);
    setSwitcherOpen(false);
  }, [pathname]);

  // Global keyboard shortcuts: Escape closes popovers/drawers, Cmd/Ctrl+K jumps to Vendor search
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent): void {
      if (e.key === "Escape") {
        setSwitcherOpen(false);
        setMobileNavOpen(false);
      }
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        pathname !== "/vendors"
      ) {
        e.preventDefault();
        router.push("/vendors?focus=search");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pathname, router]);

  // Click-outside dismissal for persona switcher
  useEffect(() => {
    if (!switcherOpen) return;
    function onPointerDown(e: MouseEvent): void {
      if (
        switcherRef.current &&
        !switcherRef.current.contains(e.target as Node)
      ) {
        setSwitcherOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [switcherOpen]);

  async function handleLogout(): Promise<void> {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  async function handleQuickSwitch(email: string): Promise<void> {
    if (email === userEmail) {
      setSwitcherOpen(false);
      return;
    }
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
  const displayName = userName.replace(/\s*\(.*?\)\s*/g, "");
  const meridianPersonas = DEMO_PERSONAS.filter(
    (p) => p.tenantSlug === "meridian-dental"
  );
  const harborviewPersonas = DEMO_PERSONAS.filter(
    (p) => p.tenantSlug === "harborview-dx"
  );

  const sidebarContent = (
    <>
      <div className="flex items-center justify-between gap-2.5 border-b border-slate-800/80 px-5 py-4">
        <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 to-indigo-500 text-slate-950 shadow-sm">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-base font-semibold tracking-tight text-white">
              VeriWard
            </p>
            <p className="truncate text-[11px] text-slate-300">
              Clinic &amp; Vendor Compliance
            </p>
          </div>
        </Link>

        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setMobileNavOpen(false)}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 transition hover:bg-slate-800 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <nav
        aria-label="Primary workspace navigation"
        className="flex-1 space-y-1 px-3 py-4"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                active
                  ? "bg-slate-800 text-white shadow-xs ring-1 ring-slate-700/80"
                  : "text-slate-300 hover:bg-slate-800/50 hover:text-white"
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${active ? "text-emerald-400" : "text-slate-400"}`}
                aria-hidden="true"
              />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-800/80 p-4">
        <div className="flex items-center gap-3">
          <div
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-semibold text-emerald-300 ring-1 ring-slate-700"
          >
            {initials(userName)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">
              {displayName}
            </p>
            <p className="truncate text-[11px] text-slate-300">{role}</p>
          </div>
          <button
            type="button"
            aria-label="Sign out"
            title="Sign out"
            onClick={handleLogout}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-300 transition hover:bg-slate-800 hover:text-rose-300"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Desktop Dark Navy Security Sidebar */}
      <aside className="dark-surface hidden w-64 shrink-0 flex-col bg-[#0b1220] text-slate-200 lg:flex">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="dark-surface relative z-10 flex w-72 max-w-[85vw] flex-col bg-[#0b1220] text-slate-200 shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column with Persistent Tenant & RLS Context Bar */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur-xs sm:px-6 lg:px-8">
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={mobileNavOpen}
              onClick={() => setMobileNavOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="hidden items-center gap-2 text-xs text-slate-600 sm:flex">
              <span>Workspace</span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900">{breadcrumb}</span>
            </div>

            <span
              className="hidden h-4 w-px bg-slate-200 sm:inline-block"
              aria-hidden="true"
            />

            <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="inline-flex max-w-[170px] items-center gap-1.5 truncate rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800 sm:max-w-none">
                <Building2
                  className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <span className="truncate">{tenantName}</span>
              </span>
              <span className="hidden items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 sm:inline-flex">
                <Lock className="h-3 w-3" aria-hidden="true" />
                RLS Isolated
              </span>
            </div>

            {/* Persistent Instant Demo Persona Switcher */}
            <div className="relative" ref={switcherRef}>
              <button
                type="button"
                disabled={switching}
                aria-haspopup="menu"
                aria-expanded={switcherOpen}
                onClick={() => setSwitcherOpen((o) => !o)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60 sm:px-3"
              >
                <span>
                  {switching ? (
                    "Switching…"
                  ) : (
                    <>
                      <span className="hidden sm:inline">Persona: </span>
                      <strong className="text-slate-900">{role}</strong>
                    </>
                  )}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-slate-500 transition-transform ${
                    switcherOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>

              {switcherOpen && (
                <div
                  role="menu"
                  aria-label="Switch demo tenant and role"
                  className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-2 shadow-xl sm:left-0 sm:right-auto"
                >
                  <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Tenant A · Meridian Dental
                  </p>
                  <div className="mt-1 space-y-0.5">
                    {meridianPersonas.map((p) => {
                      const isCurrent = p.email === userEmail;
                      return (
                        <button
                          key={p.email}
                          role="menuitem"
                          type="button"
                          disabled={switching}
                          onClick={() => handleQuickSwitch(p.email)}
                          className={`flex min-h-10 w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                            isCurrent
                              ? "bg-emerald-50 text-emerald-950 ring-1 ring-emerald-200"
                              : "text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 truncate font-semibold text-slate-900">
                              {p.name}
                              {isCurrent && (
                                <Check
                                  className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                                  aria-hidden="true"
                                />
                              )}
                            </p>
                            <p className="truncate text-[11px] text-slate-600">
                              {p.email}
                            </p>
                          </div>
                          <span className="ml-2 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                            {p.role}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="my-2 border-t border-slate-100" />

                  <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Tenant B · Harborview Diagnostics
                  </p>
                  <div className="mt-1 space-y-0.5">
                    {harborviewPersonas.map((p) => {
                      const isCurrent = p.email === userEmail;
                      return (
                        <button
                          key={p.email}
                          role="menuitem"
                          type="button"
                          disabled={switching}
                          onClick={() => handleQuickSwitch(p.email)}
                          className={`flex min-h-10 w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                            isCurrent
                              ? "bg-sky-50 text-sky-950 ring-1 ring-sky-200"
                              : "text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 truncate font-semibold text-slate-900">
                              {p.name}
                              {isCurrent && (
                                <Check
                                  className="h-3.5 w-3.5 shrink-0 text-sky-600"
                                  aria-hidden="true"
                                />
                              )}
                            </p>
                            <p className="truncate text-[11px] text-slate-600">
                              {p.email}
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

          <div className="flex items-center gap-2.5">
            <Link
              href="/vendors?focus=search"
              aria-label="Search vendors and BAAs (Cmd+K)"
              className="hidden min-h-9 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-600 transition hover:border-slate-300 hover:bg-white hover:text-slate-900 md:inline-flex"
            >
              <Search className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Search vendors &amp; BAAs…</span>
              <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                ⌘K
              </kbd>
            </Link>
            <div
              title={`${displayName} (${role})`}
              aria-hidden="true"
              className="hidden h-8 w-8 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200 sm:flex"
            >
              {initials(userName)}
            </div>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-7"
        >
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>

        <footer className="border-t border-slate-200 bg-white px-4 py-3.5 text-xs text-slate-600 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <p>
              Synthetic clinic &amp; vendor fixtures only — zero real PHI/PII.
              Enforced by PostgreSQL{" "}
              <code className="font-mono text-[11px] text-slate-800">
                FORCE RLS
              </code>{" "}
              &amp; SHA-256 audit chain.
            </p>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-7 items-center gap-1 font-medium text-slate-700 transition hover:text-indigo-600"
            >
              <span>GitHub Source</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
}
