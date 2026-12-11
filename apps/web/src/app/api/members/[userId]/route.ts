import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import {
  appendAuditLog,
  organizationMembers,
  withTenantContext,
} from "@veriward/db";
import {
  canChangeMemberRole,
  canRemoveMember,
  updateMemberRoleSchema,
  uuidSchema,
} from "@veriward/rbac";
import { recordAuthzDenied, requirePermission } from "@/lib/security/guard";

interface RouteParams {
  params: Promise<{ userId: string }>;
}

export async function PATCH(
  req: Request,
  { params }: RouteParams
): Promise<NextResponse> {
  const auth = await requirePermission(req, "members:manage");
  if (!auth.ok) {
    return auth.response;
  }

  const { userId } = await params;
  if (!uuidSchema.safeParse(userId).success) {
    return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateMemberRoleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { ctx } = auth;
  const outcome = await withTenantContext(
    { tenantId: ctx.tenantId, userId: ctx.userId },
    async (tx) => {
      const members = await tx
        .select()
        .from(organizationMembers)
        .where(eq(organizationMembers.tenantId, ctx.tenantId));

      const target = members.find((m) => m.userId === userId);
      if (!target) {
        return { kind: "not_found" as const };
      }

      const ownerCount = members.filter((m) => m.role === "OWNER").length;
      const decision = canChangeMemberRole(
        ctx.role,
        target.role,
        parsed.data.role,
        ownerCount
      );

      if (!decision.allowed) {
        await appendAuditLog(tx, {
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          action: "AUTHZ_DENIED",
          targetType: "member",
          targetId: userId,
          metadata: {
            requiredPermission: "members:manage:anti_escalation",
            actualRole: ctx.role,
            targetCurrentRole: target.role,
            targetNewRole: parsed.data.role,
            path: `/api/members/${userId}`,
            reason: decision.reason ?? "Anti-escalation rule violated",
          },
        });
        return {
          kind: "forbidden" as const,
          reason: decision.reason ?? "Forbidden role change",
        };
      }

      const updatedRows = await tx
        .update(organizationMembers)
        .set({ role: parsed.data.role })
        .where(
          and(
            eq(organizationMembers.tenantId, ctx.tenantId),
            eq(organizationMembers.userId, userId)
          )
        )
        .returning();

      const updated = updatedRows[0];
      if (!updated) {
        return { kind: "not_found" as const };
      }

      await appendAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "MEMBER_ROLE_UPDATED",
        targetType: "member",
        targetId: userId,
        metadata: { previousRole: target.role, newRole: updated.role },
      });

      return { kind: "ok" as const, member: updated };
    }
  );

  if (outcome.kind === "not_found") {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }
  if (outcome.kind === "forbidden") {
    return NextResponse.json({ error: outcome.reason }, { status: 403 });
  }

  return NextResponse.json({ member: outcome.member });
}

export async function DELETE(
  req: Request,
  { params }: RouteParams
): Promise<NextResponse> {
  const auth = await requirePermission(req, "members:manage");
  if (!auth.ok) {
    return auth.response;
  }

  const { userId } = await params;
  if (!uuidSchema.safeParse(userId).success) {
    return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
  }

  const { ctx } = auth;
  const outcome = await withTenantContext(
    { tenantId: ctx.tenantId, userId: ctx.userId },
    async (tx) => {
      const members = await tx
        .select()
        .from(organizationMembers)
        .where(eq(organizationMembers.tenantId, ctx.tenantId));

      const target = members.find((m) => m.userId === userId);
      if (!target) {
        return { kind: "not_found" as const };
      }

      const ownerCount = members.filter((m) => m.role === "OWNER").length;
      const decision = canRemoveMember(ctx.role, target.role, ownerCount);
      if (!decision.allowed) {
        return {
          kind: "forbidden" as const,
          reason: decision.reason ?? "Forbidden member removal",
        };
      }

      await tx
        .delete(organizationMembers)
        .where(
          and(
            eq(organizationMembers.tenantId, ctx.tenantId),
            eq(organizationMembers.userId, userId)
          )
        );

      await appendAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "MEMBER_REMOVED",
        targetType: "member",
        targetId: userId,
        metadata: { previousRole: target.role },
      });

      return { kind: "ok" as const };
    }
  );

  if (outcome.kind === "not_found") {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }
  if (outcome.kind === "forbidden") {
    await recordAuthzDenied({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      requiredPermission: "members:remove:anti_escalation",
      actualRole: ctx.role,
      path: `/api/members/${userId}`,
      reason: outcome.reason,
    });
    return NextResponse.json({ error: outcome.reason }, { status: 403 });
  }

  return NextResponse.json({ deleted: true, userId });
}
