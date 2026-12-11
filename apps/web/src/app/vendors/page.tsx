import { desc } from "drizzle-orm";
import { redirect } from "next/navigation";
import { vendors, withTenantContext } from "@veriward/db";
import { hasPermission } from "@veriward/rbac";
import { AppShell } from "@/components/AppShell";
import { getServerSession } from "@/lib/auth/session";
import { VendorsClient } from "./VendorsClient";

export const dynamic = "force-dynamic";

export default async function VendorsPage() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }

  const rows = await withTenantContext(
    { tenantId: session.activeTenantId, userId: session.userId },
    (tx) => tx.select().from(vendors).orderBy(desc(vendors.createdAt))
  );

  return (
    <AppShell
      tenantName={session.tenantName}
      userName={session.userName}
      userEmail={session.email}
      role={session.role}
    >
      <VendorsClient
        initialVendors={rows}
        canWrite={hasPermission(session.role, "vendors:write")}
      />
    </AppShell>
  );
}
