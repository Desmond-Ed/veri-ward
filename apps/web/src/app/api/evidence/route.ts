import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import {
  appendAuditLog,
  complianceControls,
  evidenceItems,
  withTenantContext,
} from "@veriward/db";
import { submitEvidenceSchema, uuidSchema } from "@veriward/rbac";
import { requirePermission } from "@/lib/security/guard";

export async function GET(req: Request): Promise<NextResponse> {
  const auth = await requirePermission(req, "evidence:read");
  if (!auth.ok) {
    return auth.response;
  }

  let controlId: string | null = null;
  try {
    controlId = new URL(req.url).searchParams.get("controlId");
  } catch {
    controlId = null;
  }

  if (controlId && !uuidSchema.safeParse(controlId).success) {
    return NextResponse.json({ error: "Invalid controlId" }, { status: 400 });
  }

  const rows = await withTenantContext(
    { tenantId: auth.ctx.tenantId, userId: auth.ctx.userId },
    (tx) => {
      if (controlId) {
        return tx
          .select()
          .from(evidenceItems)
          .where(eq(evidenceItems.controlId, controlId))
          .orderBy(desc(evidenceItems.createdAt));
      }
      return tx
        .select()
        .from(evidenceItems)
        .orderBy(desc(evidenceItems.createdAt));
    }
  );

  return NextResponse.json({ evidence: rows });
}

export async function POST(req: Request): Promise<NextResponse> {
  const auth = await requirePermission(req, "evidence:submit");
  if (!auth.ok) {
    return auth.response;
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = submitEvidenceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { ctx } = auth;
  const created = await withTenantContext(
    { tenantId: ctx.tenantId, userId: ctx.userId },
    async (tx) => {
      const controlRows = await tx
        .select({ id: complianceControls.id })
        .from(complianceControls)
        .where(eq(complianceControls.id, parsed.data.controlId))
        .limit(1);

      if (!controlRows[0]) {
        return null;
      }

      const inserted = await tx
        .insert(evidenceItems)
        .values({
          tenantId: ctx.tenantId,
          controlId: parsed.data.controlId,
          title: parsed.data.title,
          summary: parsed.data.summary,
          artifactUrl: parsed.data.artifactUrl ?? null,
          submittedBy: ctx.userId,
        })
        .returning();

      const item = inserted[0];
      if (!item) {
        throw new Error("Failed to submit evidence");
      }

      await appendAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "EVIDENCE_SUBMITTED",
        targetType: "evidence",
        targetId: item.id,
        metadata: { controlId: item.controlId, title: item.title },
      });

      return item;
    }
  );

  if (!created) {
    return NextResponse.json(
      { error: "Compliance control not found in active tenant" },
      { status: 404 }
    );
  }

  return NextResponse.json({ evidence: created }, { status: 201 });
}
