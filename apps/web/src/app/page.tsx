import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  ExternalLink,
  FileCheck2,
  Lock,
  ShieldCheck,
  Users,
} from "lucide-react";
import { getServerSession } from "@/lib/auth/session";

const GITHUB_URL = "https://github.com/Desmond-Ed/veri-ward";

export default async function HomePage() {
  const session = await getServerSession();
  if (session) {
    redirect("/dashboard");
  }

  return (
    <div className="dark-surface flex min-h-screen flex-col bg-[#0b1220] text-slate-100">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Top Navigation */}
      <header className="border-b border-slate-800/80 bg-[#0b1220]/90 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 to-indigo-500 text-slate-950 shadow-sm">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="text-base font-semibold tracking-tight text-white">
              VeriWard
            </span>
          </Link>

          <nav
            aria-label="Landing navigation"
            className="flex items-center gap-2 sm:gap-3"
          >
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/60 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 hover:text-white"
            >
              <span>GitHub</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <Link
              href="/login"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
            >
              Sign In
            </Link>
          </nav>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-4 py-14 text-center outline-none sm:px-6 sm:py-20"
      >
        <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-medium text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Multi-Tenant Healthcare GRC &amp; Security Engine
        </span>

        <h1 className="max-w-3xl text-3xl font-bold tracking-tight text-white sm:text-5xl">
          Clinic &amp; Vendor Compliance Tracker
        </h1>

        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
          Manage healthcare vendor BAAs, HIPAA &amp; SOC 2 controls, and
          cryptographically verified audit trails — backed by PostgreSQL{" "}
          <code className="rounded bg-slate-800/80 px-1.5 py-0.5 font-mono text-xs text-emerald-300">
            FORCE ROW LEVEL SECURITY
          </code>
          , server-resolved anti-escalation RBAC, and an OWASP nonce CSP.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-slate-950 shadow-sm transition hover:bg-emerald-400"
          >
            Launch Interactive Demo
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 px-5 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-slate-500 hover:bg-slate-800"
          >
            View Source &amp; Security Tests
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>

        {/* 60-Second Reviewer Walkthrough */}
        <section
          aria-labelledby="walkthrough-heading"
          className="mt-14 w-full rounded-2xl border border-slate-800 bg-slate-900/50 p-5 text-left sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <h2
              id="walkthrough-heading"
              className="text-xs font-semibold uppercase tracking-wider text-emerald-300"
            >
              60-Second Reviewer Walkthrough
            </h2>
            <span className="text-xs text-slate-400">
              No signup required · Instant Persona Switcher
            </span>
          </div>
          <ol className="mt-4 grid gap-4 sm:grid-cols-3">
            <li className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 font-mono text-xs font-bold text-emerald-300 ring-1 ring-emerald-500/30">
                1
              </span>
              <div>
                <p className="text-xs font-semibold text-white">
                  Switch Clinics Live
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Pick a persona in Meridian Dental or Harborview Diagnostics to
                  verify zero cross-tenant data leakage via{" "}
                  <code className="font-mono text-[11px] text-slate-200">
                    FORCE RLS
                  </code>
                  .
                </p>
              </div>
            </li>
            <li className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-500/15 font-mono text-xs font-bold text-sky-300 ring-1 ring-sky-500/30">
                2
              </span>
              <div>
                <p className="text-xs font-semibold text-white">
                  Test RBAC Boundaries
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Inspect vendor BAAs, controls, and the Role Permission
                  Simulator to see anti-escalation &amp; last-OWNER safeguards.
                </p>
              </div>
            </li>
            <li className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500/15 font-mono text-xs font-bold text-amber-300 ring-1 ring-amber-500/30">
                3
              </span>
              <div>
                <p className="text-xs font-semibold text-white">
                  Verify SHA-256 Chain
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Trigger any vendor or role update, then run one-click
                  cryptographic chain verification on the immutable Audit
                  Ledger.
                </p>
              </div>
            </li>
          </ol>
        </section>

        {/* Security Architecture Cards */}
        <section
          aria-label="Core security controls"
          className="mt-6 grid w-full gap-4 text-left sm:grid-cols-3"
        >
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
            <Lock className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            <h2 className="mt-3 text-sm font-semibold text-white">
              FORCE RLS Isolation
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Least-privilege{" "}
              <code className="font-mono text-slate-100">veriward_app</code>{" "}
              role with transaction-local{" "}
              <code className="font-mono text-slate-100">
                set_config(..., true)
              </code>{" "}
              fails closed with 0 rows.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
            <Users className="h-5 w-5 text-sky-400" aria-hidden="true" />
            <h2 className="mt-3 text-sm font-semibold text-white">
              RBAC Anti-Escalation
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Server-resolved roles with automatic{" "}
              <code className="font-mono text-slate-100">AUTHZ_DENIED</code>{" "}
              audit logging and last-OWNER protection.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
            <FileCheck2 className="h-5 w-5 text-amber-400" aria-hidden="true" />
            <h2 className="mt-3 text-sm font-semibold text-white">
              SHA-256 Audit Chain
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Advisory-locked, append-only ledger with one-click cryptographic
              tamper verification and JSON export.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 px-4 py-5 text-xs text-slate-400 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <p>
            Synthetic clinic &amp; vendor fixtures only — zero real PHI/PII.
          </p>
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-7 items-center gap-1 font-medium text-slate-300 transition hover:text-emerald-300"
          >
            <span>Desmond-Ed/veri-ward (MIT)</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </footer>
    </div>
  );
}
