import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { redirect } from "next/navigation";
import {
  auditLogs,
  verifyAuditChain,
  withTenantContext,
} from "@veriward/db";
import { hasPermission } from "@veriward/rbac";
import { AppShell } from "@/components/AppShell";
import { getServerSession } from "@/lib/auth/session";
import { AuditClient } from "./AuditClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "SHA-256 Audit Ledger",
};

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
        pageTitle="SHA-256 Audit Ledger"
      >
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950">
          Your current role (<strong>{session.role}</strong>) does not have{" "}
          <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
            audit:read
          </code>{" "}
          permission. Use the <strong>Persona</strong> switcher in the top bar
          to switch to AUDITOR, ADMIN, or OWNER.
        </div>
      </AppShell>
    );
  }

  const { rows, initialVerify } = await withTenantContext(
    { tenantId: session.activeTenantId, userId: session.userId },
    async (tx) => {
      const [logs, verify] = await Promise.all([
        tx.select().from(auditLogs).orderBy(desc(auditLogs.seq)).limit(200),
        verifyAuditChain(tx, session.activeTenantId),
      ]);
      return { rows: logs, initialVerify: verify };
    }
  );

  return (
    <AppShell
      tenantName={session.tenantName}
      userName={session.userName}
      userEmail={session.email}
      role={session.role}
      pageTitle="SHA-256 Audit Ledger"
    >
      <AuditClient
        initialLogs={rows.map((r) => ({
          id: r.id,
          seq: Number(r.seq),
          actorId: r.actorId,
          action: r.action,
          targetType: r.targetType,
          targetId: r.targetId,
          metadata: r.metadata ?? {},
          entryHash: r.entryHash,
          prevHash: r.prevHash,
          createdAtIso: r.createdAt.toISOString(),
        }))}
        initialVerify={initialVerify}
        canVerify={hasPermission(session.role, "audit:verify")}
      />
    </AppShell>
  );
}
