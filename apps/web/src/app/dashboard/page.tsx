import Link from "next/link";
import { redirect } from "next/navigation";
import { desc } from "drizzle-orm";
import {
  auditLogs,
  complianceControls,
  evidenceItems,
  vendors,
  withTenantContext,
} from "@veriward/db";
import { AppShell } from "@/components/AppShell";
import { getServerSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }

  const data = await withTenantContext(
    { tenantId: session.activeTenantId, userId: session.userId },
    async (tx) => {
      const [vRows, cRows, eRows, aRows] = await Promise.all([
        tx.select().from(vendors),
        tx.select().from(complianceControls),
        tx.select().from(evidenceItems),
        tx.select().from(auditLogs).orderBy(desc(auditLogs.seq)).limit(6),
      ]);
      return { vRows, cRows, eRows, aRows };
    }
  );

  const activeVendors = data.vRows.filter((v) => v.status === "ACTIVE").length;
  const openControls = data.cRows.filter((c) => c.status !== "COMPLIANT").length;
  const pendingEvidence = data.eRows.filter((e) => e.status === "PENDING").length;
  const latestAudit = data.aRows[0];

  return (
    <AppShell
      tenantName={session.tenantName}
      userName={session.userName}
      userEmail={session.email}
      role={session.role}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Compliance Overview</h1>
          <p className="mt-1 text-sm text-slate-400">
            Tenant-isolated view for <span className="text-slate-200">{session.tenantName}</span>
          </p>
        </div>
        <Link
          href="/audit"
          className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
        >
          Verify Audit Hash Chain →
        </Link>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-xs font-medium text-slate-400">Active Vendors</p>
          <p className="mt-2 text-3xl font-semibold text-white">{activeVendors}</p>
          <p className="mt-1 text-xs text-slate-500">{data.vRows.length} total tracked</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-xs font-medium text-slate-400">Open Controls</p>
          <p className="mt-2 text-3xl font-semibold text-amber-300">{openControls}</p>
          <p className="mt-1 text-xs text-slate-500">{data.cRows.length} total controls</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-xs font-medium text-slate-400">Pending Evidence</p>
          <p className="mt-2 text-3xl font-semibold text-sky-300">{pendingEvidence}</p>
          <p className="mt-1 text-xs text-slate-500">{data.eRows.length} total submissions</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-xs font-medium text-slate-400">Audit Chain Head</p>
          <p className="mt-2 font-mono text-sm font-semibold text-emerald-300">
            {latestAudit ? `#${latestAudit.seq} · ${latestAudit.entryHash.slice(0, 12)}…` : "Empty"}
          </p>
          <p className="mt-1 text-xs text-slate-500">SHA-256 tamper-evident</p>
        </div>
      </div>

      <div className="mt-8 rounded-xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Recent Audit Activity</h2>
          <Link href="/audit" className="text-xs text-emerald-400 hover:underline">
            View full ledger
          </Link>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="pb-2.5 pr-4">Seq</th>
                <th className="pb-2.5 pr-4">Action</th>
                <th className="pb-2.5 pr-4">Target</th>
                <th className="pb-2.5 pr-4">Entry Hash</th>
                <th className="pb-2.5">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {data.aRows.map((log) => (
                <tr key={log.id} className="text-slate-300">
                  <td className="py-2.5 pr-4 font-mono text-slate-400">#{log.seq}</td>
                  <td className="py-2.5 pr-4 font-medium text-white">{log.action}</td>
                  <td className="py-2.5 pr-4 font-mono text-slate-400">
                    {log.targetType}:{log.targetId.slice(0, 8)}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-emerald-300">
                    {log.entryHash.slice(0, 16)}…
                  </td>
                  <td className="py-2.5 text-slate-400">
                    {log.createdAt.toISOString().replace("T", " ").slice(0, 19)}Z
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
