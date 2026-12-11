import { NextResponse } from "next/server";
import { ROLE_PERMISSIONS } from "@veriward/rbac";
import { requireAuth } from "@/lib/security/guard";

export async function GET(req: Request): Promise<NextResponse> {
  const auth = await requireAuth(req);
  if (!auth.ok) {
    return auth.response;
  }

  const { ctx } = auth;
  return NextResponse.json({
    user: {
      id: ctx.userId,
      email: ctx.session.email,
      name: ctx.session.userName,
    },
    organization: {
      id: ctx.tenantId,
      name: ctx.session.tenantName,
      slug: ctx.session.tenantSlug,
    },
    role: ctx.role,
    permissions: Array.from(ROLE_PERMISSIONS[ctx.role]),
  });
}
