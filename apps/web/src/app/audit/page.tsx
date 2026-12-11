import { desc } from "drizzle-orm";
import { redirect } from "next/navigation";
import { auditLogs, withTenantContext } from "@veriward/db";
import { hasPermission } from "@veriward/rbac";
import { AppShell } from "@/components/AppShell";
import { getServerSession } from "@/lib/auth/session";
import { AuditClient } from "./AuditClient";

export const dynamic = "force-dynamic";

export default async function AuditPage() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }

  if (!hasPermission(session.role, "audit:read")) {
    return (
      <AppShell
        tenantName={session.tenantName}
        userName={session.userName}
        userEmail={session.email}
        role={session.role}
      >
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-6 text-sm text-amber-200">
          Your current role (<strong>{session.role}</strong>) does not have{" "}
          <code>audit:read</code> permission. Switch to AUDITOR, ADMIN, or OWNER to inspect and verify the audit ledger.
        </div>
      </AppShell>
    );
  }

  const rows = await withTenantContext(
    { tenantId: session.activeTenantId, userId: session.userId },
    (tx) =>
      tx.select().from(auditLogs).orderBy(desc(auditLogs.seq)).limit(200)
  );

  return (
    <AppShell
      tenantName={session.tenantName}
      userName={session.userName}
      userEmail={session.email}
      role={session.role}
    >
      <AuditClient
        initialLogs={rows.map((r) => ({
          id: r.id,
          seq: Number(r.seq),
          action: r.action,
          targetType: r.targetType,
          targetId: r.targetId,
          entryHash: r.entryHash,
          prevHash: r.prevHash,
          createdAtIso: r.createdAt.toISOString(),
        }))}
        canVerify={hasPermission(session.role, "audit:verify")}
      />
    </AppShell>
  );
}
