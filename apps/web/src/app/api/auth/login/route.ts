import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import {
  appendAuditLog,
  getAppDb,
  organizationMembers,
  organizations,
  users,
  withTenantContext,
  withUserContext,
} from "@veriward/db";
import { loginSchema } from "@veriward/rbac";
import { verifyPassword } from "@/lib/auth/password";
import {
  attachSessionCookie,
  createSessionForUser,
} from "@/lib/auth/session";
import { validateCsrfOrigin } from "@/lib/security/csrf";
import {
  checkAuthRateLimit,
  extractClientIp,
  recordAuthEmailFailure,
  recordAuthIpAttempt,
} from "@/lib/security/rate-limit";

export async function POST(req: Request): Promise<NextResponse> {
  if (!validateCsrfOrigin(req)) {
    return NextResponse.json(
      { error: "CSRF origin validation failed" },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid email or password format" },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const ip = extractClientIp(req);

  const rl = await checkAuthRateLimit(ip, email);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many authentication attempts. Please retry later." },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSeconds) },
      }
    );
  }

  await recordAuthIpAttempt(ip);

  const db = getAppDb();
  const userRows = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  const user = userRows[0];
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    await recordAuthEmailFailure(email);

    if (user) {
      const memberships = await withUserContext(user.id, (tx) =>
        tx
          .select({ tenantId: organizationMembers.tenantId })
          .from(organizationMembers)
          .where(eq(organizationMembers.userId, user.id))
          .limit(1)
      );
      const firstMembership = memberships[0];
      if (firstMembership) {
        await withTenantContext(
          { tenantId: firstMembership.tenantId, userId: user.id },
          (tx) =>
            appendAuditLog(tx, {
              tenantId: firstMembership.tenantId,
              actorId: user.id,
              action: "AUTH_LOGIN_FAILED",
              targetType: "user",
              targetId: user.id,
              metadata: { reason: "invalid_credentials" },
            })
        );
      }
    }

    return NextResponse.json(
      { error: "Invalid email or password" },
      { status: 401 }
    );
  }

  const memberships = await withUserContext(user.id, (tx) =>
    tx
      .select({
        tenantId: organizationMembers.tenantId,
        role: organizationMembers.role,
        tenantName: organizations.name,
        tenantSlug: organizations.slug,
      })
      .from(organizationMembers)
      .innerJoin(
        organizations,
        eq(organizationMembers.tenantId, organizations.id)
      )
      .where(eq(organizationMembers.userId, user.id))
      .limit(1)
  );

  const membership = memberships[0];
  if (!membership) {
    return NextResponse.json(
      { error: "User does not belong to any organization" },
      { status: 403 }
    );
  }

  const token = await createSessionForUser({
    userId: user.id,
    activeTenantId: membership.tenantId,
    ipAddress: ip,
    userAgent: req.headers.get("user-agent"),
  });

  await withTenantContext(
    { tenantId: membership.tenantId, userId: user.id },
    (tx) =>
      appendAuditLog(tx, {
        tenantId: membership.tenantId,
        actorId: user.id,
        action: "AUTH_LOGIN_SUCCESS",
        targetType: "user",
        targetId: user.id,
        metadata: { role: membership.role },
      })
  );

  const res = NextResponse.json({
    user: { id: user.id, email: user.email, name: user.name },
    organization: {
      id: membership.tenantId,
      name: membership.tenantName,
      slug: membership.tenantSlug,
    },
    role: membership.role,
  });
  attachSessionCookie(res, token);
  return res;
}
