import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import {
  appendAuditLog,
  complianceControls,
  withTenantContext,
} from "@veriward/db";
import { updateControlSchema, uuidSchema } from "@veriward/rbac";
import { requirePermission } from "@/lib/security/guard";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(
  req: Request,
  { params }: RouteParams
): Promise<NextResponse> {
  const auth = await requirePermission(req, "controls:write");
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid control ID" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateControlSchema.safeParse(body);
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
        .update(complianceControls)
        .set({
          ...parsed.data,
          updatedAt: new Date(),
        })
        .where(eq(complianceControls.id, id))
        .returning();

      const control = rows[0];
      if (!control) {
        return null;
      }

      await appendAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "CONTROL_UPDATED",
        targetType: "control",
        targetId: control.id,
        metadata: { changes: Object.keys(parsed.data) },
      });

      return control;
    }
  );

  if (!updated) {
    return NextResponse.json({ error: "Control not found" }, { status: 404 });
  }

  return NextResponse.json({ control: updated });
}

export async function DELETE(
  req: Request,
  { params }: RouteParams
): Promise<NextResponse> {
  const auth = await requirePermission(req, "controls:write");
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid control ID" }, { status: 400 });
  }

  const { ctx } = auth;
  const deleted = await withTenantContext(
    { tenantId: ctx.tenantId, userId: ctx.userId },
    async (tx) => {
      const rows = await tx
        .delete(complianceControls)
        .where(eq(complianceControls.id, id))
        .returning();

      const control = rows[0];
      if (!control) {
        return null;
      }

      await appendAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "CONTROL_DELETED",
        targetType: "control",
        targetId: control.id,
        metadata: { code: control.code },
      });

      return control;
    }
  );

  if (!deleted) {
    return NextResponse.json({ error: "Control not found" }, { status: 404 });
  }

  return NextResponse.json({ deleted: true, id: deleted.id });
}
