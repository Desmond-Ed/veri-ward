import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { eq } from "drizzle-orm";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import {
  appendAuditLog,
  auditLogs,
  closeAppDb,
  complianceControls,
  evidenceItems,
  getAppDb,
  SEED_IDS,
  vendors,
  verifyAuditChain,
  withTenantContext,
} from "./index";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

afterAll(async () => {
  await closeAppDb();
});

describe("FORCE RLS Fail-Closed & Tenant Isolation", () => {
  it("returns 0 rows on unscoped queries as veriward_app", async () => {
    const db = getAppDb();
    const [vRows, cRows, eRows, aRows] = await Promise.all([
      db.select().from(vendors),
      db.select().from(complianceControls),
      db.select().from(evidenceItems),
      db.select().from(auditLogs),
    ]);

    expect(vRows).toHaveLength(0);
    expect(cRows).toHaveLength(0);
    expect(eRows).toHaveLength(0);
    expect(aRows).toHaveLength(0);
  });

  it("isolates Tenant A and Tenant B rows inside withTenantContext", async () => {
    const meridianVendors = await withTenantContext(
      {
        tenantId: SEED_IDS.tenants.meridian,
        userId: SEED_IDS.users.meridianOwner,
      },
      (tx) => tx.select().from(vendors)
    );

    const harborviewVendors = await withTenantContext(
      {
        tenantId: SEED_IDS.tenants.harborview,
        userId: SEED_IDS.users.harborviewOwner,
      },
      (tx) => tx.select().from(vendors)
    );

    expect(meridianVendors.length).toBeGreaterThanOrEqual(2);
    expect(
      meridianVendors.every((v) => v.tenantId === SEED_IDS.tenants.meridian)
    ).toBe(true);

    expect(harborviewVendors.length).toBeGreaterThanOrEqual(2);
    expect(
      harborviewVendors.every((v) => v.tenantId === SEED_IDS.tenants.harborview)
    ).toBe(true);
  });

  it("rejects invalid UUIDs before opening a transaction", async () => {
    await expect(
      withTenantContext(
        { tenantId: "not-a-uuid", userId: SEED_IDS.users.meridianOwner },
        async () => "nope"
      )
    ).rejects.toThrow("Invalid UUID for tenantId");
  });
});

describe("SHA-256 Hash-Chained Audit Ledger", () => {
  it("verifies seeded hash chains for both tenants", async () => {
    const meridianRes = await withTenantContext(
      {
        tenantId: SEED_IDS.tenants.meridian,
        userId: SEED_IDS.users.meridianOwner,
      },
      (tx) => verifyAuditChain(tx, SEED_IDS.tenants.meridian)
    );
    expect(meridianRes.valid).toBe(true);
    expect(meridianRes.totalEntries).toBeGreaterThanOrEqual(5);

    const harborviewRes = await withTenantContext(
      {
        tenantId: SEED_IDS.tenants.harborview,
        userId: SEED_IDS.users.harborviewOwner,
      },
      (tx) => verifyAuditChain(tx, SEED_IDS.tenants.harborview)
    );
    expect(harborviewRes.valid).toBe(true);
    expect(harborviewRes.totalEntries).toBeGreaterThanOrEqual(3);
  });

  it("serializes concurrent writes with pg_advisory_xact_lock and keeps chain valid", async () => {
    const writes = await Promise.all(
      [1, 2, 3, 4].map((idx) =>
        withTenantContext(
          {
            tenantId: SEED_IDS.tenants.harborview,
            userId: SEED_IDS.users.harborviewOwner,
          },
          (tx) =>
            appendAuditLog(tx, {
              tenantId: SEED_IDS.tenants.harborview,
              actorId: SEED_IDS.users.harborviewOwner,
              action: "CONCURRENT_TEST_EVENT",
              targetType: "test",
              targetId: `concurrent-${idx}`,
              metadata: { idx },
            })
        )
      )
    );

    const seqs = writes.map((w) => Number(w.seq)).sort((a, b) => a - b);
    expect(new Set(seqs).size).toBe(4);

    const verified = await withTenantContext(
      {
        tenantId: SEED_IDS.tenants.harborview,
        userId: SEED_IDS.users.harborviewOwner,
      },
      (tx) => verifyAuditChain(tx, SEED_IDS.tenants.harborview)
    );
    expect(verified.valid).toBe(true);

    // Clean up test rows via migrator (temporarily disabling trigger)
    const migratorUrl = process.env.DATABASE_MIGRATOR_URL;
    if (migratorUrl) {
      const mSql = postgres(migratorUrl, { max: 1 });
      try {
        await mSql.begin(async (tx) => {
          await tx`ALTER TABLE audit_logs DISABLE TRIGGER trg_prevent_audit_mutation`;
          await tx`DELETE FROM audit_logs WHERE tenant_id = ${SEED_IDS.tenants.harborview} AND action = 'CONCURRENT_TEST_EVENT'`;
          await tx`ALTER TABLE audit_logs ENABLE TRIGGER trg_prevent_audit_mutation`;
        });
      } finally {
        await mSql.end();
      }
    }
  });

  it("blocks UPDATE on audit_logs as veriward_app", async () => {
    await expect(
      withTenantContext(
        {
          tenantId: SEED_IDS.tenants.meridian,
          userId: SEED_IDS.users.meridianOwner,
        },
        (tx) =>
          tx
            .update(auditLogs)
            .set({ action: "TAMPERED" })
            .where(eq(auditLogs.seq, 1))
      )
    ).rejects.toThrow();
  });
});
