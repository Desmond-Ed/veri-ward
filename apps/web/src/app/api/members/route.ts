import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import {
  appendAuditLog,
  organizationMembers,
  users,
  withTenantContext,
} from "@veriward/db";
import { addMemberSchema, canChangeMemberRole } from "@veriward/rbac";
import { recordAuthzDenied, requirePermission } from "@/lib/security/guard";

export async function GET(req: Request): Promise<NextResponse> {
  const auth = await requirePermission(req, "members:read");
  if (!auth.ok) {
    return auth.response;
  }

  const rows = await withTenantContext(
    { tenantId: auth.ctx.tenantId, userId: auth.ctx.userId },
    (tx) =>
      tx
        .select({
          userId: organizationMembers.userId,
          role: organizationMembers.role,
          createdAt: organizationMembers.createdAt,
          email: users.email,
          name: users.name,
        })
        .from(organizationMembers)
        .innerJoin(users, eq(organizationMembers.userId, users.id))
        .where(eq(organizationMembers.tenantId, auth.ctx.tenantId))
        .orderBy(asc(organizationMembers.createdAt))
  );

  return NextResponse.json({ members: rows });
}

export async function POST(req: Request): Promise<NextResponse> {
  const auth = await requirePermission(req, "members:manage");
  if (!auth.ok) {
    return auth.response;
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = addMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { ctx } = auth;
  const escalation = canChangeMemberRole(ctx.role, "MEMBER", parsed.data.role);
  if (!escalation.allowed) {
    await recordAuthzDenied({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      requiredPermission: "members:assign_owner",
      actualRole: ctx.role,
      path: "/api/members",
      reason: escalation.reason,
    });
    return NextResponse.json(
      { error: escalation.reason ?? "Forbidden role assignment" },
      { status: 403 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const result = await withTenantContext(
    { tenantId: ctx.tenantId, userId: ctx.userId },
    async (tx) => {
      const userRows = await tx
        .select({ id: users.id, email: users.email, name: users.name })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);

      const user = userRows[0];
      if (!user) {
        return { status: "not_found" as const };
      }

      const inserted = await tx
        .insert(organizationMembers)
        .values({
          tenantId: ctx.tenantId,
          userId: user.id,
          role: parsed.data.role,
        })
        .onConflictDoNothing()
        .returning();

      const member = inserted[0];
      if (!member) {
        return { status: "conflict" as const };
      }

      await appendAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "MEMBER_ADDED",
        targetType: "member",
        targetId: user.id,
        metadata: { email: user.email, role: member.role },
      });

      return {
        status: "created" as const,
        member: {
          userId: user.id,
          email: user.email,
          name: user.name,
          role: member.role,
          createdAt: member.createdAt,
        },
      };
    }
  );

  if (result.status === "not_found") {
    return NextResponse.json(
      { error: "No registered user found with that email" },
      { status: 404 }
    );
  }
  if (result.status === "conflict") {
    return NextResponse.json(
      { error: "User is already a member of this organization" },
      { status: 409 }
    );
  }

  return NextResponse.json({ member: result.member }, { status: 201 });
}
