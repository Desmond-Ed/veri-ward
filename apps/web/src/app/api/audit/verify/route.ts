import { NextResponse } from "next/server";
import { verifyAuditChain, withTenantContext } from "@veriward/db";
import { requirePermission } from "@/lib/security/guard";

export async function POST(req: Request): Promise<NextResponse> {
  const auth = await requirePermission(req, "audit:verify");
  if (!auth.ok) {
    return auth.response;
  }

  const result = await withTenantContext(
    { tenantId: auth.ctx.tenantId, userId: auth.ctx.userId },
    (tx) => verifyAuditChain(tx, auth.ctx.tenantId)
  );

  return NextResponse.json(result);
}
