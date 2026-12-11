import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { appendAuditLog, vendors, withTenantContext } from "@veriward/db";
import { createVendorSchema } from "@veriward/rbac";
import { requirePermission } from "@/lib/security/guard";

export async function GET(req: Request): Promise<NextResponse> {
  const auth = await requirePermission(req, "vendors:read");
  if (!auth.ok) {
    return auth.response;
  }

  const rows = await withTenantContext(
    { tenantId: auth.ctx.tenantId, userId: auth.ctx.userId },
    (tx) => tx.select().from(vendors).orderBy(desc(vendors.createdAt))
  );

  return NextResponse.json({ vendors: rows });
}

export async function POST(req: Request): Promise<NextResponse> {
  const auth = await requirePermission(req, "vendors:write");
  if (!auth.ok) {
    return auth.response;
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createVendorSchema.safeParse(body);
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
        .insert(vendors)
        .values({
          tenantId: ctx.tenantId,
          name: parsed.data.name,
          category: parsed.data.category,
          riskTier: parsed.data.riskTier,
          status: parsed.data.status,
          baaSigned: parsed.data.baaSigned,
          nextReviewDate: parsed.data.nextReviewDate ?? null,
          createdBy: ctx.userId,
        })
        .returning();

      const vendor = inserted[0];
      if (!vendor) {
        throw new Error("Failed to create vendor");
      }

      await appendAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "VENDOR_CREATED",
        targetType: "vendor",
        targetId: vendor.id,
        metadata: {
          name: vendor.name,
          riskTier: vendor.riskTier,
          status: vendor.status,
        },
      });

      return vendor;
    }
  );

  return NextResponse.json({ vendor: created }, { status: 201 });
}
