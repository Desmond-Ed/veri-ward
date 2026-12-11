import { NextResponse } from "next/server";
import { appendAuditLog, withTenantContext } from "@veriward/db";
import {
  clearSessionCookie,
  destroySessionByToken,
} from "@/lib/auth/session";
import { requireAuth } from "@/lib/security/guard";

export async function POST(req: Request): Promise<NextResponse> {
  const auth = await requireAuth(req);
  if (!auth.ok) {
    return auth.response;
  }

  const { ctx } = auth;
  await withTenantContext(
    { tenantId: ctx.tenantId, userId: ctx.userId },
    (tx) =>
      appendAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "AUTH_LOGOUT",
        targetType: "session",
        targetId: ctx.session.sessionId,
      })
  );

  await destroySessionByToken(ctx.session.token);

  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
