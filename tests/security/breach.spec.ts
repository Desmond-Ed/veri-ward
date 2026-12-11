import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { desc, eq } from "drizzle-orm";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import {
  auditLogs,
  closeAppDb,
  DEMO_PASSWORD,
  SEED_IDS,
  vendors,
  verifyAuditChain,
  withTenantContext,
} from "@veriward/db";
import { POST as loginHandler } from "../../apps/web/src/app/api/auth/login/route";
import { POST as vendorsPostHandler } from "../../apps/web/src/app/api/vendors/route";
import {
  DELETE as vendorDeleteHandler,
  GET as vendorGetHandler,
  PATCH as vendorPatchHandler,
} from "../../apps/web/src/app/api/vendors/[id]/route";
import { DELETE as controlDeleteHandler } from "../../apps/web/src/app/api/controls/[id]/route";
import { PATCH as memberPatchHandler } from "../../apps/web/src/app/api/members/[userId]/route";
import { POST as auditVerifyHandler } from "../../apps/web/src/app/api/audit/verify/route";
import { resetInMemoryRateLimiter } from "../../apps/web/src/lib/security/rate-limit";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

async function loginAndGetCookie(email: string): Promise<string> {
  resetInMemoryRateLimiter();
  const req = new Request("http://localhost:3000/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: DEMO_PASSWORD }),
  });
  const res = await loginHandler(req);
  expect(res.status).toBe(200);
  const setCookie = res.headers.get("set-cookie");
  expect(setCookie).toBeTruthy();
  const cookiePair = setCookie!.split(";")[0];
  expect(cookiePair).toContain("veriward_session=");
  return cookiePair!;
}

afterAll(async () => {
  await closeAppDb();
});

describe("VeriWard Adversarial Breach Suite (SEC-01..SEC-05)", () => {
  it("SEC-01: blocks Cross-Tenant IDOR on GET/PATCH/DELETE against Tenant B vendor", async () => {
    const tenantACookie = await loginAndGetCookie("owner@meridian.example");
    const targetVendorId = SEED_IDS.vendors.novaLab;

    // GET
    const getRes = await vendorGetHandler(
      new Request(`http://localhost:3000/api/vendors/${targetVendorId}`, {
        method: "GET",
        headers: { cookie: tenantACookie },
      }),
      { params: Promise.resolve({ id: targetVendorId }) }
    );
    expect([403, 404]).toContain(getRes.status);

    // PATCH
    const patchRes = await vendorPatchHandler(
      new Request(`http://localhost:3000/api/vendors/${targetVendorId}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          cookie: tenantACookie,
        },
        body: JSON.stringify({ name: "PWNED BY TENANT A" }),
      }),
      { params: Promise.resolve({ id: targetVendorId }) }
    );
    expect([403, 404]).toContain(patchRes.status);

    // DELETE
    const deleteRes = await vendorDeleteHandler(
      new Request(`http://localhost:3000/api/vendors/${targetVendorId}`, {
        method: "DELETE",
        headers: { cookie: tenantACookie },
      }),
      { params: Promise.resolve({ id: targetVendorId }) }
    );
    expect([403, 404]).toContain(deleteRes.status);

    // Verify Tenant B's vendor is completely untouched
    const tenantBVendors = await withTenantContext(
      {
        tenantId: SEED_IDS.tenants.harborview,
        userId: SEED_IDS.users.harborviewOwner,
      },
      (tx) => tx.select().from(vendors).where(eq(vendors.id, targetVendorId))
    );
    expect(tenantBVendors).toHaveLength(1);
    expect(tenantBVendors[0]?.name).toBe("NovaLab LIS");
  });

  it("SEC-02: fails closed with 0 rows on unscoped queries via DATABASE_APP_URL", async () => {
    const appUrl = process.env.DATABASE_APP_URL;
    expect(appUrl).toBeTruthy();

    const rawAppSql = postgres(appUrl as string, { max: 1 });
    try {
      const [vRows, cRows, aRows] = await Promise.all([
        rawAppSql`SELECT * FROM vendors`,
        rawAppSql`SELECT * FROM compliance_controls`,
        rawAppSql`SELECT * FROM audit_logs`,
      ]);
      expect(vRows).toHaveLength(0);
      expect(cRows).toHaveLength(0);
      expect(aRows).toHaveLength(0);
    } finally {
      await rawAppSql.end();
    }
  });

  it("SEC-03: blocks RBAC privilege escalations and appends AUTHZ_DENIED audit logs", async () => {
    const countDenied = async (): Promise<number> => {
      const rows = await withTenantContext(
        {
          tenantId: SEED_IDS.tenants.meridian,
          userId: SEED_IDS.users.meridianOwner,
        },
        (tx) =>
          tx
            .select()
            .from(auditLogs)
            .where(eq(auditLogs.action, "AUTHZ_DENIED"))
      );
      return rows.length;
    };

    const beforeCount = await countDenied();

    // 1. MEMBER attempts POST /api/vendors
    const memberCookie = await loginAndGetCookie("member@meridian.example");
    const memberRes = await vendorsPostHandler(
      new Request("http://localhost:3000/api/vendors", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: memberCookie,
        },
        body: JSON.stringify({
          name: "Unauthorized Vendor",
          category: "Shadow IT",
        }),
      })
    );
    expect(memberRes.status).toBe(403);

    // 2. AUDITOR attempts DELETE /api/controls/:id
    const auditorCookie = await loginAndGetCookie("auditor@meridian.example");
    const auditorRes = await controlDeleteHandler(
      new Request(
        `http://localhost:3000/api/controls/${SEED_IDS.controls.meridianHipaa}`,
        {
          method: "DELETE",
          headers: { cookie: auditorCookie },
        }
      ),
      { params: Promise.resolve({ id: SEED_IDS.controls.meridianHipaa }) }
    );
    expect(auditorRes.status).toBe(403);

    // 3. ADMIN attempts promoting self to OWNER
    const adminCookie = await loginAndGetCookie("admin@meridian.example");
    const adminRes = await memberPatchHandler(
      new Request(
        `http://localhost:3000/api/members/${SEED_IDS.users.meridianAdmin}`,
        {
          method: "PATCH",
          headers: {
            "content-type": "application/json",
            cookie: adminCookie,
          },
          body: JSON.stringify({ role: "OWNER" }),
        }
      ),
      { params: Promise.resolve({ userId: SEED_IDS.users.meridianAdmin }) }
    );
    expect(adminRes.status).toBe(403);

    const afterCount = await countDenied();
    expect(afterCount).toBe(beforeCount + 3);

    // Verify chain integrity still holds after AUTHZ_DENIED appends
    const latestLogs = await withTenantContext(
      {
        tenantId: SEED_IDS.tenants.meridian,
        userId: SEED_IDS.users.meridianOwner,
      },
      async (tx) => {
        const verified = await verifyAuditChain(tx, SEED_IDS.tenants.meridian);
        expect(verified.valid).toBe(true);
        return tx
          .select()
          .from(auditLogs)
          .orderBy(desc(auditLogs.seq))
          .limit(6);
      }
    );
    const recentDenied = latestLogs.filter((l) => l.action === "AUTHZ_DENIED");
    expect(recentDenied).toHaveLength(3);
  });

  it("SEC-04: detects 1-byte SQL tampering in audit_logs at seq = 2", async () => {
    const harborviewCookie = await loginAndGetCookie("owner@harborview.example");

    // 1. Verify initial chain is valid via API
    const initialRes = await auditVerifyHandler(
      new Request("http://localhost:3000/api/audit/verify", {
        method: "POST",
        headers: { cookie: harborviewCookie },
      })
    );
    expect(initialRes.status).toBe(200);
    const initialBody = (await initialRes.json()) as {
      valid: boolean;
      totalEntries: number;
    };
    expect(initialBody.valid).toBe(true);
    expect(initialBody.totalEntries).toBeGreaterThanOrEqual(3);

    // 2. Assert direct UPDATE as veriward_app fails
    const appSql = postgres(process.env.DATABASE_APP_URL as string, { max: 1 });
    try {
      await expect(
        appSql`UPDATE audit_logs SET action = 'FORGED' WHERE seq = 2`
      ).rejects.toThrow();
    } finally {
      await appSql.end();
    }

    // 3. Simulate privileged DB compromise via DATABASE_MIGRATOR_URL
    const migratorSql = postgres(process.env.DATABASE_MIGRATOR_URL as string, {
      max: 1,
    });
    let originalMetadata: Record<string, unknown> | null = null;
    try {
      const origRows = await migratorSql<{ metadata: Record<string, unknown> }[]>`
        SELECT metadata FROM audit_logs
        WHERE tenant_id = ${SEED_IDS.tenants.harborview} AND seq = 2
      `;
      originalMetadata = origRows[0]?.metadata ?? {};

      await migratorSql.begin(async (tx) => {
        await tx`ALTER TABLE audit_logs DISABLE TRIGGER trg_prevent_audit_mutation`;
        await tx`
          UPDATE audit_logs
          SET metadata = ${tx.json({ ...originalMetadata, code: "HIPAA-AU-02" } as postgres.JSONValue)}
          WHERE tenant_id = ${SEED_IDS.tenants.harborview} AND seq = 2
        `;
        await tx`ALTER TABLE audit_logs ENABLE TRIGGER trg_prevent_audit_mutation`;
      });

      // 4. Verify API & verifier detect exact tamper at seq = 2
      const tamperedRes = await auditVerifyHandler(
        new Request("http://localhost:3000/api/audit/verify", {
          method: "POST",
          headers: { cookie: harborviewCookie },
        })
      );
      expect(tamperedRes.status).toBe(200);
      const tamperedBody = (await tamperedRes.json()) as {
        valid: boolean;
        brokenAtSeq?: number;
      };
      expect(tamperedBody.valid).toBe(false);
      expect(tamperedBody.brokenAtSeq).toBe(2);
    } finally {
      // 5. Restore clean state
      if (originalMetadata !== null) {
        await migratorSql.begin(async (tx) => {
          await tx`ALTER TABLE audit_logs DISABLE TRIGGER trg_prevent_audit_mutation`;
          await tx`
            UPDATE audit_logs
            SET metadata = ${tx.json(originalMetadata as postgres.JSONValue)}
            WHERE tenant_id = ${SEED_IDS.tenants.harborview} AND seq = 2
          `;
          await tx`ALTER TABLE audit_logs ENABLE TRIGGER trg_prevent_audit_mutation`;
        });
      }
      await migratorSql.end();
    }
  });

  it("SEC-05: locks out auth brute-force on the 6th failed attempt with HTTP 429 and Retry-After", async () => {
    resetInMemoryRateLimiter();
    const targetEmail = "bruteforce.test@meridian.example";

    for (let attempt = 1; attempt <= 5; attempt++) {
      const res = await loginHandler(
        new Request("http://localhost:3000/api/auth/login", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-forwarded-for": "198.51.100.42",
          },
          body: JSON.stringify({
            email: targetEmail,
            password: "WrongPassword!999",
          }),
        })
      );
      expect(res.status).toBe(401);
    }

    const blockedRes = await loginHandler(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "198.51.100.42",
        },
        body: JSON.stringify({
          email: targetEmail,
          password: "WrongPassword!999",
        }),
      })
    );
    expect(blockedRes.status).toBe(429);
    const retryAfter = Number(blockedRes.headers.get("retry-after"));
    expect(Number.isFinite(retryAfter)).toBe(true);
    expect(retryAfter).toBeGreaterThan(0);
  });
});
