import { sql } from "drizzle-orm";
import { getAppDb, type AppDbTransaction } from "./client";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface TenantContext {
  tenantId: string;
  userId: string;
}

function assertValidUuid(value: string, label: string): void {
  if (!UUID_RE.test(value)) {
    throw new Error(`Invalid UUID for ${label}`);
  }
}

/**
 * Executes a callback inside a PostgreSQL transaction scoped to (tenantId, userId)
 * via transaction-local `set_config(..., true)` (connection-pool safe).
 * Never swallows errors so Postgres rolls back atomically on failure.
 */
export async function withTenantContext<T>(
  ctx: TenantContext,
  fn: (tx: AppDbTransaction) => Promise<T>
): Promise<T> {
  assertValidUuid(ctx.tenantId, "tenantId");
  assertValidUuid(ctx.userId, "userId");

  const db = getAppDb();
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('app.current_tenant_id', ${ctx.tenantId}, true)`
    );
    await tx.execute(
      sql`SELECT set_config('app.current_user_id', ${ctx.userId}, true)`
    );
    return fn(tx);
  });
}

/**
 * Executes a callback inside a PostgreSQL transaction scoped only to userId
 * (for pre-tenant operations such as listing a user's organizations/memberships).
 */
export async function withUserContext<T>(
  userId: string,
  fn: (tx: AppDbTransaction) => Promise<T>
): Promise<T> {
  assertValidUuid(userId, "userId");

  const db = getAppDb();
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('app.current_user_id', ${userId}, true)`
    );
    return fn(tx);
  });
}
