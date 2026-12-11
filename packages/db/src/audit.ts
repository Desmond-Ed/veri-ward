import { createHash } from "node:crypto";
import { asc, desc, eq, sql } from "drizzle-orm";
import type { AppDbTransaction } from "./client";
import { auditLogs, type AuditLog } from "./schema";

export const GENESIS_HASH = "0".repeat(64);

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeysDeep);
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const val = record[key];
      if (val !== undefined) {
        sorted[key] = sortKeysDeep(val);
      }
    }
    return sorted;
  }
  return value;
}

export function canonicalJson(value: Record<string, unknown>): string {
  return JSON.stringify(sortKeysDeep(value));
}

export interface AuditHashPayload {
  prevHash: string;
  seq: number;
  tenantId: string;
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  metadata: Record<string, unknown>;
  createdAtIso: string;
}

export function computeAuditEntryHash(input: AuditHashPayload): string {
  const payload = [
    input.prevHash,
    String(input.seq),
    input.tenantId,
    input.actorId ?? "SYSTEM",
    input.action,
    input.targetType,
    input.targetId,
    canonicalJson(input.metadata),
    input.createdAtIso,
  ].join("|");
  return createHash("sha256").update(payload, "utf8").digest("hex");
}

export interface AuditEntryInput {
  tenantId: string;
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  metadata?: Record<string, unknown>;
}

export interface AuditVerifyResult {
  valid: boolean;
  totalEntries: number;
  headHash: string;
  brokenAtSeq?: number;
  expectedHash?: string;
  actualHash?: string;
}

/**
 * Appends a tamper-evident SHA-256 hash-chained entry to `audit_logs`
 * inside the caller's tenant-scoped transaction, serialized per tenant
 * with `pg_advisory_xact_lock(hashtextextended(tenant_id, 0))`.
 */
export async function appendAuditLog(
  tx: AppDbTransaction,
  input: AuditEntryInput
): Promise<AuditLog> {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${input.tenantId}, 0))`
  );

  const latestRows = await tx
    .select({
      seq: auditLogs.seq,
      entryHash: auditLogs.entryHash,
    })
    .from(auditLogs)
    .where(eq(auditLogs.tenantId, input.tenantId))
    .orderBy(desc(auditLogs.seq))
    .limit(1);

  const latest = latestRows[0];
  const nextSeq = Number(latest?.seq ?? 0) + 1;
  const prevHash = latest?.entryHash ?? GENESIS_HASH;
  const createdAt = new Date();
  const createdAtIso = createdAt.toISOString();
  const metadata = input.metadata ?? {};

  const entryHash = computeAuditEntryHash({
    prevHash,
    seq: nextSeq,
    tenantId: input.tenantId,
    actorId: input.actorId,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    metadata,
    createdAtIso,
  });

  const inserted = await tx
    .insert(auditLogs)
    .values({
      tenantId: input.tenantId,
      seq: nextSeq,
      actorId: input.actorId,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      metadata,
      prevHash,
      entryHash,
      createdAt,
    })
    .returning();

  const row = inserted[0];
  if (!row) {
    throw new Error("Failed to insert audit log entry");
  }
  return row;
}

/**
 * Verifies the entire SHA-256 hash chain for a tenant in ascending `seq` order.
 */
export async function verifyAuditChain(
  tx: AppDbTransaction,
  tenantId: string
): Promise<AuditVerifyResult> {
  const rows = await tx
    .select()
    .from(auditLogs)
    .where(eq(auditLogs.tenantId, tenantId))
    .orderBy(asc(auditLogs.seq));

  let expectedPrevHash = GENESIS_HASH;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row) continue;

    const expectedSeq = i + 1;
    const rowSeq = Number(row.seq);
    if (rowSeq !== expectedSeq) {
      return {
        valid: false,
        totalEntries: rows.length,
        headHash: expectedPrevHash,
        brokenAtSeq: expectedSeq,
        expectedHash: expectedPrevHash,
        actualHash: row.entryHash,
      };
    }

    if (row.prevHash !== expectedPrevHash) {
      return {
        valid: false,
        totalEntries: rows.length,
        headHash: expectedPrevHash,
        brokenAtSeq: rowSeq,
        expectedHash: expectedPrevHash,
        actualHash: row.prevHash,
      };
    }

    const recomputed = computeAuditEntryHash({
      prevHash: row.prevHash,
      seq: rowSeq,
      tenantId: row.tenantId,
      actorId: row.actorId,
      action: row.action,
      targetType: row.targetType,
      targetId: row.targetId,
      metadata: row.metadata ?? {},
      createdAtIso: row.createdAt.toISOString(),
    });

    if (recomputed !== row.entryHash) {
      return {
        valid: false,
        totalEntries: rows.length,
        headHash: expectedPrevHash,
        brokenAtSeq: rowSeq,
        expectedHash: recomputed,
        actualHash: row.entryHash,
      };
    }

    expectedPrevHash = row.entryHash;
  }

  return {
    valid: true,
    totalEntries: rows.length,
    headHash: expectedPrevHash,
  };
}
