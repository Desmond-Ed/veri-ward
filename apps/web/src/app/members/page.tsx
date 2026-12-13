import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { organizationMembers, users, withTenantContext } from "@veriward/db";
import { hasPermission } from "@veriward/rbac";
import { AppShell } from "@/components/AppShell";
import { getServerSession } from "@/lib/auth/session";
import { MembersClient } from "./MembersClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "RBAC & Tenant Isolation",
};

export default async function MembersPage() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }

  const canReadMembers = hasPermission(session.role, "members:read");
  const rows = canReadMembers
    ? await withTenantContext(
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
      )
    : [];

  return (
    <AppShell
      tenantName={session.tenantName}
      userName={session.userName}
      userEmail={session.email}
      role={session.role}
      pageTitle="Access Control & Isolation"
    >
      <MembersClient
        initialMembers={rows}
        tenantId={session.activeTenantId}
        actorRole={session.role}
        canReadMembers={canReadMembers}
        canManage={hasPermission(session.role, "members:manage")}
      />
    </AppShell>
  );
}
