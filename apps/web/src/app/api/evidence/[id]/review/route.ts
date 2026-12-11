import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import {
  appendAuditLog,
  evidenceItems,
  withTenantContext,
} from "@veriward/db";
import { reviewEvidenceSchema, uuidSchema } from "@veriward/rbac";
import { requirePermission } from "@/lib/security/guard";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(
  req: Request,
  { params }: RouteParams
): Promise<NextResponse> {
  const auth = await requirePermission(req, "evidence:review");
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid evidence ID" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = reviewEvidenceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { ctx } = auth;
  const updated = await withTenantContext(
    { tenantId: ctx.tenantId, userId: ctx.userId },
    async (tx) => {
      const rows = await tx
        .update(evidenceItems)
        .set({
          status: parsed.data.status,
          reviewedBy: ctx.userId,
        })
        .where(eq(evidenceItems.id, id))
        .returning();

      const item = rows[0];
      if (!item) {
        return null;
      }

      await appendAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "EVIDENCE_REVIEWED",
        targetType: "evidence",
        targetId: item.id,
        metadata: { status: item.status },
      });

      return item;
    }
  );

  if (!updated) {
    return NextResponse.json({ error: "Evidence not found" }, { status: 404 });
  }

  return NextResponse.json({ evidence: updated });
}
