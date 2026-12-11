import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import postgres from "postgres";
import { describe, expect, it } from "vitest";
import { canonicalJson, computeAuditEntryHash, GENESIS_HASH } from "./index";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

describe("Audit canonical hashing", () => {
  it("produces identical hashes regardless of metadata key order", () => {
    const base = {
      prevHash: GENESIS_HASH,
      seq: 1,
      tenantId: "11111111-1111-4111-8111-111111111111",
      actorId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
      action: "VENDOR_CREATED",
      targetType: "vendor",
      targetId: "33333333-3333-4333-8333-333333333331",
      createdAtIso: "2026-12-01T10:00:00.000Z",
    };

    const h1 = computeAuditEntryHash({
      ...base,
      metadata: { b: 2, a: { y: true, x: "ok" } },
    });
    const h2 = computeAuditEntryHash({
      ...base,
      metadata: { a: { x: "ok", y: true }, b: 2 },
    });

    expect(canonicalJson({ z: 1, a: 2 })).toBe('{"a":2,"z":1}');
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);
  });
});

describe("PostgreSQL RLS & Role Invariants", () => {
  it("verifies veriward_app has rolbypassrls = false and FORCE RLS is active on all tenant tables", async () => {
    const migratorUrl = process.env.DATABASE_MIGRATOR_URL;
    expect(migratorUrl).toBeTruthy();

    const sql = postgres(migratorUrl as string, { max: 1 });
    try {
      const roles = await sql<
        { rolname: string; rolsuper: boolean; rolbypassrls: boolean }[]
      >`
        SELECT rolname, rolsuper, rolbypassrls
        FROM pg_roles
        WHERE rolname = 'veriward_app'
      `;
      expect(roles[0]).toEqual({
        rolname: "veriward_app",
        rolsuper: false,
        rolbypassrls: false,
      });

      const rlsTables = await sql<
        { relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }[]
      >`
        SELECT relname, relrowsecurity, relforcerowsecurity
        FROM pg_class
        WHERE relname IN (
          'organizations',
          'organization_members',
          'vendors',
          'compliance_controls',
          'evidence_items',
          'audit_logs'
        )
        ORDER BY relname
      `;
      expect(rlsTables).toHaveLength(6);
      for (const tbl of rlsTables) {
        expect(tbl.relrowsecurity).toBe(true);
        expect(tbl.relforcerowsecurity).toBe(true);
      }
    } finally {
      await sql.end();
    }
  });
});
