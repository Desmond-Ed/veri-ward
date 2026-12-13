import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { redirect } from "next/navigation";
import {
  complianceControls,
  evidenceItems,
  vendors,
  withTenantContext,
} from "@veriward/db";
import { hasPermission } from "@veriward/rbac";
import { AppShell } from "@/components/AppShell";
import { getServerSession } from "@/lib/auth/session";
import { VendorsClient } from "./VendorsClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Vendor Compliance Matrix",
};

export default async function VendorsPage() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }

  const data = await withTenantContext(
    { tenantId: session.activeTenantId, userId: session.userId },
    async (tx) => {
      const [vRows, cRows, eRows] = await Promise.all([
        tx.select().from(vendors).orderBy(desc(vendors.createdAt)),
        tx.select().from(complianceControls),
        tx.select().from(evidenceItems).orderBy(desc(evidenceItems.createdAt)),
      ]);
      return { vRows, cRows, eRows };
    }
  );

  return (
    <AppShell
      tenantName={session.tenantName}
      userName={session.userName}
      userEmail={session.email}
      role={session.role}
      pageTitle="Vendor Compliance Matrix"
    >
      <VendorsClient
        initialVendors={data.vRows}
        controls={data.cRows}
        evidence={data.eRows}
        canWrite={hasPermission(session.role, "vendors:write")}
      />
    </AppShell>
  );
}
