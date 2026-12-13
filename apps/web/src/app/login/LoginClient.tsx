"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { Role } from "@veriward/rbac";
import type { DemoPersona } from "@/lib/auth/session";

interface LoginClientProps {
  demoMode: boolean;
  personas: readonly DemoPersona[];
}

const ROLE_HINTS: Record<Role, string> = {
  OWNER: "Full tenant, vendor, RBAC & audit control",
  ADMIN: "Manage vendors, controls & review evidence",
  AUDITOR: "Read-only compliance & SHA-256 chain verify",
  MEMBER: "Submit evidence & view tenant controls",
};

const GITHUB_URL = "https://github.com/Desmond-Ed/veri-ward";

export function LoginClient({ demoMode, personas }: LoginClientProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [switchingEmail, setSwitchingEmail] = useState<string | null>(null);
  const [slowRequest, setSlowRequest] = useState(false);

  useEffect(() => {
    if (!loading) {
      setSlowRequest(false);
      return;
    }
    const timer = window.setTimeout(() => setSlowRequest(true), 2500);
    return () => window.clearTimeout(timer);
  }, [loading]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setError(null);
    setLoading(true);
    setSwitchingEmail(null);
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
    } catch {
      setError(
        "Unable to reach the server. Please check your connection and try again."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoSwitch(personaEmail: string): Promise<void> {
    setError(null);
    setLoading(true);
    setSwitchingEmail(personaEmail);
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
    } catch {
      setError(
        "Unable to reach the server. If the free-tier database is waking from sleep, please try again."
      );
    } finally {
      setLoading(false);
      setSwitchingEmail(null);
    }
  }

  const meridian = personas.filter((p) => p.tenantSlug === "meridian-dental");
  const harborview = personas.filter((p) => p.tenantSlug === "harborview-dx");

  return (
    <div className="dark-surface flex min-h-screen flex-col bg-[#0b1220] text-slate-100">
      <a href="#main-content" className="skip-link">
        Skip to sign in
      </a>

      <header className="border-b border-slate-800/80 px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex min-h-9 items-center gap-2 text-xs font-medium text-slate-300 transition hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to VeriWard Overview</span>
          </Link>
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-slate-300 transition hover:text-emerald-300"
          >
            <span>GitHub Source</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-4 py-10 outline-none sm:px-6 sm:py-12"
      >
        <div
          className={`grid w-full gap-6 lg:gap-8 ${
            demoMode ? "lg:grid-cols-2" : "max-w-md"
          }`}
        >
          <section
            aria-labelledby="signin-heading"
            className="rounded-2xl border border-slate-800 bg-slate-900/75 p-6 sm:p-8"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 to-indigo-500 text-slate-950">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <h1
                id="signin-heading"
                className="text-xl font-semibold text-white"
              >
                Sign in to VeriWard
              </h1>
            </div>
            <p className="mt-2 text-sm text-slate-300">
              Authenticate with your clinic account. Brute-force protection
              locks out after 5 failed attempts.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="block text-xs font-medium text-slate-200"
                >
                  Work Email
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@meridian.example"
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-emerald-400"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-xs font-medium text-slate-200"
                >
                  Password
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2.5 pl-3.5 pr-11 text-sm text-white placeholder:text-slate-400 focus:border-emerald-400"
                  />
                  <button
                    type="button"
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-800 hover:text-white"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
                >
                  {error}
                </div>
              )}

              {slowRequest && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200"
                >
                  <Loader2
                    className="h-3.5 w-3.5 shrink-0 animate-spin"
                    aria-hidden="true"
                  />
                  <span>
                    Waking serverless PostgreSQL instance… this can take a few
                    seconds on first load.
                  </span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
              >
                {loading && !switchingEmail && (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                )}
                {loading && !switchingEmail ? "Signing in…" : "Sign in"}
              </button>
            </form>
          </section>

          {demoMode && (
            <section
              aria-labelledby="demo-switcher-heading"
              className="rounded-2xl border border-emerald-500/30 bg-slate-900/75 p-6 sm:p-8"
            >
              <div className="flex items-center gap-2">
                <Sparkles
                  className="h-5 w-5 text-emerald-400"
                  aria-hidden="true"
                />
                <h2
                  id="demo-switcher-heading"
                  className="text-lg font-semibold text-white"
                >
                  Instant Demo Persona Switcher
                </h2>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Click any persona to sign into an isolated synthetic clinic and
                verify PostgreSQL FORCE RLS and RBAC live.
              </p>

              <div className="mt-5 space-y-5">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                    Tenant A — Meridian Dental Group
                  </h3>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {meridian.map((p) => {
                      const isLoadingThis = switchingEmail === p.email;
                      return (
                        <button
                          key={p.email}
                          type="button"
                          disabled={loading}
                          onClick={() => handleDemoSwitch(p.email)}
                          className="rounded-lg border border-slate-800 bg-slate-950/85 p-3 text-left transition hover:border-emerald-400/60 hover:bg-slate-900 disabled:opacity-60"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold text-white">
                              {p.name}
                            </span>
                            <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                              {isLoadingThis ? "Loading…" : p.role}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-300">
                            {ROLE_HINTS[p.role]}
                          </p>
                          <p className="mt-0.5 truncate font-mono text-[10px] text-slate-400">
                            {p.email}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                    Tenant B — Harborview Diagnostics
                  </h3>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {harborview.map((p) => {
                      const isLoadingThis = switchingEmail === p.email;
                      return (
                        <button
                          key={p.email}
                          type="button"
                          disabled={loading}
                          onClick={() => handleDemoSwitch(p.email)}
                          className="rounded-lg border border-slate-800 bg-slate-950/85 p-3 text-left transition hover:border-sky-400/60 hover:bg-slate-900 disabled:opacity-60"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold text-white">
                              {p.name}
                            </span>
                            <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                              {isLoadingThis ? "Loading…" : p.role}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-300">
                            {ROLE_HINTS[p.role]}
                          </p>
                          <p className="mt-0.5 truncate font-mono text-[10px] text-slate-400">
                            {p.email}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>
      </main>

      <footer className="border-t border-slate-800/80 px-4 py-4 text-center text-xs text-slate-400 sm:px-6">
        Synthetic clinic &amp; vendor fixtures only — zero real PHI/PII.
      </footer>
    </div>
  );
}
