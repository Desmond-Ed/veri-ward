import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { organizationMembers, users, withTenantContext } from "@veriward/db";
import { hasPermission } from "@veriward/rbac";
import { AppShell } from "@/components/AppShell";
import { getServerSession } from "@/lib/auth/session";
import { MembersClient } from "./MembersClient";

export const dynamic = "force-dynamic";

export default async function MembersPage() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }

  if (!hasPermission(session.role, "members:read")) {
    return (
      <AppShell
        tenantName={session.tenantName}
        userName={session.userName}
        userEmail={session.email}
        role={session.role}
      >
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-6 text-sm text-amber-200">
          Your current role (<strong>{session.role}</strong>) does not have{" "}
          <code>members:read</code> permission. Switch to AUDITOR, ADMIN, or OWNER to inspect the team roster.
        </div>
      </AppShell>
    );
  }

  const rows = await withTenantContext(
    { tenantId: session.activeTenantId, userId: session.userId },
    (tx) =>
      tx
        .select({
          userId: organizationMembers.userId,
          name: users.name,
          email: users.email,
          role: organizationMembers.role,
        })
        .from(organizationMembers)
        .innerJoin(users, eq(organizationMembers.userId, users.id))
        .where(eq(organizationMembers.tenantId, session.activeTenantId))
        .orderBy(asc(organizationMembers.createdAt))
  );

  return (
    <AppShell
      tenantName={session.tenantName}
      userName={session.userName}
      userEmail={session.email}
      role={session.role}
    >
      <MembersClient
        initialMembers={rows}
        actorRole={session.role}
        canManage={hasPermission(session.role, "members:manage")}
      />
    </AppShell>
  );
}
