import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck, Lock, FileCheck2 } from "lucide-react";
import { getServerSession } from "@/lib/auth/session";

export default async function HomePage() {
  const session = await getServerSession();
  if (session) {
    redirect("/dashboard");
  }

  return (
    <div className="min-h-screen bg-[#0b1220] text-slate-100">
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center px-6 text-center">
      <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-medium text-emerald-300">
        <ShieldCheck className="h-3.5 w-3.5" />
        VeriWard v1.0 — Multi-Tenant Security &amp; Compliance Engine
      </span>
      <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">
        Clinic &amp; Vendor Compliance Tracker
      </h1>
      <p className="mt-4 max-w-2xl text-base text-slate-400">
        Database-enforced PostgreSQL <code className="text-emerald-300">FORCE ROW LEVEL SECURITY</code>,
        anti-escalation RBAC, OWASP nonce CSP, and an append-only SHA-256 hash-chained audit ledger.
      </p>

      <div className="mt-8 flex flex-wrap justify-center gap-4">
        <Link
          href="/login"
          className="rounded-lg bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
        >
          Open Compliance Console
        </Link>
      </div>

      <div className="mt-14 grid w-full gap-4 text-left sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <Lock className="h-5 w-5 text-emerald-400" />
          <h2 className="mt-3 text-sm font-semibold text-white">FORCE RLS Isolation</h2>
          <p className="mt-1 text-xs text-slate-400">
            Least-privilege <code className="text-slate-200">veriward_app</code> role with transaction-local{" "}
            <code className="text-slate-200">set_config(..., true)</code> fails closed with 0 rows.
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <ShieldCheck className="h-5 w-5 text-sky-400" />
          <h2 className="mt-3 text-sm font-semibold text-white">RBAC Anti-Escalation</h2>
          <p className="mt-1 text-xs text-slate-400">
            Server-resolved roles with automatic <code className="text-slate-200">AUTHZ_DENIED</code> audit
            logging and last-OWNER protection.
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <FileCheck2 className="h-5 w-5 text-amber-400" />
          <h2 className="mt-3 text-sm font-semibold text-white">SHA-256 Audit Chain</h2>
          <p className="mt-1 text-xs text-slate-400">
            Advisory-locked, append-only ledger with one-click cryptographic tamper verification.
          </p>
        </div>
      </div>
    </main>
    </div>
  );
}
