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
import { demoSwitchSchema } from "@veriward/rbac";
import {
  attachSessionCookie,
  createSessionForUser,
  DEMO_PERSONAS,
} from "@/lib/auth/session";
import { validateCsrfOrigin } from "@/lib/security/csrf";
import { extractClientIp } from "@/lib/security/rate-limit";

export async function POST(req: Request): Promise<NextResponse> {
  if (process.env.VERIWARD_DEMO_MODE !== "true") {
    return NextResponse.json(
      { error: "Demo mode is disabled" },
      { status: 403 }
    );
  }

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

  const parsed = demoSwitchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid email" }, { status: 400 });
  }

  const email = parsed.data.email.toLowerCase();
  const isAllowedDemo = DEMO_PERSONAS.some((p) => p.email === email);
  if (!isAllowedDemo) {
    return NextResponse.json(
      { error: "Email is not a seeded demo persona" },
      { status: 403 }
    );
  }

  const db = getAppDb();
  const userRows = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  const user = userRows[0];
  if (!user) {
    return NextResponse.json(
      { error: "Demo user not seeded" },
      { status: 404 }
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
      { error: "Demo membership not found" },
      { status: 404 }
    );
  }

  const token = await createSessionForUser({
    userId: user.id,
    activeTenantId: membership.tenantId,
    ipAddress: extractClientIp(req),
    userAgent: req.headers.get("user-agent"),
  });

  await withTenantContext(
    { tenantId: membership.tenantId, userId: user.id },
    (tx) =>
      appendAuditLog(tx, {
        tenantId: membership.tenantId,
        actorId: user.id,
        action: "DEMO_SESSION_SWITCHED",
        targetType: "user",
        targetId: user.id,
        metadata: { email: user.email, role: membership.role },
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
