import { scryptSync } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import postgres from "postgres";
import { computeAuditEntryHash, GENESIS_HASH } from "./index";
import { DEMO_PASSWORD, SEED_IDS } from "./constants";

export { DEMO_PASSWORD, SEED_IDS };

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");

dotenv.config({ path: path.join(repoRoot, ".env") });

function hashDemoPassword(email: string, password: string): string {
  const salt = Buffer.from(`veriward-seed-salt:${email}`, "utf8").toString(
    "hex"
  );
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

interface SeedAuditSpec {
  tenantId: string;
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata: Record<string, unknown>;
  createdAtIso: string;
}

async function seedTenantAuditLogs(
  sql: postgres.Sql,
  tenantId: string,
  entries: SeedAuditSpec[]
): Promise<void> {
  const existing = await sql<{ count: string }[]>`
    SELECT COUNT(*)::text AS count FROM audit_logs WHERE tenant_id = ${tenantId}
  `;
  if (Number(existing[0]?.count ?? "0") > 0) {
    return;
  }

  let prevHash = GENESIS_HASH;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (!entry) continue;
    const seq = i + 1;
    const entryHash = computeAuditEntryHash({
      prevHash,
      seq,
      tenantId: entry.tenantId,
      actorId: entry.actorId,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      metadata: entry.metadata,
      createdAtIso: entry.createdAtIso,
    });

    await sql`
      INSERT INTO audit_logs (
        tenant_id, seq, actor_id, action, target_type, target_id,
        metadata, prev_hash, entry_hash, created_at
      )
      VALUES (
        ${entry.tenantId}, ${seq}, ${entry.actorId}, ${entry.action},
        ${entry.targetType}, ${entry.targetId},
        ${sql.json(entry.metadata as postgres.JSONValue)},
        ${prevHash}, ${entryHash}, ${entry.createdAtIso}
      )
      ON CONFLICT (tenant_id, seq) DO NOTHING
    `;
    prevHash = entryHash;
  }
}

export async function runSeed(): Promise<void> {
  const migratorUrl = process.env.DATABASE_MIGRATOR_URL;
  if (!migratorUrl) {
    throw new Error("DATABASE_MIGRATOR_URL is required to run seed");
  }

  const sql = postgres(migratorUrl, { max: 1 });

  try {
    // 1. Organizations
    await sql`
      INSERT INTO organizations (id, slug, name) VALUES
        (${SEED_IDS.tenants.meridian}, 'meridian-dental', 'Meridian Dental Group'),
        (${SEED_IDS.tenants.harborview}, 'harborview-dx', 'Harborview Diagnostics')
      ON CONFLICT (id) DO NOTHING
    `;

    // 2. Users (100% synthetic)
    const users = [
      {
        id: SEED_IDS.users.meridianOwner,
        email: "owner@meridian.example",
        name: "Dr. Elena Vance (Owner)",
      },
      {
        id: SEED_IDS.users.meridianAdmin,
        email: "admin@meridian.example",
        name: "Marcus Chen (Admin)",
      },
      {
        id: SEED_IDS.users.meridianAuditor,
        email: "auditor@meridian.example",
        name: "Priya Nair (Auditor)",
      },
      {
        id: SEED_IDS.users.meridianMember,
        email: "member@meridian.example",
        name: "Jordan Brooks (Member)",
      },
      {
        id: SEED_IDS.users.harborviewOwner,
        email: "owner@harborview.example",
        name: "Dr. Samuel Okafor (Owner)",
      },
      {
        id: SEED_IDS.users.harborviewMember,
        email: "member@harborview.example",
        name: "Hannah Lin (Member)",
      },
    ];

    for (const u of users) {
      const passwordHash = hashDemoPassword(u.email, DEMO_PASSWORD);
      await sql`
        INSERT INTO users (id, email, name, password_hash, email_verified)
        VALUES (${u.id}, ${u.email}, ${u.name}, ${passwordHash}, true)
        ON CONFLICT (id) DO NOTHING
      `;
    }

    // 3. Organization Memberships
    await sql`
      INSERT INTO organization_members (tenant_id, user_id, role) VALUES
        (${SEED_IDS.tenants.meridian}, ${SEED_IDS.users.meridianOwner}, 'OWNER'),
        (${SEED_IDS.tenants.meridian}, ${SEED_IDS.users.meridianAdmin}, 'ADMIN'),
        (${SEED_IDS.tenants.meridian}, ${SEED_IDS.users.meridianAuditor}, 'AUDITOR'),
        (${SEED_IDS.tenants.meridian}, ${SEED_IDS.users.meridianMember}, 'MEMBER'),
        (${SEED_IDS.tenants.harborview}, ${SEED_IDS.users.harborviewOwner}, 'OWNER'),
        (${SEED_IDS.tenants.harborview}, ${SEED_IDS.users.harborviewMember}, 'MEMBER')
      ON CONFLICT (tenant_id, user_id) DO NOTHING
    `;

    // 4. Vendors
    await sql`
      INSERT INTO vendors (
        id, tenant_id, name, category, risk_tier, status, baa_signed, next_review_date, created_by
      ) VALUES
        (
          ${SEED_IDS.vendors.clearScan}, ${SEED_IDS.tenants.meridian},
          'ClearScan Imaging Cloud', 'Dental Radiology Cloud', 'HIGH', 'ACTIVE',
          true, '2027-03-15', ${SEED_IDS.users.meridianOwner}
        ),
        (
          ${SEED_IDS.vendors.apexBilling}, ${SEED_IDS.tenants.meridian},
          'Apex Billing Systems', 'Revenue Cycle Management', 'CRITICAL', 'UNDER_REVIEW',
          false, '2026-12-30', ${SEED_IDS.users.meridianAdmin}
        ),
        (
          ${SEED_IDS.vendors.novaLab}, ${SEED_IDS.tenants.harborview},
          'NovaLab LIS', 'Laboratory Information System', 'CRITICAL', 'ACTIVE',
          true, '2027-02-01', ${SEED_IDS.users.harborviewOwner}
        ),
        (
          ${SEED_IDS.vendors.pulseSms}, ${SEED_IDS.tenants.harborview},
          'PulseSMS Notify', 'Appointment Reminders', 'MEDIUM', 'UNDER_REVIEW',
          false, '2027-01-20', ${SEED_IDS.users.harborviewOwner}
        )
      ON CONFLICT (id) DO NOTHING
    `;

    // 5. Compliance Controls
    await sql`
      INSERT INTO compliance_controls (
        id, tenant_id, vendor_id, code, title, framework, status, owner_user_id, due_date
      ) VALUES
        (
          ${SEED_IDS.controls.meridianHipaa}, ${SEED_IDS.tenants.meridian}, ${SEED_IDS.vendors.clearScan},
          'HIPAA-AC-01', 'Role-Based Access & MFA Enforcement', 'HIPAA-SYNTH', 'COMPLIANT',
          ${SEED_IDS.users.meridianAdmin}, '2027-01-15'
        ),
        (
          ${SEED_IDS.controls.meridianSoc2}, ${SEED_IDS.tenants.meridian}, ${SEED_IDS.vendors.clearScan},
          'SOC2-CC6-01', 'Encryption in Transit & At Rest Verification', 'SOC2-CC6', 'IN_PROGRESS',
          ${SEED_IDS.users.meridianAdmin}, '2027-01-31'
        ),
        (
          ${SEED_IDS.controls.meridianBaa}, ${SEED_IDS.tenants.meridian}, ${SEED_IDS.vendors.apexBilling},
          'VENDOR-BAA-02', 'Executed Business Associate Agreement on File', 'HIPAA-SYNTH', 'NON_COMPLIANT',
          ${SEED_IDS.users.meridianOwner}, '2026-12-20'
        ),
        (
          ${SEED_IDS.controls.harborviewHipaa}, ${SEED_IDS.tenants.harborview}, ${SEED_IDS.vendors.novaLab},
          'HIPAA-AU-01', 'Tamper-Evident Audit Logging Active', 'HIPAA-SYNTH', 'COMPLIANT',
          ${SEED_IDS.users.harborviewOwner}, '2027-02-15'
        ),
        (
          ${SEED_IDS.controls.harborviewSoc2}, ${SEED_IDS.tenants.harborview}, ${SEED_IDS.vendors.pulseSms},
          'SOC2-CC7-02', 'Vendor Incident Notification SLA Verified', 'SOC2-CC7', 'NOT_STARTED',
          ${SEED_IDS.users.harborviewOwner}, '2027-03-01'
        )
      ON CONFLICT (id) DO NOTHING
    `;

    // 6. Evidence Items
    await sql`
      INSERT INTO evidence_items (
        id, tenant_id, control_id, title, summary, artifact_url, status, submitted_by, reviewed_by
      ) VALUES
        (
          ${SEED_IDS.evidence.meridianEv1}, ${SEED_IDS.tenants.meridian}, ${SEED_IDS.controls.meridianHipaa},
          'ClearScan SSO & MFA Attestation 2026',
          'Synthetic verification report confirming SAML SSO and mandatory MFA for all clinic operators.',
          'https://evidence.meridian.example/clearscan-mfa-2026.pdf',
          'APPROVED', ${SEED_IDS.users.meridianMember}, ${SEED_IDS.users.meridianAdmin}
        ),
        (
          ${SEED_IDS.evidence.meridianEv2}, ${SEED_IDS.tenants.meridian}, ${SEED_IDS.controls.meridianSoc2},
          'TLS 1.3 & KMS Key Rotation Snapshot',
          'Synthetic configuration export showing automated 90-day KMS key rotation.',
          'https://evidence.meridian.example/kms-rotation-2026.pdf',
          'PENDING', ${SEED_IDS.users.meridianMember}, NULL
        ),
        (
          ${SEED_IDS.evidence.harborviewEv1}, ${SEED_IDS.tenants.harborview}, ${SEED_IDS.controls.harborviewHipaa},
          'NovaLab Audit Export Verification',
          'Synthetic checksum validation of immutable audit trail archive.',
          'https://evidence.harborview.example/novalab-audit-2026.pdf',
          'APPROVED', ${SEED_IDS.users.harborviewMember}, ${SEED_IDS.users.harborviewOwner}
        )
      ON CONFLICT (id) DO NOTHING
    `;

    // 7. Cryptographically Chained Audit Logs (Meridian: seq 1..5, Harborview: seq 1..3)
    await seedTenantAuditLogs(sql, SEED_IDS.tenants.meridian, [
      {
        tenantId: SEED_IDS.tenants.meridian,
        actorId: SEED_IDS.users.meridianOwner,
        action: "VENDOR_CREATED",
        targetType: "vendor",
        targetId: SEED_IDS.vendors.clearScan,
        metadata: { name: "ClearScan Imaging Cloud", riskTier: "HIGH" },
        createdAtIso: "2026-12-01T10:00:00.000Z",
      },
      {
        tenantId: SEED_IDS.tenants.meridian,
        actorId: SEED_IDS.users.meridianAdmin,
        action: "VENDOR_CREATED",
        targetType: "vendor",
        targetId: SEED_IDS.vendors.apexBilling,
        metadata: { name: "Apex Billing Systems", riskTier: "CRITICAL" },
        createdAtIso: "2026-12-01T10:05:00.000Z",
      },
      {
        tenantId: SEED_IDS.tenants.meridian,
        actorId: SEED_IDS.users.meridianAdmin,
        action: "CONTROL_CREATED",
        targetType: "control",
        targetId: SEED_IDS.controls.meridianHipaa,
        metadata: { code: "HIPAA-AC-01", framework: "HIPAA-SYNTH" },
        createdAtIso: "2026-12-01T10:10:00.000Z",
      },
      {
        tenantId: SEED_IDS.tenants.meridian,
        actorId: SEED_IDS.users.meridianMember,
        action: "EVIDENCE_SUBMITTED",
        targetType: "evidence",
        targetId: SEED_IDS.evidence.meridianEv1,
        metadata: { controlId: SEED_IDS.controls.meridianHipaa },
        createdAtIso: "2026-12-01T10:15:00.000Z",
      },
      {
        tenantId: SEED_IDS.tenants.meridian,
        actorId: SEED_IDS.users.meridianAdmin,
        action: "EVIDENCE_REVIEWED",
        targetType: "evidence",
        targetId: SEED_IDS.evidence.meridianEv1,
        metadata: { status: "APPROVED" },
        createdAtIso: "2026-12-01T10:20:00.000Z",
      },
    ]);

    await seedTenantAuditLogs(sql, SEED_IDS.tenants.harborview, [
      {
        tenantId: SEED_IDS.tenants.harborview,
        actorId: SEED_IDS.users.harborviewOwner,
        action: "VENDOR_CREATED",
        targetType: "vendor",
        targetId: SEED_IDS.vendors.novaLab,
        metadata: { name: "NovaLab LIS", riskTier: "CRITICAL" },
        createdAtIso: "2026-12-02T09:00:00.000Z",
      },
      {
        tenantId: SEED_IDS.tenants.harborview,
        actorId: SEED_IDS.users.harborviewOwner,
        action: "CONTROL_CREATED",
        targetType: "control",
        targetId: SEED_IDS.controls.harborviewHipaa,
        metadata: { code: "HIPAA-AU-01", framework: "HIPAA-SYNTH" },
        createdAtIso: "2026-12-02T09:10:00.000Z",
      },
      {
        tenantId: SEED_IDS.tenants.harborview,
        actorId: SEED_IDS.users.harborviewMember,
        action: "EVIDENCE_SUBMITTED",
        targetType: "evidence",
        targetId: SEED_IDS.evidence.harborviewEv1,
        metadata: { controlId: SEED_IDS.controls.harborviewHipaa },
        createdAtIso: "2026-12-02T09:15:00.000Z",
      },
    ]);

    console.log(
      "[seed] seeded Meridian Dental Group (2 vendors, 3 controls, 5 audit logs) and Harborview Diagnostics (2 vendors, 2 controls, 3 audit logs)"
    );
  } finally {
    await sql.end();
  }
}

const isDirectRun =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  runSeed().catch((err: unknown) => {
    console.error("[seed] failed:", err);
    process.exit(1);
  });
}
