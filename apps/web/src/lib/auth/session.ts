import { randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import {
  getAppDb,
  organizationMembers,
  organizations,
  sessions,
  users,
  withUserContext,
} from "@veriward/db";
import type { Role } from "@veriward/rbac";

export const SESSION_COOKIE_NAME = "veriward_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export interface SessionInfo {
  sessionId: string;
  token: string;
  userId: string;
  email: string;
  userName: string;
  activeTenantId: string;
  tenantName: string;
  tenantSlug: string;
  role: Role;
}

export interface DemoPersona {
  email: string;
  name: string;
  role: Role;
  tenantName: string;
  tenantSlug: string;
}

export const DEMO_PERSONAS: readonly DemoPersona[] = [
  {
    email: "owner@meridian.example",
    name: "Dr. Elena Vance",
    role: "OWNER",
    tenantName: "Meridian Dental Group",
    tenantSlug: "meridian-dental",
  },
  {
    email: "admin@meridian.example",
    name: "Marcus Chen",
    role: "ADMIN",
    tenantName: "Meridian Dental Group",
    tenantSlug: "meridian-dental",
  },
  {
    email: "auditor@meridian.example",
    name: "Priya Nair",
    role: "AUDITOR",
    tenantName: "Meridian Dental Group",
    tenantSlug: "meridian-dental",
  },
  {
    email: "member@meridian.example",
    name: "Jordan Brooks",
    role: "MEMBER",
    tenantName: "Meridian Dental Group",
    tenantSlug: "meridian-dental",
  },
  {
    email: "owner@harborview.example",
    name: "Dr. Samuel Okafor",
    role: "OWNER",
    tenantName: "Harborview Diagnostics",
    tenantSlug: "harborview-dx",
  },
  {
    email: "member@harborview.example",
    name: "Hannah Lin",
    role: "MEMBER",
    tenantName: "Harborview Diagnostics",
    tenantSlug: "harborview-dx",
  },
] as const;

export function extractSessionTokenFromRequest(req: Request): string | null {
  const cookieHeader = req.headers.get("cookie");
  if (!cookieHeader) {
    return null;
  }
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const [rawName, ...rest] = part.trim().split("=");
    if (rawName === SESSION_COOKIE_NAME) {
      const val = rest.join("=");
      return val ? decodeURIComponent(val) : null;
    }
  }
  return null;
}

export function attachSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function createSessionForUser(params: {
  userId: string;
  activeTenantId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<string> {
  const db = getAppDb();
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(sessions).values({
    token,
    userId: params.userId,
    activeTenantId: params.activeTenantId,
    expiresAt,
    ipAddress: params.ipAddress ?? null,
    userAgent: params.userAgent ?? null,
  });

  return token;
}

export async function destroySessionByToken(token: string): Promise<void> {
  const db = getAppDb();
  await db.delete(sessions).where(eq(sessions.token, token));
}

export async function resolveSessionByToken(
  token: string
): Promise<SessionInfo | null> {
  const db = getAppDb();
  const now = new Date();

  const rows = await db
    .select({
      sessionId: sessions.id,
      token: sessions.token,
      userId: sessions.userId,
      activeTenantId: sessions.activeTenantId,
      email: users.email,
      userName: users.name,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.token, token), gt(sessions.expiresAt, now)))
    .limit(1);

  const row = rows[0];
  if (!row) {
    return null;
  }

  // Resolve membership & org strictly via RLS-scoped withUserContext
  const membership = await withUserContext(row.userId, async (tx) => {
    const memberships = await tx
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
      .where(eq(organizationMembers.userId, row.userId));

    if (row.activeTenantId) {
      const match = memberships.find((m) => m.tenantId === row.activeTenantId);
      if (match) return match;
    }
    return memberships[0] ?? null;
  });

  if (!membership) {
    return null;
  }

  return {
    sessionId: row.sessionId,
    token: row.token,
    userId: row.userId,
    email: row.email,
    userName: row.userName,
    activeTenantId: membership.tenantId,
    tenantName: membership.tenantName,
    tenantSlug: membership.tenantSlug,
    role: membership.role,
  };
}

export async function getSessionFromRequest(
  req: Request
): Promise<SessionInfo | null> {
  const token = extractSessionTokenFromRequest(req);
  if (!token) {
    return null;
  }
  return resolveSessionByToken(token);
}

export async function getServerSession(): Promise<SessionInfo | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }
  return resolveSessionByToken(token);
}
