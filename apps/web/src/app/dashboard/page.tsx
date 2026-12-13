import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { desc } from "drizzle-orm";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Download,
  Plus,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  auditLogs,
  complianceControls,
  evidenceItems,
  vendors,
  verifyAuditChain,
  withTenantContext,
} from "@veriward/db";
import { hasPermission } from "@veriward/rbac";
import { AppShell } from "@/components/AppShell";
import { getServerSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Compliance Dashboard",
};

function daysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const target = new Date(dateStr).getTime();
  if (Number.isNaN(target)) return null;
  return Math.ceil((target - Date.now()) / (1000 * 60 * 60 * 24));
}

function barColorClass(pct: number): string {
  if (pct >= 80) return "bg-emerald-500";
  if (pct >= 50) return "bg-amber-500";
  return "bg-rose-500";
}

export default async function DashboardPage() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }

  const data = await withTenantContext(
    { tenantId: session.activeTenantId, userId: session.userId },
    async (tx) => {
      const [vRows, cRows, eRows, aRows, chainVerify] = await Promise.all([
        tx.select().from(vendors).orderBy(desc(vendors.createdAt)),
        tx.select().from(complianceControls),
        tx.select().from(evidenceItems),
        tx.select().from(auditLogs).orderBy(desc(auditLogs.seq)).limit(5),
        verifyAuditChain(tx, session.activeTenantId),
      ]);
      return { vRows, cRows, eRows, aRows, chainVerify };
    }
  );

  const canWriteVendors = hasPermission(session.role, "vendors:write");
  const canReadAudit = hasPermission(session.role, "audit:read");

  const activeVendors = data.vRows.filter((v) => v.status === "ACTIVE").length;
  const signedBaaCount = data.vRows.filter((v) => v.baaSigned).length;
  const missingBaaVendors = data.vRows.length - signedBaaCount;
  const openFindings = data.cRows.filter((c) => c.status !== "COMPLIANT").length;
  const highFindings = data.cRows.filter(
    (c) => c.status === "NON_COMPLIANT"
  ).length;
  const approvedEvidenceCount = data.eRows.filter(
    (e) => e.status === "APPROVED"
  ).length;

  // Live readiness score derived from real controls, signed BAAs, and approved evidence
  const totalSignals =
    data.cRows.length + data.vRows.length + data.eRows.length;
  const passingSignals =
    data.cRows.filter((c) => c.status === "COMPLIANT").length +
    signedBaaCount +
    approvedEvidenceCount;
  const readinessScore =
    totalSignals > 0 ? Math.round((passingSignals / totalSignals) * 100) : 100;

  const hipaaControls = data.cRows.filter((c) =>
    c.framework.toUpperCase().includes("HIPAA")
  );
  const hipaaCompliant = hipaaControls.filter(
    (c) => c.status === "COMPLIANT"
  ).length;
  const soc2Controls = data.cRows.filter((c) =>
    c.framework.toUpperCase().includes("SOC2")
  );
  const soc2Compliant = soc2Controls.filter(
    (c) => c.status === "COMPLIANT"
  ).length;

  const hipaaPct =
    hipaaControls.length > 0
      ? Math.round((hipaaCompliant / hipaaControls.length) * 100)
      : 100;
  const soc2Pct =
    soc2Controls.length > 0
      ? Math.round((soc2Compliant / soc2Controls.length) * 100)
      : 100;
  const baaPct =
    data.vRows.length > 0
      ? Math.round((signedBaaCount / data.vRows.length) * 100)
      : 100;
  const evidencePct =
    data.eRows.length > 0
      ? Math.round((approvedEvidenceCount / data.eRows.length) * 100)
      : 100;

  const breakdownRows = [
    {
      label: "HIPAA Controls",
      passed: hipaaCompliant,
      total: hipaaControls.length,
      pct: hipaaPct,
      href: "/controls",
    },
    {
      label: "SOC 2 Controls",
      passed: soc2Compliant,
      total: soc2Controls.length,
      pct: soc2Pct,
      href: "/controls",
    },
    {
      label: "Vendor BAAs Executed",
      passed: signedBaaCount,
      total: data.vRows.length,
      pct: baaPct,
      href: "/vendors",
    },
    {
      label: "Evidence Verified",
      passed: approvedEvidenceCount,
      total: data.eRows.length,
      pct: evidencePct,
      href: "/controls",
    },
  ];

  // Radial gauge geometry
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (readinessScore / 100) * circumference;

  return (
    <AppShell
      tenantName={session.tenantName}
      userName={session.userName}
      userEmail={session.email}
      role={session.role}
      pageTitle="Compliance Dashboard"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Compliance Overview
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Live tenant-isolated posture for{" "}
            <span className="font-semibold text-slate-800">
              {session.tenantName}
            </span>{" "}
            · {data.chainVerify.totalEntries} chained audit blocks verified
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canWriteVendors && (
            <Link
              href="/vendors"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Vendor
            </Link>
          )}
          {canReadAudit && (
            <Link
              href="/audit"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
              Audit Report
            </Link>
          )}
        </div>
      </div>

      {/* Command Center Bento Grid */}
      <div className="mt-6 grid gap-5 lg:grid-cols-12">
        {/* Left Featured Card: Circular Compliance Readiness Score */}
        <section
          aria-labelledby="readiness-heading"
          className="flex flex-col items-center justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-4"
        >
          <div className="w-full">
            <h2
              id="readiness-heading"
              className="text-sm font-semibold text-slate-900"
            >
              Compliance Readiness Score
            </h2>
          </div>

          <div className="relative my-5 flex items-center justify-center">
            <svg
              role="img"
              aria-label={`Compliance readiness score: ${readinessScore} percent`}
              className="h-44 w-44 -rotate-90"
              viewBox="0 0 160 160"
            >
              <circle
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="14"
              />
              <circle
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke={
                  readinessScore >= 80
                    ? "#10b981"
                    : readinessScore >= 50
                      ? "#f59e0b"
                      : "#ef4444"
                }
                strokeWidth="14"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
              <circle
                cx="80"
                cy="80"
                r="49"
                fill="none"
                stroke="#f1f5f9"
                strokeWidth="5"
              />
            </svg>
            <div className="absolute text-center">
              <span className="text-4xl font-bold tracking-tight text-slate-900">
                {readinessScore}%
              </span>
            </div>
          </div>

          <div className="w-full text-center">
            <p className="text-sm font-semibold text-slate-900">
              {readinessScore >= 80
                ? "Audit Ready Posture"
                : "Remediation In Progress"}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              <span className="font-semibold text-emerald-700">
                {passingSignals}/{totalSignals}
              </span>{" "}
              controls, BAAs &amp; evidence verified
            </p>
            <div className="mt-4 flex items-center justify-center gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
              <span>HIPAA: {hipaaPct}%</span>
              <span aria-hidden="true">·</span>
              <span>SOC 2: {soc2Pct}%</span>
            </div>
          </div>
        </section>

        {/* Right 8-Column Stack: 4 KPI Cards + Live Posture Breakdown */}
        <div className="flex flex-col gap-5 lg:col-span-8">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {/* Active Vendors */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-600">
                  Active Vendors
                </p>
                <Building2
                  className="h-4 w-4 text-slate-500"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {activeVendors}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {data.vRows.length} total in registry
              </p>
            </div>

            {/* Missing / Expiring BAAs */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <p className="text-xs font-medium text-slate-600">Pending BAAs</p>
              <p
                className={`mt-2 text-2xl font-bold ${
                  missingBaaVendors > 0 ? "text-amber-700" : "text-emerald-700"
                }`}
              >
                {missingBaaVendors}
              </p>
              <p
                className={`mt-1 text-xs font-medium ${
                  missingBaaVendors > 0 ? "text-amber-700" : "text-emerald-700"
                }`}
              >
                {missingBaaVendors > 0
                  ? "Requires BAA signature"
                  : "All BAAs executed"}
              </p>
            </div>

            {/* Open Findings */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-600">
                  Open Findings
                </p>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                  {openFindings}
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {openFindings}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {highFindings} Non-Compliant · {openFindings - highFindings} In
                Progress
              </p>
            </div>

            {/* Audit Chain Verified */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-600">
                  Audit Chain
                </p>
                {data.chainVerify.valid ? (
                  <ShieldCheck
                    className="h-4 w-4 text-emerald-600"
                    aria-hidden="true"
                  />
                ) : (
                  <ShieldAlert
                    className="h-4 w-4 text-rose-600"
                    aria-hidden="true"
                  />
                )}
              </div>
              <p
                className={`mt-2 text-2xl font-bold ${
                  data.chainVerify.valid ? "text-slate-900" : "text-rose-700"
                }`}
              >
                {data.chainVerify.valid ? "Verified" : "ALERT"}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {data.chainVerify.valid
                  ? `${data.chainVerify.totalEntries} SHA-256 blocks`
                  : `Broken at seq #${data.chainVerify.brokenAtSeq ?? "?"}`}
              </p>
            </div>
          </div>

          {/* Honest Live Framework & Evidence Posture Breakdown */}
          <section
            aria-labelledby="posture-breakdown-heading"
            className="flex-1 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2
                  id="posture-breakdown-heading"
                  className="text-sm font-semibold text-slate-900"
                >
                  Live Compliance Posture Breakdown
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Computed directly from current tenant controls, BAAs, and
                  reviewed evidence
                </p>
              </div>
              <Link
                href="/controls"
                className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50"
              >
                Review Controls
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {breakdownRows.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  className="group rounded-xl border border-slate-200/90 bg-slate-50/60 p-3.5 transition hover:border-indigo-300 hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900 group-hover:text-indigo-700">
                      {item.label}
                    </span>
                    <span className="font-mono font-semibold text-slate-800">
                      {item.pct}%
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={`${item.label}: ${item.pct}%`}
                    aria-valuenow={item.pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200"
                  >
                    <div
                      className={`h-full rounded-full transition-all ${barColorClass(item.pct)}`}
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-600">
                    {item.passed} of {item.total} passing
                  </p>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Bottom Two-Column Section: Urgent Vendor Queue + Recent Audit Activity */}
      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section
          aria-labelledby="vendor-queue-heading"
          className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6 lg:col-span-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="vendor-queue-heading"
              className="text-sm font-semibold text-slate-900"
            >
              Vendor Certificate &amp; BAA Queue
            </h2>
            <Link
              href="/vendors"
              className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50"
            >
              Open Vendor Matrix
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {data.vRows.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center">
              <p className="text-sm font-semibold text-slate-800">
                No vendors registered yet
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Add your first clinic vendor to track BAA execution and security
                reviews.
              </p>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[540px] text-left text-xs">
                <thead className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <tr>
                    <th scope="col" className="pb-2.5 pr-4">
                      Vendor
                    </th>
                    <th scope="col" className="pb-2.5 pr-4">
                      Requirement
                    </th>
                    <th scope="col" className="pb-2.5 pr-4">
                      Status
                    </th>
                    <th scope="col" className="pb-2.5 pr-4">
                      Risk
                    </th>
                    <th scope="col" className="pb-2.5 text-right">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.vRows.map((v) => {
                    const days = daysUntil(v.nextReviewDate);
                    const urgent =
                      !v.baaSigned || (days !== null && days <= 30);
                    return (
                      <tr key={v.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 pr-4 font-semibold text-slate-900">
                          {v.name}
                        </td>
                        <td className="py-3.5 pr-4 text-slate-600">
                          {!v.baaSigned
                            ? "Business Associate Agreement (BAA)"
                            : `${v.category} Review`}
                        </td>
                        <td className="py-3.5 pr-4">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              !v.baaSigned
                                ? "border border-rose-200 bg-rose-50 text-rose-800"
                                : urgent
                                  ? "border border-amber-200 bg-amber-50 text-amber-800"
                                  : "border border-slate-200 bg-slate-50 text-slate-700"
                            }`}
                          >
                            {!v.baaSigned
                              ? "BAA Missing"
                              : days !== null
                                ? `Review in ${days}d`
                                : "Scheduled"}
                          </span>
                        </td>
                        <td className="py-3.5 pr-4">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              v.riskTier === "CRITICAL" || v.riskTier === "HIGH"
                                ? "border border-rose-200 bg-rose-50 text-rose-800"
                                : "border border-slate-200 bg-slate-50 text-slate-700"
                            }`}
                          >
                            {v.riskTier}
                          </span>
                        </td>
                        <td className="py-3.5 text-right">
                          <Link
                            href="/vendors"
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50"
                          >
                            {!v.baaSigned ? (
                              "Review & Renew"
                            ) : (
                              <>
                                <CheckCircle2
                                  className="h-3.5 w-3.5 text-emerald-600"
                                  aria-hidden="true"
                                />
                                Inspect
                              </>
                            )}
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Recent Verified Audit Activity */}
        <section
          aria-labelledby="recent-audit-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6 lg:col-span-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="recent-audit-heading"
              className="text-sm font-semibold text-slate-900"
            >
              Recent Audit Blocks
            </h2>
            {canReadAudit && (
              <Link
                href="/audit"
                className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50"
              >
                Ledger
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>

          {data.aRows.length === 0 ? (
            <p className="mt-4 text-xs text-slate-600">
              No audit blocks recorded yet.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {data.aRows.map((entry) => {
                const denied =
                  entry.action === "AUTHZ_DENIED" ||
                  entry.action === "AUTH_LOGIN_FAILED";
                return (
                  <li
                    key={entry.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-[11px] font-semibold text-slate-900">
                        #{Number(entry.seq)} · {entry.action}
                      </span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          denied
                            ? "bg-rose-50 text-rose-800"
                            : "bg-emerald-50 text-emerald-800"
                        }`}
                      >
                        {denied ? "DENIED" : "OK"}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[10px] text-slate-600">
                      {entry.createdAt.toISOString().replace("T", " ").slice(0, 19)}{" "}
                      UTC · {entry.entryHash.slice(0, 10)}…
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}
