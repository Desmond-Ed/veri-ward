"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Users,
  ArrowLeftRight,
} from "lucide-react";
import type { ReactNode } from "react";
import type { Role } from "@veriward/rbac";

interface AppShellProps {
  tenantName: string;
  userName: string;
  userEmail: string;
  role: Role;
  children: ReactNode;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/vendors", label: "Vendors", icon: Building2 },
  { href: "/controls", label: "Controls & Evidence", icon: ClipboardCheck },
  { href: "/members", label: "Members & RBAC", icon: Users },
  { href: "/audit", label: "Audit Ledger", icon: ShieldCheck },
] as const;

const ROLE_STYLES: Record<Role, string> = {
  OWNER: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  ADMIN: "border-sky-500/40 bg-sky-500/15 text-sky-300",
  AUDITOR: "border-violet-500/40 bg-violet-500/15 text-violet-300",
  MEMBER: "border-slate-500/40 bg-slate-500/15 text-slate-300",
};

export function AppShell({
  tenantName,
  userName,
  userEmail,
  role,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout(): Promise<void> {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      <aside className="flex w-64 flex-col border-r border-slate-800 bg-slate-900/60">
        <div className="border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <span className="text-lg font-semibold tracking-tight text-white">
              VeriWard
            </span>
          </div>
          <p className="mt-1 truncate text-xs text-slate-400">{tenantName}</p>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-white">
                {userName}
              </p>
              <p className="truncate text-xs text-slate-400">{userEmail}</p>
            </div>
            <span
              className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${ROLE_STYLES[role]}`}
            >
              {role}
            </span>
          </div>
          <div className="mt-3 flex gap-2">
            <Link
              href="/login"
              className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Switch
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-rose-500/40 hover:text-rose-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto px-8 py-6">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
