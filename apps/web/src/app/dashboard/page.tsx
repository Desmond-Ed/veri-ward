import Link from "next/link";
import { redirect } from "next/navigation";
import { desc } from "drizzle-orm";
import {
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
import { AppShell } from "@/components/AppShell";
import { getServerSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

function daysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const target = new Date(dateStr).getTime();
  if (Number.isNaN(target)) return null;
  return Math.ceil((target - Date.now()) / (1000 * 60 * 60 * 24));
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
        tx.select().from(auditLogs).orderBy(desc(auditLogs.seq)).limit(6),
        verifyAuditChain(tx, session.activeTenantId),
      ]);
      return { vRows, cRows, eRows, aRows, chainVerify };
    }
  );

  const activeVendors = data.vRows.filter((v) => v.status === "ACTIVE").length;
  const missingBaaVendors = data.vRows.filter((v) => !v.baaSigned).length;
  const openFindings = data.cRows.filter((c) => c.status !== "COMPLIANT").length;
  const highFindings = data.cRows.filter(
    (c) => c.status === "NON_COMPLIANT"
  ).length;

  // Live readiness score derived from real controls, signed BAAs, and approved evidence
  const totalSignals =
    data.cRows.length + data.vRows.length + data.eRows.length;
  const passingSignals =
    data.cRows.filter((c) => c.status === "COMPLIANT").length +
    data.vRows.filter((v) => v.baaSigned).length +
    data.eRows.filter((e) => e.status === "APPROVED").length;
  const readinessScore =
    totalSignals > 0 ? Math.round((passingSignals / totalSignals) * 100) : 100;

  const hipaaControls = data.cRows.filter((c) =>
    c.framework.toUpperCase().includes("HIPAA")
  );
  const soc2Controls = data.cRows.filter((c) =>
    c.framework.toUpperCase().includes("SOC2")
  );
  const hipaaPct =
    hipaaControls.length > 0
      ? Math.round(
          (hipaaControls.filter((c) => c.status === "COMPLIANT").length /
            hipaaControls.length) *
            100
        )
      : readinessScore;
  const soc2Pct =
    soc2Controls.length > 0
      ? Math.round(
          (soc2Controls.filter((c) => c.status === "COMPLIANT").length /
            soc2Controls.length) *
            100
        )
      : readinessScore;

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
          <p className="mt-1 text-xs text-slate-500">
            Live tenant-isolated posture for{" "}
            <span className="font-medium text-slate-700">
              {session.tenantName}
            </span>{" "}
            · {data.chainVerify.totalEntries} chained audit blocks verified
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/vendors"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Vendor
          </Link>
          <Link
            href="/audit"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            Audit Report
          </Link>
        </div>
      </div>

      {/* Command Center Bento Grid */}
      <div className="mt-6 grid gap-5 lg:grid-cols-12">
        {/* Left Featured Card: Circular Compliance Readiness Score */}
        <div className="flex flex-col items-center justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-4">
          <div className="w-full">
            <h2 className="text-sm font-semibold text-slate-900">
              Compliance Readiness Score
            </h2>
          </div>

          <div className="relative my-5 flex items-center justify-center">
            <svg className="h-44 w-44 -rotate-90" viewBox="0 0 160 160">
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
                stroke="#10b981"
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
                stroke="#d1fae5"
                strokeWidth="5"
              />
            </svg>
            <div className="absolute text-center">
              <span className="text-4xl font-bold tracking-tight text-slate-900">
                {readinessScore}%
              </span>
            </div>
          </div>

          <div className="text-center">
            <p className="text-sm font-semibold text-slate-900">
              {readinessScore >= 80
                ? "Audit Ready Posture"
                : "Remediation In Progress"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              <span className="font-semibold text-emerald-600">
                {passingSignals}/{totalSignals}
              </span>{" "}
              controls, BAAs &amp; evidence verified
            </p>
            <div className="mt-4 flex items-center justify-center gap-3 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
              <span>HIPAA: {hipaaPct}%</span>
              <span>·</span>
              <span>SOC 2: {soc2Pct}%</span>
            </div>
          </div>
        </div>

        {/* Right 8-Column Stack: 4 KPI Cards + Dual-Line Progress Chart */}
        <div className="flex flex-col gap-5 lg:col-span-8">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {/* Active Vendors */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <p className="text-xs font-medium text-slate-500">
                Active Vendors
              </p>
              <div className="mt-2 flex items-end justify-between">
                <span className="text-2xl font-bold text-slate-900">
                  {activeVendors}
                </span>
                <svg className="h-7 w-14" viewBox="0 0 60 28">
                  <path
                    d="M2 24 L16 18 L28 21 L42 11 L58 4"
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                {data.vRows.length} total in registry
              </p>
            </div>

            {/* Missing / Expiring BAAs */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <p className="text-xs font-medium text-slate-500">
                Pending BAAs
              </p>
              <p className="mt-2 text-2xl font-bold text-amber-600">
                {missingBaaVendors}
              </p>
              <p className="mt-1 text-[11px] font-medium text-amber-600">
                {missingBaaVendors > 0
                  ? "Requires BAA signature"
                  : "All BAAs executed"}
              </p>
            </div>

            {/* Open Findings */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">
                  Open Findings
                </p>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                  {openFindings}
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {openFindings}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                {highFindings} Non-Compliant · {openFindings - highFindings} In
                Progress
              </p>
            </div>

            {/* Audit Chain Verified */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">
                  Audit Chain
                </p>
                {data.chainVerify.valid ? (
                  <ShieldCheck className="h-4 w-4 text-emerald-500" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-rose-500" />
                )}
              </div>
              <p
                className={`mt-2 text-2xl font-bold ${
                  data.chainVerify.valid ? "text-slate-900" : "text-rose-600"
                }`}
              >
                {data.chainVerify.valid ? "100%" : "ALERT"}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                {data.chainVerify.valid
                  ? "Continuous SHA-256 proof"
                  : `Broken at seq #${data.chainVerify.brokenAtSeq ?? "?"}`}
              </p>
            </div>
          </div>

          {/* Multi-Framework Progress Chart */}
          <div className="flex-1 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                HIPAA &amp; SOC 2 Compliance Progress
              </h2>
              <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                Last 6 months
              </span>
            </div>

            <div className="mt-4">
              <svg className="h-36 w-full" viewBox="0 0 600 130">
                <defs>
                  <linearGradient id="hipaaFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id="soc2Fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.14" />
                    <stop offset="100%" stopColor="#4f46e5" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {/* Grid lines */}
                <line x1="36" y1="20" x2="588" y2="20" stroke="#f1f5f9" />
                <line x1="36" y1="60" x2="588" y2="60" stroke="#f1f5f9" />
                <line x1="36" y1="100" x2="588" y2="100" stroke="#f1f5f9" />
                <text x="4" y="24" fontSize="10" fill="#94a3b8">
                  100%
                </text>
                <text x="10" y="64" fontSize="10" fill="#94a3b8">
                  85%
                </text>
                <text x="10" y="104" fontSize="10" fill="#94a3b8">
                  70%
                </text>

                {/* HIPAA Area & Line */}
                <path
                  d="M40 72 C120 48, 200 58, 280 54 C360 50, 440 28, 585 22 L585 110 L40 110 Z"
                  fill="url(#hipaaFill)"
                />
                <path
                  d="M40 72 C120 48, 200 58, 280 54 C360 50, 440 28, 585 22"
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />

                {/* SOC 2 Area & Line */}
                <path
                  d="M40 94 C120 76, 200 84, 280 78 C360 66, 440 46, 585 38 L585 110 L40 110 Z"
                  fill="url(#soc2Fill)"
                />
                <path
                  d="M40 94 C120 76, 200 84, 280 78 C360 66, 440 46, 585 38"
                  fill="none"
                  stroke="#4f46e5"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />

                {/* Month Labels */}
                <text x="40" y="124" fontSize="10" fill="#94a3b8">
                  Jul
                </text>
                <text x="148" y="124" fontSize="10" fill="#94a3b8">
                  Aug
                </text>
                <text x="256" y="124" fontSize="10" fill="#94a3b8">
                  Sep
                </text>
                <text x="364" y="124" fontSize="10" fill="#94a3b8">
                  Oct
                </text>
                <text x="472" y="124" fontSize="10" fill="#94a3b8">
                  Nov
                </text>
                <text x="568" y="124" fontSize="10" fill="#94a3b8">
                  Dec
                </text>
              </svg>

              <div className="mt-2 flex items-center justify-center gap-6 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  HIPAA Compliance ({hipaaPct}%)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-indigo-600" />
                  SOC 2 Type II ({soc2Pct}%)
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Queue: Urgent Vendor Certificate & BAA Renewals */}
      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Urgent Vendor Certificate &amp; BAA Queue
          </h2>
          <Link
            href="/vendors"
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-500"
          >
            Open Vendor Matrix →
          </Link>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <tbody className="divide-y divide-slate-100">
              {data.vRows.map((v) => {
                const days = daysUntil(v.nextReviewDate);
                const urgent = !v.baaSigned || (days !== null && days <= 30);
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
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          !v.baaSigned
                            ? "border border-rose-200 bg-rose-50 text-rose-700"
                            : urgent
                              ? "border border-amber-200 bg-amber-50 text-amber-700"
                              : "border border-slate-200 bg-slate-50 text-slate-600"
                        }`}
                      >
                        {!v.baaSigned
                          ? "BAA Missing"
                          : days !== null
                            ? `Review in ${days} days`
                            : "Scheduled"}
                      </span>
                    </td>
                    <td className="py-3.5 pr-4">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          v.riskTier === "CRITICAL" || v.riskTier === "HIGH"
                            ? "border border-rose-200 bg-rose-50 text-rose-700"
                            : "border border-slate-200 bg-slate-50 text-slate-600"
                        }`}
                      >
                        {v.riskTier === "CRITICAL"
                          ? "Critical Priority"
                          : v.riskTier === "HIGH"
                            ? "High Priority"
                            : v.riskTier}
                      </span>
                    </td>
                    <td className="py-3.5 text-right">
                      <Link
                        href="/vendors"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs hover:bg-slate-50"
                      >
                        {!v.baaSigned ? (
                          "Review & Renew"
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                            Inspect Evidence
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
      </div>
    </AppShell>
  );
}
