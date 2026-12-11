import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { appendAuditLog, vendors, withTenantContext } from "@veriward/db";
import { updateVendorSchema, uuidSchema } from "@veriward/rbac";
import { requirePermission } from "@/lib/security/guard";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(
  req: Request,
  { params }: RouteParams
): Promise<NextResponse> {
  const auth = await requirePermission(req, "vendors:read");
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid vendor ID" }, { status: 400 });
  }

  const rows = await withTenantContext(
    { tenantId: auth.ctx.tenantId, userId: auth.ctx.userId },
    (tx) => tx.select().from(vendors).where(eq(vendors.id, id)).limit(1)
  );

  const vendor = rows[0];
  if (!vendor) {
    return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
  }

  return NextResponse.json({ vendor });
}

export async function PATCH(
  req: Request,
  { params }: RouteParams
): Promise<NextResponse> {
  const auth = await requirePermission(req, "vendors:write");
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid vendor ID" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateVendorSchema.safeParse(body);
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
        .update(vendors)
        .set({
          ...parsed.data,
          updatedAt: new Date(),
        })
        .where(eq(vendors.id, id))
        .returning();

      const vendor = rows[0];
      if (!vendor) {
        return null;
      }

      await appendAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "VENDOR_UPDATED",
        targetType: "vendor",
        targetId: vendor.id,
        metadata: { changes: Object.keys(parsed.data) },
      });

      return vendor;
    }
  );

  if (!updated) {
    return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
  }

  return NextResponse.json({ vendor: updated });
}

export async function DELETE(
  req: Request,
  { params }: RouteParams
): Promise<NextResponse> {
  const auth = await requirePermission(req, "vendors:write");
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid vendor ID" }, { status: 400 });
  }

  const { ctx } = auth;
  const deleted = await withTenantContext(
    { tenantId: ctx.tenantId, userId: ctx.userId },
    async (tx) => {
      const rows = await tx
        .delete(vendors)
        .where(eq(vendors.id, id))
        .returning();

      const vendor = rows[0];
      if (!vendor) {
        return null;
      }

      await appendAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "VENDOR_DELETED",
        targetType: "vendor",
        targetId: vendor.id,
        metadata: { name: vendor.name },
      });

      return vendor;
    }
  );

  if (!deleted) {
    return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
  }

  return NextResponse.json({ deleted: true, id: deleted.id });
}
