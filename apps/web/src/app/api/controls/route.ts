import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import {
  appendAuditLog,
  complianceControls,
  withTenantContext,
} from "@veriward/db";
import { createControlSchema } from "@veriward/rbac";
import { requirePermission } from "@/lib/security/guard";

export async function GET(req: Request): Promise<NextResponse> {
  const auth = await requirePermission(req, "controls:read");
  if (!auth.ok) {
    return auth.response;
  }

  const rows = await withTenantContext(
    { tenantId: auth.ctx.tenantId, userId: auth.ctx.userId },
    (tx) =>
      tx
        .select()
        .from(complianceControls)
        .orderBy(desc(complianceControls.createdAt))
  );

  return NextResponse.json({ controls: rows });
}

export async function POST(req: Request): Promise<NextResponse> {
  const auth = await requirePermission(req, "controls:write");
  if (!auth.ok) {
    return auth.response;
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createControlSchema.safeParse(body);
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
      const inserted = await tx
        .insert(complianceControls)
        .values({
          tenantId: ctx.tenantId,
          vendorId: parsed.data.vendorId ?? null,
          code: parsed.data.code,
          title: parsed.data.title,
          framework: parsed.data.framework,
          status: parsed.data.status,
          ownerUserId: parsed.data.ownerUserId ?? ctx.userId,
          dueDate: parsed.data.dueDate ?? null,
        })
        .returning();

      const control = inserted[0];
      if (!control) {
        throw new Error("Failed to create compliance control");
      }

      await appendAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "CONTROL_CREATED",
        targetType: "control",
        targetId: control.id,
        metadata: { code: control.code, framework: control.framework },
      });

      return control;
    }
  );

  return NextResponse.json({ control: created }, { status: 201 });
}
