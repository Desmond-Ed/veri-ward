import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  ExternalLink,
  FileCheck2,
  Lock,
  Shield,
  ShieldCheck,
  Users,
} from "lucide-react";
import { getServerSession } from "@/lib/auth/session";
import { ComplianceWorkspacePreview } from "@/components/ComplianceWorkspacePreview";

const GITHUB_URL = "https://github.com/Desmond-Ed/veri-ward";
const SECURITY_DOCS_URL =
  "https://github.com/Desmond-Ed/veri-ward/blob/main/docs/SECURITY.md";

const NAV_LINKS = [
  { href: "#platform", label: "Platform" },
  { href: "#vendor-directory", label: "Vendor Directory" },
  { href: "#audit-ledger", label: "Audit Ledger" },
  { href: "#security-architecture", label: "HIPAA & SOC 2" },
] as const;

export default async function HomePage() {
  const session = await getServerSession();
  if (session) {
    redirect("/dashboard");
  }

  return (
    <div className="dark-surface flex min-h-screen flex-col overflow-x-clip bg-[#0b1220] text-slate-100">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0b1220]/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <img
              src="/logo.png"
              alt="VeriWard"
              width={32}
              height={32}
              className="h-8 w-8 shrink-0 object-contain"
            />
            <span className="text-base font-semibold tracking-tight text-white">
              VeriWard
            </span>
            <span className="hidden rounded-full border border-slate-700/80 bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-300 sm:inline-flex">
              v1.2.0
            </span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-5 md:flex"
          >
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-xs font-medium text-slate-300 transition hover:text-white"
              >
                {item.label}
              </a>
            ))}
            <a
              href={SECURITY_DOCS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-slate-300 transition hover:text-white"
            >
              Docs
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/60 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 hover:text-white sm:px-3"
            >
              <span>GitHub</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <Link
              href="/login"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 sm:px-3.5"
            >
              <span className="hidden sm:inline">Launch Interactive Demo</span>
              <span className="sm:hidden">Launch Demo</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center px-4 pt-8 pb-14 text-center outline-none sm:px-6 sm:pt-10 sm:pb-16"
      >
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-medium text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          HIPAA &amp; SOC 2 Vendor Compliance Platform
        </span>

        <h1 className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-white sm:text-5xl">
          Clinic &amp; Vendor Compliance Tracker
        </h1>

        <p className="mt-3.5 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
          Continuous vendor risk assessment, automated BAA tracking, and
          cryptographically verified audit trails across multi-tenant healthcare
          networks.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#10B981] px-6 py-2.5 text-sm font-semibold text-slate-950 shadow-sm transition hover:bg-emerald-400"
          >
            Launch Interactive Demo
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <a
            href="#security-architecture"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 px-5 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-slate-500 hover:bg-slate-800"
          >
            Explore Security Architecture
          </a>
        </div>

        <p className="mt-4 text-xs font-medium text-slate-400">
          Zero cross-tenant data leakage · SHA-256 Hash-Chained Audit Ledger ·
          Verified Multi-Tenant RLS
        </p>

        {/* Live Interactive Compliance Workspace Preview */}
        <ComplianceWorkspacePreview />

        {/* Dedicated Security Architecture Section */}
        <section
          id="security-architecture"
          aria-labelledby="security-architecture-heading"
          className="mt-14 w-full border-t border-slate-800/80 pt-12 text-left"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Defense-in-Depth Engineering
              </p>
              <h2
                id="security-architecture-heading"
                className="mt-1 text-2xl font-bold tracking-tight text-white"
              >
                Security Architecture
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
                Built for regulated healthcare networks with database-enforced
                tenant isolation, anti-escalation access controls, and
                tamper-evident cryptographic auditing.
              </p>
            </div>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-800 hover:text-white"
            >
              <span>View Source &amp; Security Tests</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
              <Lock className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              <h3 className="mt-3 text-sm font-semibold text-white">
                PostgreSQL FORCE RLS
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Least-privilege{" "}
                <code className="rounded bg-slate-800/90 px-1 py-0.5 font-mono text-[11px] text-slate-100">
                  veriward_app
                </code>{" "}
                role with transaction-local{" "}
                <code className="rounded bg-slate-800/90 px-1 py-0.5 font-mono text-[11px] text-slate-100">
                  FORCE ROW LEVEL SECURITY
                </code>{" "}
                and{" "}
                <code className="rounded bg-slate-800/90 px-1 py-0.5 font-mono text-[11px] text-slate-100">
                  set_config(..., true)
                </code>{" "}
                fails closed with 0 rows.
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
              <Users className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              <h3 className="mt-3 text-sm font-semibold text-white">
                Anti-Escalation RBAC
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Server-resolved roles (OWNER, ADMIN, AUDITOR, MEMBER) with
                automatic{" "}
                <code className="rounded bg-slate-800/90 px-1 py-0.5 font-mono text-[11px] text-slate-100">
                  AUTHZ_DENIED
                </code>{" "}
                audit logging and last-OWNER demotion protection.
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
              <Shield className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              <h3 className="mt-3 text-sm font-semibold text-white">
                OWASP Nonce CSP
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Per-request cryptographic nonce CSP with{" "}
                <code className="rounded bg-slate-800/90 px-1 py-0.5 font-mono text-[11px] text-slate-100">
                  strict-dynamic
                </code>
                ,{" "}
                <code className="rounded bg-slate-800/90 px-1 py-0.5 font-mono text-[11px] text-slate-100">
                  X-Frame-Options: DENY
                </code>
                , CSRF origin checks, and rate-limited login lockouts.
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
              <FileCheck2
                className="h-5 w-5 text-emerald-400"
                aria-hidden="true"
              />
              <h3 className="mt-3 text-sm font-semibold text-white">
                SHA-256 Audit Chain
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Advisory-locked, append-only ledger linking each entry to its
                predecessor with one-click cryptographic tamper verification and
                JSON export.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 px-4 py-5 text-xs text-slate-400 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <p>
            Synthetic clinic &amp; vendor fixtures only (zero real PHI/PII).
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
