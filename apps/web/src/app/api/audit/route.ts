import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { auditLogs, withTenantContext } from "@veriward/db";
import { requirePermission } from "@/lib/security/guard";

export async function GET(req: Request): Promise<NextResponse> {
  const auth = await requirePermission(req, "audit:read");
  if (!auth.ok) {
    return auth.response;
  }

  const rows = await withTenantContext(
    { tenantId: auth.ctx.tenantId, userId: auth.ctx.userId },
    (tx) =>
      tx
        .select()
        .from(auditLogs)
        .orderBy(desc(auditLogs.seq))
        .limit(200)
  );

  return NextResponse.json({ logs: rows });
}
