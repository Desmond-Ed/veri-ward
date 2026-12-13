import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { redirect } from "next/navigation";
import {
  complianceControls,
  evidenceItems,
  withTenantContext,
} from "@veriward/db";
import { hasPermission } from "@veriward/rbac";
import { AppShell } from "@/components/AppShell";
import { getServerSession } from "@/lib/auth/session";
import { ControlsClient } from "./ControlsClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Controls & Evidence",
};

export default async function ControlsPage() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }

  const { controls, evidence } = await withTenantContext(
    { tenantId: session.activeTenantId, userId: session.userId },
    async (tx) => {
      const [cRows, eRows] = await Promise.all([
        tx
          .select()
          .from(complianceControls)
          .orderBy(desc(complianceControls.createdAt)),
        tx.select().from(evidenceItems).orderBy(desc(evidenceItems.createdAt)),
      ]);
      return { controls: cRows, evidence: eRows };
    }
  );

  return (
    <AppShell
      tenantName={session.tenantName}
      userName={session.userName}
      userEmail={session.email}
      role={session.role}
      pageTitle="Controls & Evidence"
    >
      <ControlsClient
        initialControls={controls}
        initialEvidence={evidence}
        canWriteControls={hasPermission(session.role, "controls:write")}
        canSubmitEvidence={hasPermission(session.role, "evidence:submit")}
        canReviewEvidence={hasPermission(session.role, "evidence:review")}
      />
    </AppShell>
  );
}
