"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ShieldCheck, Sparkles } from "lucide-react";
import type { DemoPersona } from "@/lib/auth/session";

interface LoginClientProps {
  demoMode: boolean;
  personas: readonly DemoPersona[];
}

export function LoginClient({ demoMode, personas }: LoginClientProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const text = await res.text();
      let data: { error?: string } = {};
      if (text) {
        try {
          data = JSON.parse(text) as { error?: string };
        } catch {
          data = { error: `Server error (HTTP ${res.status})` };
        }
      }
      if (!res.ok) {
        const retryAfter = res.headers.get("retry-after");
        setError(
          retryAfter
            ? `${data.error ?? "Too many attempts"} (Retry after ${retryAfter}s)`
            : (data.error ?? `Login failed (HTTP ${res.status})`)
        );
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoSwitch(personaEmail: string): Promise<void> {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/demo/switch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: personaEmail }),
      });
      const text = await res.text();
      let data: { error?: string } = {};
      if (text) {
        try {
          data = JSON.parse(text) as { error?: string };
        } catch {
          data = { error: `Server error (HTTP ${res.status})` };
        }
      }
      if (!res.ok) {
        setError(data.error ?? `Demo switch failed (HTTP ${res.status})`);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  const meridian = personas.filter((p) => p.tenantSlug === "meridian-dental");
  const harborview = personas.filter((p) => p.tenantSlug === "harborview-dx");

  return (
    <div className="min-h-screen bg-[#0b1220] text-slate-100">
    <div className="mx-auto flex min-h-screen max-w-5xl items-center justify-center px-6 py-12">
      <div className="grid w-full gap-8 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-emerald-400" />
            <h1 className="text-xl font-semibold text-white">Sign in to VeriWard</h1>
          </div>
          <p className="mt-2 text-sm text-slate-400">
            Authenticate with your clinic account. Brute-force protection locks out after 5 failed attempts.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-medium text-slate-300">
                Work Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@meridian.example"
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-medium text-slate-300">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>
        </div>

        {demoMode && (
          <div className="rounded-2xl border border-emerald-500/25 bg-slate-900/70 p-8">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-emerald-400" />
              <h2 className="text-lg font-semibold text-white">
                Instant Demo Persona Switcher
              </h2>
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Switch between two completely isolated synthetic clinics to test PostgreSQL FORCE RLS and RBAC live.
            </p>

            <div className="mt-5 space-y-5">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  Tenant A — Meridian Dental Group
                </h3>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {meridian.map((p) => (
                    <button
                      key={p.email}
                      type="button"
                      disabled={loading}
                      onClick={() => handleDemoSwitch(p.email)}
                      className="rounded-lg border border-slate-800 bg-slate-950/80 p-3 text-left transition hover:border-emerald-500/50 hover:bg-slate-900 disabled:opacity-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">{p.name}</span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          {p.role}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-[11px] text-slate-400">{p.email}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                  Tenant B — Harborview Diagnostics
                </h3>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {harborview.map((p) => (
                    <button
                      key={p.email}
                      type="button"
                      disabled={loading}
                      onClick={() => handleDemoSwitch(p.email)}
                      className="rounded-lg border border-slate-800 bg-slate-950/80 p-3 text-left transition hover:border-sky-500/50 hover:bg-slate-900 disabled:opacity-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">{p.name}</span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                          {p.role}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-[11px] text-slate-400">{p.email}</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
    </div>
  );
}
