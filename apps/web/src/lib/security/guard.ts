import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import {
  appendAuditLog,
  organizationMembers,
  withTenantContext,
} from "@veriward/db";
import { hasPermission, type Permission, type Role } from "@veriward/rbac";
import { getSessionFromRequest, type SessionInfo } from "../auth/session";
import { validateCsrfOrigin } from "./csrf";

export interface AuthorizedContext {
  session: SessionInfo;
  tenantId: string;
  userId: string;
  role: Role;
}

export type GuardResult =
  | { ok: true; ctx: AuthorizedContext }
  | { ok: false; response: NextResponse };

export async function recordAuthzDenied(params: {
  tenantId: string;
  userId: string;
  requiredPermission: string;
  actualRole: Role;
  path: string;
  reason?: string;
}): Promise<void> {
  await withTenantContext(
    { tenantId: params.tenantId, userId: params.userId },
    async (tx) => {
      await appendAuditLog(tx, {
        tenantId: params.tenantId,
        actorId: params.userId,
        action: "AUTHZ_DENIED",
        targetType: "permission",
        targetId: params.requiredPermission,
        metadata: {
          requiredPermission: params.requiredPermission,
          actualRole: params.actualRole,
          path: params.path,
          ...(params.reason ? { reason: params.reason } : {}),
        },
      });
    }
  );
}

export async function requireAuth(req: Request): Promise<GuardResult> {
  if (!validateCsrfOrigin(req)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "CSRF origin validation failed" },
        { status: 403 }
      ),
    };
  }

  const session = await getSessionFromRequest(req);
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      ),
    };
  }

  // Re-verify active membership & role directly from Postgres inside RLS context
  const memberRows = await withTenantContext(
    { tenantId: session.activeTenantId, userId: session.userId },
    (tx) =>
      tx
        .select({ role: organizationMembers.role })
        .from(organizationMembers)
        .where(
          and(
            eq(organizationMembers.tenantId, session.activeTenantId),
            eq(organizationMembers.userId, session.userId)
          )
        )
        .limit(1)
  );

  const member = memberRows[0];
  if (!member) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Active organization membership not found" },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true,
    ctx: {
      session,
      tenantId: session.activeTenantId,
      userId: session.userId,
      role: member.role,
    },
  };
}

export async function requirePermission(
  req: Request,
  permission: Permission
): Promise<GuardResult> {
  const auth = await requireAuth(req);
  if (!auth.ok) {
    return auth;
  }

  const { ctx } = auth;
  if (!hasPermission(ctx.role, permission)) {
    let pathname = "/";
    try {
      pathname = new URL(req.url).pathname;
    } catch {
      pathname = req.url;
    }

    await recordAuthzDenied({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      requiredPermission: permission,
      actualRole: ctx.role,
      path: pathname,
    });

    return {
      ok: false,
      response: NextResponse.json(
        { error: `Forbidden: requires ${permission}` },
        { status: 403 }
      ),
    };
  }

  return auth;
}
