# Milestone 1 Core Specification — VeriWard v1.0

## 1. Objective
Scaffold the VeriWard pnpm monorepo (`apps/web`, `packages/db`, `packages/rbac`, `tests/security`), provision a local Postgres 16 + Redis Docker sandbox, freeze the PostgreSQL `FORCE ROW LEVEL SECURITY` schema and SHA-256 audit-chain contracts, and establish a passing Vitest + typecheck baseline so Milestone 2 subagents can implement database isolation and auth/RBAC in parallel.

## 2. Monorepo Layout & Tooling
- **Package Manager:** `pnpm` (`pnpm-workspace.yaml`: `apps/*`, `packages/*`)
- **Node & TypeScript:** Node 22 LTS, TypeScript 5.7+ (`tsconfig.base.json`: `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: false`, `moduleResolution: "Bundler"`)
- **Workspaces:**
  - `packages/rbac` (`@veriward/rbac`): Pure TypeScript RBAC matrix, anti-escalation guards, and Zod domain schemas (zero DB or Next.js imports).
  - `packages/db` (`@veriward/db`): Drizzle ORM (`drizzle-orm`, `postgres` / `@neondatabase/serverless`), SQL RLS migrations, `withTenantContext()`, SHA-256 audit logger & verifier, and synthetic seed script.
  - `apps/web` (`@veriward/web`): Next.js 15+ App Router, Tailwind CSS, Better Auth, `@upstash/redis`, OWASP CSP middleware, API routes, and Compliance UI.
  - `tests/security/`: Adversarial Vitest integration suite (`SEC-01`..`SEC-05`).
- **Local Sandbox (`docker-compose.yml`):**
  - `postgres:16-alpine` exposed on `localhost:5433` (avoids host 5432 conflicts) with DB `veriward` and migrator user `veriward_migrator`.
  - `redis:7-alpine` exposed on `localhost:6380` (optional local fallback; Upstash HTTP mock supported in tests).

## 3. Environment Variables (`.env.example`)
```env
# Database Roles (STRICT SEPARATION)
# Used ONLY by migrations, seed scripts, and SEC-04 tamper test harness
DATABASE_MIGRATOR_URL="postgresql://veriward_migrator:veriward_migrator_dev@localhost:5433/veriward"
# Used EXCLUSIVELY by apps/web runtime (NOSUPERUSER, NOBYPASSRLS)
DATABASE_APP_URL="postgresql://veriward_app:veriward_app_dev@localhost:5433/veriward"

# Auth
BETTER_AUTH_SECRET="replace-with-32-byte-hex-secret"
BETTER_AUTH_URL="http://localhost:3000"
NEXT_PUBLIC_APP_URL="http://localhost:3000"

# Upstash Redis (leave blank in local/CI to use deterministic in-memory sliding-window adapter)
UPSTASH_REDIS_REST_URL=""
UPSTASH_REDIS_REST_TOKEN=""

# Demo Mode (enables synthetic seeded clinic login buttons on /login)
VERIWARD_DEMO_MODE="true"
```

## 4. PostgreSQL Role Split, Core Schema & FORCE RLS (`packages/db/migrations/0001_rls_core.sql`)
> **Neon Production Note:** On Neon Free, create the `veriward_app` role once in the Neon SQL Editor with a strong password before running migrations; the `DO $$` block below safely creates the local dev role only if absent.

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Least-Privilege Application Role (idempotent for local Docker / CI)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'veriward_app') THEN
    CREATE ROLE veriward_app LOGIN PASSWORD 'veriward_app_dev' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO veriward_app;

-- 2. Enums
CREATE TYPE member_role AS ENUM ('OWNER', 'ADMIN', 'AUDITOR', 'MEMBER');
CREATE TYPE vendor_risk_tier AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
CREATE TYPE vendor_status AS ENUM ('ACTIVE', 'UNDER_REVIEW', 'SUSPENDED');
CREATE TYPE control_status AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'COMPLIANT', 'NON_COMPLIANT');
CREATE TYPE evidence_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- 3. Core Identity & Tenant Tables
CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  email_verified BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE organization_members (
  tenant_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role member_role NOT NULL DEFAULT 'MEMBER',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, user_id)
);

CREATE INDEX idx_org_members_user_id ON organization_members (user_id);

-- 4. Compliance Domain Tables (Strictly Tenant-Scoped)
CREATE TABLE vendors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  risk_tier vendor_risk_tier NOT NULL DEFAULT 'MEDIUM',
  status vendor_status NOT NULL DEFAULT 'UNDER_REVIEW',
  baa_signed BOOLEAN NOT NULL DEFAULT false,
  next_review_date DATE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_vendors_tenant_created ON vendors (tenant_id, created_at DESC);

CREATE TABLE compliance_controls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  vendor_id UUID REFERENCES vendors(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  framework TEXT NOT NULL, -- e.g., 'HIPAA-SYNTH', 'SOC2-CC6', 'ISO27001'
  status control_status NOT NULL DEFAULT 'NOT_STARTED',
  owner_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  due_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE INDEX idx_controls_tenant_status ON compliance_controls (tenant_id, status);

CREATE TABLE evidence_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  control_id UUID NOT NULL REFERENCES compliance_controls(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  artifact_url TEXT,
  status evidence_status NOT NULL DEFAULT 'PENDING',
  submitted_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_evidence_tenant_control ON evidence_items (tenant_id, control_id);

-- 5. Append-Only Cryptographically Chained Audit Ledger
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  seq BIGINT NOT NULL,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,        -- e.g., 'VENDOR_CREATED', 'ROLE_UPDATED', 'AUTHZ_DENIED'
  target_type TEXT NOT NULL,   -- e.g., 'vendor', 'control', 'evidence', 'member'
  target_id TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  prev_hash CHAR(64) NOT NULL,
  entry_hash CHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, seq)
);

CREATE INDEX idx_audit_logs_tenant_seq ON audit_logs (tenant_id, seq DESC);

-- Prevent ANY update or delete on audit_logs even from elevated roles
CREATE OR REPLACE FUNCTION prevent_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only; % is prohibited', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_prevent_audit_mutation
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_mutation();

-- 6. Explicit Least-Privilege Grants for veriward_app
GRANT SELECT, INSERT, UPDATE, DELETE ON
  organizations, users, organization_members, vendors, compliance_controls, evidence_items
  TO veriward_app;

GRANT SELECT, INSERT ON audit_logs TO veriward_app;
REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM veriward_app;

-- 7. Helper Functions for Fail-Closed Session Context
CREATE OR REPLACE FUNCTION current_tenant_uuid() RETURNS UUID AS $$
  SELECT NULLIF(current_setting('app.current_tenant_id', true), '')::uuid;
$$ LANGUAGE SQL STABLE;

CREATE OR REPLACE FUNCTION current_user_uuid() RETURNS UUID AS $$
  SELECT NULLIF(current_setting('app.current_user_id', true), '')::uuid;
$$ LANGUAGE SQL STABLE;

-- 8. Enable & FORCE Row-Level Security on All Tenant-Scoped Tables
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations FORCE ROW LEVEL SECURITY;

CREATE POLICY org_select_member_or_active ON organizations
  FOR SELECT TO veriward_app
  USING (
    id = current_tenant_uuid()
    OR EXISTS (
      SELECT 1 FROM organization_members m
      WHERE m.tenant_id = organizations.id
        AND m.user_id = current_user_uuid()
    )
  );

CREATE POLICY org_insert_authenticated ON organizations
  FOR INSERT TO veriward_app
  WITH CHECK (current_user_uuid() IS NOT NULL);

CREATE POLICY org_modify_active_tenant ON organizations
  FOR UPDATE TO veriward_app
  USING (id = current_tenant_uuid())
  WITH CHECK (id = current_tenant_uuid());

CREATE POLICY org_delete_active_tenant ON organizations
  FOR DELETE TO veriward_app
  USING (id = current_tenant_uuid());

ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members FORCE ROW LEVEL SECURITY;

CREATE POLICY members_select_self_or_tenant ON organization_members
  FOR SELECT TO veriward_app
  USING (
    user_id = current_user_uuid()
    OR tenant_id = current_tenant_uuid()
  );

CREATE POLICY members_mutate_tenant ON organization_members
  FOR ALL TO veriward_app
  USING (tenant_id = current_tenant_uuid())
  WITH CHECK (tenant_id = current_tenant_uuid());

-- Strict Single-Tenant Policies (Fail-Closed: 0 rows when app.current_tenant_id is unset)
ALTER TABLE vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendors FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_vendors ON vendors
  FOR ALL TO veriward_app
  USING (tenant_id = current_tenant_uuid())
  WITH CHECK (tenant_id = current_tenant_uuid());

ALTER TABLE compliance_controls ENABLE ROW LEVEL SECURITY;
ALTER TABLE compliance_controls FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_controls ON compliance_controls
  FOR ALL TO veriward_app
  USING (tenant_id = current_tenant_uuid())
  WITH CHECK (tenant_id = current_tenant_uuid());

ALTER TABLE evidence_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE evidence_items FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_evidence ON evidence_items
  FOR ALL TO veriward_app
  USING (tenant_id = current_tenant_uuid())
  WITH CHECK (tenant_id = current_tenant_uuid());

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_audit_select ON audit_logs
  FOR SELECT TO veriward_app
  USING (tenant_id = current_tenant_uuid());

CREATE POLICY tenant_isolation_audit_insert ON audit_logs
  FOR INSERT TO veriward_app
  WITH CHECK (tenant_id = current_tenant_uuid());
```

## 5. Tenant Context & Cryptographic Audit Contracts (`packages/db`)

### A. Transaction-Scoped Context Wrapper (`packages/db/src/tenant-context.ts`)
```ts
export interface TenantContext {
  tenantId: string; // UUIDv4
  userId: string;   // UUIDv4
}

export async function withTenantContext<T>(
  ctx: TenantContext,
  fn: (tx: AppDbTransaction) => Promise<T>
): Promise<T>;
```

Mandatory Implementation Rules:
- Validate `ctx.tenantId` and `ctx.userId` against a strict UUID regex before opening the transaction.
- Execute `SELECT set_config('app.current_tenant_id', ${ctx.tenantId}, true)` and `SELECT set_config('app.current_user_id', ${ctx.userId}, true)` as the very first statements inside the transaction.
- Never catch-and-swallow errors inside the wrapper; allow Postgres to roll back cleanly so partial state or missing audit records can never commit.

### B. Deterministic SHA-256 Hash Chain (`packages/db/src/audit.ts`)
```ts
export const GENESIS_HASH = "0".repeat(64);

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
```

Canonical Hash Algorithm:
1. Acquire per-tenant transaction lock: `SELECT pg_advisory_xact_lock(hashtextextended(${tenantId}, 0));`
2. Read the latest row for `tenant_id` ordered by `seq DESC LIMIT 1`. Set `nextSeq = (latest?.seq ?? 0) + 1` and `prevHash = latest?.entryHash ?? GENESIS_HASH`.
3. Freeze `createdAtIso = new Date().toISOString()` in application code and store that exact timestamp in `created_at` (so Postgres timestamp formatting differences can never break hash verification; normalize returned `Date` via `.toISOString()` on verify).
4. Canonicalize `metadata` by recursively sorting all object keys alphabetically before `JSON.stringify`.
5. Compute:
```ts
const payload = [
  prevHash,
  String(nextSeq),
  tenantId,
  actorId ?? "SYSTEM",
  action,
  targetType,
  targetId,
  canonicalJson(metadata),
  createdAtIso,
].join("|");
const entryHash = createHash("sha256").update(payload, "utf8").digest("hex");
```

## 6. RBAC Policy Matrix & Zod Schemas (`packages/rbac`)
```ts
export const ROLES = ["OWNER", "ADMIN", "AUDITOR", "MEMBER"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  "org:delete",
  "org:transfer",
  "members:read",
  "members:manage",
  "vendors:read",
  "vendors:write",
  "controls:read",
  "controls:write",
  "evidence:read",
  "evidence:submit",
  "evidence:review",
  "audit:read",
  "audit:verify",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  OWNER: new Set(PERMISSIONS),
  ADMIN: new Set([
    "members:read",
    "members:manage",
    "vendors:read",
    "vendors:write",
    "controls:read",
    "controls:write",
    "evidence:read",
    "evidence:submit",
    "evidence:review",
    "audit:read",
    "audit:verify",
  ]),
  AUDITOR: new Set([
    "members:read",
    "vendors:read",
    "controls:read",
    "evidence:read",
    "audit:read",
    "audit:verify",
  ]),
  MEMBER: new Set([
    "vendors:read",
    "controls:read",
    "evidence:read",
    "evidence:submit",
  ]),
};
```

Anti-Escalation Guard (`canChangeMemberRole(actorRole, targetCurrentRole, targetNewRole)`):
- Only `OWNER` may assign `OWNER` or modify/remove an existing `OWNER`.
- `ADMIN` may only assign/modify between `ADMIN`, `AUDITOR`, and `MEMBER`.
- No user may demote the last remaining `OWNER` of an organization.

## 7. OWASP Security Headers & Auth Rate-Limit Contract (`apps/web`)
- **CSP (`proxy.ts` / `middleware.ts`):** Generate a 16-byte random base64 nonce per request via `crypto.randomUUID()` / `crypto.getRandomValues`. Send:
  - `Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-{nonce}' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'`
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` (in production)
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
- **Auth Brute-Force Limiter (Upstash Redis sliding window):**
  - `rl:auth:ip:{ip}`: max 20 attempts per 15 min
  - `rl:auth:email:{sha256(normalizedEmail)}`: max 5 failed attempts per 15 min
  - On breach: return HTTP `429` with `Retry-After` header (seconds remaining).

## 8. Adversarial Breach Test IDs (`tests/security/breach.spec.ts` — Built in M3)
- `SEC-01` Cross-Tenant IDOR: Tenant A `OWNER` attempts `GET`/`PATCH`/`DELETE` on Tenant B's vendor UUID -> asserts HTTP `403`/`404` and zero Tenant B data returned.
- `SEC-02` Unscoped RLS Fail-Closed: Direct `SELECT * FROM vendors` as `veriward_app` without `SET LOCAL` -> asserts 0 rows returned despite seeded data in 2 tenants.
- `SEC-03` RBAC Escalation: `MEMBER` attempts `POST /api/vendors`; `AUDITOR` attempts `DELETE /api/controls/:id`; `ADMIN` attempts promoting self to `OWNER` -> asserts HTTP `403` and `AUTHZ_DENIED` entry appended to `audit_logs`.
- `SEC-04` Cryptographic Audit Tamper Detection: Using `DATABASE_MIGRATOR_URL`, temporarily disable `trg_prevent_audit_mutation`, alter 1 byte in `audit_logs.metadata` at `seq = 2`, re-enable trigger, and call `verifyAuditChain()` / `/api/audit/verify` -> asserts `{ valid: false, brokenAtSeq: 2 }`.
- `SEC-05` Auth Brute-Force Lockout: 6 rapid failed login attempts for the same email -> asserts 6th returns HTTP `429` with numeric `Retry-After` header.

## 9. Milestone 1 Acceptance Criteria (Done Definition)
- `pnpm install` resolves cleanly across all workspaces.
- `docker compose up -d` starts Postgres 16 (`localhost:5433`) cleanly.
- `packages/db/migrations/0001_rls_core.sql` applies cleanly against Postgres with zero errors and verifies `veriward_app` has `rolbypassrls = false`.
- `packages/rbac` builds and passes unit tests covering all 4 roles and anti-escalation edge cases.
- `apps/web` starts and serves `GET /api/health` returning `{ status: "ok", version: "1.0.0" }`.
- `pnpm typecheck && pnpm test` exits 0.
