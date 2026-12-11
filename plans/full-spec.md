# VeriWard v1.0 — Full Master Specification (Milestones 1–4)

> **Purpose:** Single source of truth for building **VeriWard** (`veri-ward`), a security-first, multi-tenant SaaS boilerplate and RBAC compliance engine (reference app: **Clinic & Vendor Compliance Tracker**), on **$0 / no-credit-card infrastructure** using Google Antigravity.

---

## 1. Architecture & Verified $0 Stack

| Layer | Technology | Free Tier / Verification |
| :--- | :--- | :--- |
| **Full-Stack App** | Next.js 15+ (App Router, TS strict), Tailwind CSS, Zod | Vercel Hobby ($0, 100 GB bandwidth/mo) |
| **Database & Isolation** | PostgreSQL 16 (`FORCE ROW LEVEL SECURITY`) + Drizzle ORM | Neon Free ($0, 1 GB storage, 100 CU-hrs/mo) / Local Docker Postgres 16 |
| **Authentication** | Self-hosted Better Auth (HTTP-only cookies, CSRF origin checks, Argon2/scrypt) | $0 (runs inside Next.js against Postgres; zero email-sender bottlenecks) |
| **Rate Limiting** | Upstash Redis (`@upstash/redis`) sliding-window limiter + deterministic in-memory dev/CI adapter | Upstash Free ($0, 500K commands/mo) |
| **DevSecOps & CI** | GitHub Actions (public repo), Vitest, CodeQL, Semgrep CE, Gitleaks, Dependabot | $0 on public GitHub repositories |

### Hard Security Invariants (Non-Negotiable)

1. **Strict DB Role Split:** `DATABASE_MIGRATOR_URL` (`veriward_migrator`) is used **only** for migrations, seeding, and the `SEC-04` tamper test harness. `apps/web` MUST use `DATABASE_APP_URL` (`veriward_app`: `NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`) exclusively.
2. **Transaction-Scoped Isolation:** Every query on tenant tables (`vendors`, `compliance_controls`, `evidence_items`, `audit_logs`) MUST run inside `withTenantContext({ tenantId, userId }, async (tx) => ...)` using `set_config(..., true)` (`LOCAL` to transaction). Never call session-level `SET`.
3. **Server-Resolved Identity & Role:** Resolve `userId` strictly from the verified Better Auth session and `role` strictly from `organization_members` in Postgres. Never trust `tenant_id`, `user_id`, or `role` from request payloads.
4. **Atomic Tamper-Evident Auditing:** Every state mutation and every `AUTHZ_DENIED` event MUST append a SHA-256 hash-chained row to `audit_logs` inside the same DB transaction, serialized per tenant with `pg_advisory_xact_lock`.
5. **Zero Real PHI/PII:** All seeded clinics, vendors, controls, and users are 100% synthetic.

---

## 2. Monorepo Layout & Environment

```text
veri-ward/
├── .agents/agents/             # Antigravity custom subagent specs
├── .semgrep/
│   └── tenant-rules.yml        # Custom SAST rules forbidding unscoped DB access
├── .github/
│   ├── dependabot.yml
│   └── workflows/ci.yml        # Unit + Breach tests + CodeQL + Semgrep + Gitleaks
├── plans/
│   └── full-spec.md            # This file
├── apps/
│   └── web/                    # Next.js App Router (@veriward/web)
├── packages/
│   ├── db/                     # Drizzle schema, SQL RLS migrations, audit chain (@veriward/db)
│   └── rbac/                   # Pure TS RBAC matrix, anti-escalation, Zod schemas (@veriward/rbac)
├── tests/
│   └── security/
│       └── breach.spec.ts      # Adversarial integration suite (SEC-01..SEC-05)
├── docs/
│   ├── SECURITY.md             # Formal OWASP Top 10 & STRIDE threat model
│   └── TRADEOFFS.md            # Zero-cost architecture trade-offs
├── docker-compose.yml          # Local Postgres 16 (5433) + Redis 7 (6380)
├── pnpm-workspace.yaml
├── tsconfig.base.json
└── .env.example
```

### `.env.example`
```env
# Strict Database Role Separation
DATABASE_MIGRATOR_URL="postgresql://veriward_migrator:veriward_migrator_dev@localhost:5433/veriward"
DATABASE_APP_URL="postgresql://veriward_app:veriward_app_dev@localhost:5433/veriward"

# Auth
BETTER_AUTH_SECRET="dev-only-replace-with-32-byte-hex-secret-0123456789abcdef"
BETTER_AUTH_URL="http://localhost:3000"
NEXT_PUBLIC_APP_URL="http://localhost:3000"

# Upstash Redis (leave blank in local/CI to use deterministic in-memory adapter)
UPSTASH_REDIS_REST_URL=""
UPSTASH_REDIS_REST_TOKEN=""

# Demo Mode (enables synthetic seeded clinic switcher on /login)
VERIWARD_DEMO_MODE="true"
```

---

## 3. Milestone 1 — Database Schema, `FORCE RLS` & Seed Fixtures (`packages/db`)

### A. SQL Migration (`packages/db/migrations/0001_rls_core.sql`)
```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Least-Privilege Application Role (idempotent for local Docker / CI)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'veriward_app') THEN
    CREATE ROLE veriward_app
      LOGIN PASSWORD 'veriward_app_dev'
      NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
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

CREATE TABLE sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT UNIQUE NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  active_tenant_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_sessions_user_id ON sessions (user_id);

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
  framework TEXT NOT NULL,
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
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  prev_hash CHAR(64) NOT NULL,
  entry_hash CHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, seq)
);

CREATE INDEX idx_audit_logs_tenant_seq ON audit_logs (tenant_id, seq DESC);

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
  organizations, users, sessions, organization_members,
  vendors, compliance_controls, evidence_items
  TO veriward_app;

GRANT SELECT, INSERT ON audit_logs TO veriward_app;
REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM veriward_app;

-- 7. Fail-Closed Session Context Helpers
CREATE OR REPLACE FUNCTION current_tenant_uuid() RETURNS UUID AS $$
  SELECT NULLIF(current_setting('app.current_tenant_id', true), '')::uuid;
$$ LANGUAGE SQL STABLE;

CREATE OR REPLACE FUNCTION current_user_uuid() RETURNS UUID AS $$
  SELECT NULLIF(current_setting('app.current_user_id', true), '')::uuid;
$$ LANGUAGE SQL STABLE;

-- 8. Enable & FORCE Row-Level Security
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

CREATE POLICY org_update_active ON organizations
  FOR UPDATE TO veriward_app
  USING (id = current_tenant_uuid())
  WITH CHECK (id = current_tenant_uuid());

CREATE POLICY org_delete_active ON organizations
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

-- Strict Single-Tenant Fail-Closed Policies (0 rows if app.current_tenant_id is unset)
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

### B. Deterministic Synthetic Seed (`packages/db/src/seed.ts`)
Seed two completely isolated synthetic clinics (idempotent via `ON CONFLICT DO NOTHING`):
1. **Tenant A — Meridian Dental Group** (`slug: "meridian-dental"`):
   - Users (dev password: `VeriWard!Demo2026`):
     - `owner@meridian.example` (`OWNER`)
     - `admin@meridian.example` (`ADMIN`)
     - `auditor@meridian.example` (`AUDITOR`)
     - `member@meridian.example` (`MEMBER`)
   - 2 Vendors (e.g., *ClearScan Imaging Cloud* [HIGH, BAA signed], *Apex Billing Systems* [CRITICAL, UNDER_REVIEW]).
   - 3 Compliance Controls (`HIPAA-AC-01`, `SOC2-CC6-01`, `VENDOR-BAA-02`) + 2 Evidence items + valid hash-chained `audit_logs` (`seq = 1..5`).
2. **Tenant B — Harborview Diagnostics** (`slug: "harborview-dx"`):
   - Users: `owner@harborview.example` (`OWNER`), `member@harborview.example` (`MEMBER`).
   - 2 Vendors (e.g., *NovaLab LIS* [CRITICAL], *PulseSMS Notify* [MEDIUM]).
   - 2 Compliance Controls + 1 Evidence item + valid hash-chained `audit_logs` (`seq = 1..3`).

---

## 4. Milestone 2 — Isolation, Cryptographic Audit, RBAC & OWASP Hardening

### A. Transaction Context Wrapper (`packages/db/src/tenant-context.ts`)
```ts
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface TenantContext {
  tenantId: string;
  userId: string;
}

export async function withTenantContext<T>(
  ctx: TenantContext,
  fn: (tx: AppDbTransaction) => Promise<T>
): Promise<T>;
```
1. Validate both UUIDs against `UUID_RE` before opening the transaction.
2. Execute `SELECT set_config('app.current_tenant_id', $1, true)` and `SELECT set_config('app.current_user_id', $2, true)` as the first queries inside `appDb.transaction(async (tx) => ...)`.
3. Never swallow errors; let Postgres roll back cleanly.

### B. SHA-256 Hash-Chained Audit Ledger (`packages/db/src/audit.ts`)
- `GENESIS_HASH = "0".repeat(64)`
- Inside `appendAuditLog(tx, input)`:
  1. `await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${input.tenantId}, 0))`)`
  2. Query latest `(seq, entryHash)` for `input.tenantId` ordered by `seq DESC LIMIT 1`.
  3. Compute `nextSeq = Number(latest?.seq ?? 0) + 1`, `prevHash = latest?.entryHash ?? GENESIS_HASH`.
  4. Freeze `createdAt = new Date()` and `createdAtIso = createdAt.toISOString()`.
  5. Recursively sort object keys in `metadata` via `canonicalJson(metadata)`.
  6. Hash with Node `crypto.createHash("sha256")`:
     ```ts
     const payload = [
       prevHash,
       String(nextSeq),
       input.tenantId,
       input.actorId ?? "SYSTEM",
       input.action,
       input.targetType,
       input.targetId,
       canonicalJson(input.metadata ?? {}),
       createdAtIso,
     ].join("|");
     ```
  7. Insert into `audit_logs` and return the inserted row.
- `verifyAuditChain(tx, tenantId)` reads all tenant rows ordered by `seq ASC`, verifies `seq === index + 1`, verifies `row.prevHash === expectedPrevHash`, recomputes `entryHash`, and returns:
  ```ts
  { valid: boolean; totalEntries: number; headHash: string; brokenAtSeq?: number; expectedHash?: string; actualHash?: string }
  ```

### C. RBAC Engine (`packages/rbac`)
- **Roles:** `OWNER`, `ADMIN`, `AUDITOR`, `MEMBER`
- **Permissions:** `org:delete`, `org:transfer`, `members:read`, `members:manage`, `vendors:read`, `vendors:write`, `controls:read`, `controls:write`, `evidence:read`, `evidence:submit`, `evidence:review`, `audit:read`, `audit:verify`.
- **Matrix:**
  - `OWNER`: all permissions.
  - `ADMIN`: all except `org:delete`, `org:transfer`.
  - `AUDITOR`: `members:read`, `vendors:read`, `controls:read`, `evidence:read`, `audit:read`, `audit:verify`.
  - `MEMBER`: `vendors:read`, `controls:read`, `evidence:read`, `evidence:submit`.
- **Anti-Escalation (`canChangeMemberRole`):**
  - Only `OWNER` can assign `OWNER` or modify/remove an `OWNER`.
  - `ADMIN` can only assign/modify between `ADMIN`, `AUDITOR`, `MEMBER`.
  - Never allow demoting/removing the last `OWNER` of a tenant.

### D. Auth, Rate Limiting & OWASP Headers (`apps/web/src/lib/`)
- **Session Cookies:** `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in production.
- **CSRF Protection:** Validate `Origin` / `Referer` matches `NEXT_PUBLIC_APP_URL` on all state-changing requests (`POST`, `PATCH`, `PUT`, `DELETE`).
- **Brute-Force Throttling (`apps/web/src/lib/security/rate-limit.ts`):**
  - Dual-key sliding window via `@upstash/redis` (with automatic in-memory fallback when `UPSTASH_REDIS_REST_URL` is empty):
    - `rl:auth:ip:{ip}`: 20 attempts / 15 min
    - `rl:auth:email:{sha256(email.toLowerCase())}`: 5 failed attempts / 15 min
  - Return HTTP `429` with numeric `Retry-After` header when exceeded.
- **Security Headers (`apps/web/src/middleware.ts`):**
  - Per-request random 16-byte base64 nonce in `x-nonce` request header and `Content-Security-Policy` response header (`default-src 'self'; script-src 'self' 'nonce-{nonce}' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'`).
  - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Strict-Transport-Security` in production.

---

## 5. Milestone 3 — API Routes & Domain Contracts (`apps/web/src/app/api/`)

Every protected route calls `requirePermission(req, permission)`:
1. Verifies session cookie -> resolves `userId` and `activeTenantId` (401 if unauthenticated).
2. Queries `organization_members` inside `withTenantContext` to fetch the user's current `role` (403 if not a member).
3. Checks `hasPermission(role, permission)`. If denied, appends an `AUTHZ_DENIED` audit log entry (`metadata: { requiredPermission, actualRole, path }`) and returns HTTP `403`.

| Endpoint | Methods | Required Permission | Audit Action(s) |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Public | None |
| `/api/auth/login` | `POST` | Public (Rate-Limited) | `AUTH_LOGIN_SUCCESS` / `AUTH_LOGIN_FAILED` |
| `/api/auth/logout` | `POST` | Authenticated | `AUTH_LOGOUT` |
| `/api/auth/me` | `GET` | Authenticated | None |
| `/api/demo/switch` | `POST` | Public when `VERIWARD_DEMO_MODE=true` | `DEMO_SESSION_SWITCHED` |
| `/api/vendors` | `GET`, `POST` | `vendors:read`, `vendors:write` | `VENDOR_CREATED` |
| `/api/vendors/[id]` | `GET`, `PATCH`, `DELETE` | `vendors:read`, `vendors:write` | `VENDOR_UPDATED`, `VENDOR_DELETED` |
| `/api/controls` | `GET`, `POST` | `controls:read`, `controls:write` | `CONTROL_CREATED` |
| `/api/controls/[id]` | `PATCH`, `DELETE` | `controls:write` | `CONTROL_UPDATED`, `CONTROL_DELETED` |
| `/api/evidence` | `GET`, `POST` | `evidence:read`, `evidence:submit` | `EVIDENCE_SUBMITTED` |
| `/api/evidence/[id]/review` | `PATCH` | `evidence:review` | `EVIDENCE_REVIEWED` |
| `/api/members` | `GET`, `POST` | `members:read`, `members:manage` | `MEMBER_ADDED` |
| `/api/members/[userId]` | `PATCH`, `DELETE` | `members:manage` + anti-escalation | `MEMBER_ROLE_UPDATED`, `MEMBER_REMOVED` |
| `/api/audit` | `GET` | `audit:read` | None |
| `/api/audit/verify` | `POST` | `audit:verify` | None (returns `AuditVerifyResult`) |

---

## 6. Milestone 3 — Adversarial Breach Test Suite (`tests/security/breach.spec.ts`)

Run via `pnpm test:security` against local/CI Postgres 16. Every test must execute real queries/handlers—no mocked DB isolation:

- **`SEC-01` Cross-Tenant IDOR:** Authenticate as Tenant A (`owner@meridian.example`) and attempt `GET`, `PATCH`, and `DELETE` on Tenant B's known vendor UUID. Assert HTTP `404`/`403` and verify Tenant B's row is completely untouched.
- **`SEC-02` Unscoped RLS Fail-Closed:** Connect directly via `DATABASE_APP_URL` (`veriward_app`) and execute `SELECT * FROM vendors`, `SELECT * FROM compliance_controls`, and `SELECT * FROM audit_logs` **without** calling `set_config`. Assert `0` rows returned for all three tables despite seeded data.
- **`SEC-03` RBAC Privilege Escalation:**
  - `MEMBER` calls `POST /api/vendors` -> asserts HTTP `403` + `AUTHZ_DENIED` audit log entry.
  - `AUDITOR` calls `DELETE /api/controls/[id]` -> asserts HTTP `403` + `AUTHZ_DENIED` audit log entry.
  - `ADMIN` calls `PATCH /api/members/[self]` with `{ role: "OWNER" }` -> asserts HTTP `403` + `AUTHZ_DENIED` audit log entry.
- **`SEC-04` Cryptographic Audit Tamper Detection:**
  - Verify `verifyAuditChain()` returns `{ valid: true }` initially.
  - Assert that `UPDATE audit_logs` as `veriward_app` fails with a Postgres permission/trigger error.
  - Using `DATABASE_MIGRATOR_URL`, temporarily disable `trg_prevent_audit_mutation`, alter 1 character of `metadata` on `seq = 2`, re-enable the trigger, and call `verifyAuditChain()` -> asserts `{ valid: false, brokenAtSeq: 2 }`. (Restore clean state in `afterAll`.)
- **`SEC-05` Auth Brute-Force Lockout:** Fire 6 consecutive invalid `POST /api/auth/login` requests for the same email -> asserts the 6th returns HTTP `429` with a positive numeric `Retry-After` header.

---

## 7. Milestone 4 — Compliance UI, Semgrep Rules, CI/CD & Docs

### A. Compliance Dashboard UI (`apps/web/src/app/`)
1. **`/login`:** Standard email/password login + **"Instant Demo Persona Switcher"** (shown when `VERIWARD_DEMO_MODE=true`) allowing one-click sign-in as Meridian Dental (`OWNER`, `ADMIN`, `AUDITOR`, `MEMBER`) or Harborview Diagnostics (`OWNER`) so recruiters can verify tenant isolation and RBAC live in 30 seconds.
2. **`/dashboard`:** Overview KPIs (Active Vendors, Open Controls, Pending Evidence, Latest Audit Chain Head Hash).
3. **`/vendors`:** Vendor risk table + create/edit modal (hidden/disabled for `AUDITOR` and `MEMBER`).
4. **`/controls`:** Compliance controls table + Evidence submission & review drawer.
5. **`/members`:** Team roster, role badges, and role-change controls (enforcing anti-escalation).
6. **`/audit`:** Append-only audit log table (`seq`, `action`, `target`, truncated `entry_hash`) + **"Verify Hash Chain Integrity"** button calling `POST /api/audit/verify` and displaying a live green/red cryptographic proof badge.

### B. Custom Semgrep CE Rules (`.semgrep/tenant-rules.yml`)
```yaml
rules:
  - id: veriward-no-migrator-url-in-web
    patterns:
      - pattern-either:
          - pattern: process.env.DATABASE_MIGRATOR_URL
          - pattern: migratorDb
    message: "apps/web must never reference DATABASE_MIGRATOR_URL or migratorDb. Use withTenantContext() with veriward_app."
    languages: [typescript]
    severity: ERROR
    paths:
      include:
        - apps/web/**

  - id: veriward-no-session-level-set
    pattern-regex: "(?i)SET\\s+app\\.current_tenant_id"
    message: "Never use session-level SET for tenant context; use transaction-scoped set_config(..., true) inside withTenantContext()."
    languages: [typescript, sql]
    severity: ERROR
```

### C. GitHub Actions CI (`.github/workflows/ci.yml`)
Four parallel jobs on every push and PR:
1. **`test-and-breach`:** Spins up `postgres:16-alpine` service container, runs `pnpm install`, applies `0001_rls_core.sql`, seeds DB, runs `pnpm typecheck`, `pnpm test`, `pnpm test:security`, and `pnpm --filter @veriward/web build`.
2. **`codeql`:** `github/codeql-action` for `javascript-typescript`.
3. **`semgrep`:** Runs Semgrep CE with `--config .semgrep/tenant-rules.yml --error`.
4. **`gitleaks`:** Runs `gitleaks/gitleaks-action` for secret scanning.

### D. Portfolio Documentation (`docs/`)
- **`docs/SECURITY.md`:** STRIDE + OWASP Top 10 threat model mapping each threat (IDOR, Pool Leak, Privilege Escalation, Audit Tampering, Brute Force, XSS/CSRF) directly to its enforcement file and `SEC-01`..`SEC-05` test ID.
- **`docs/TRADEOFFS.md`:** Documents Neon Postgres `FORCE RLS` vs Turso DB-per-tenant, self-hosted Better Auth vs managed email caps, and server-side transactions vs direct client Data APIs.

---

## 8. Copy-Paste Antigravity Execution Playbook (M1 → M4)

1. **Milestone 1 (`architect` on `pro`):**
   > Read `plans/full-spec.md` (Sections 1–3) and scaffold Milestone 1: `pnpm-workspace.yaml`, `tsconfig.base.json`, `docker-compose.yml`, `.env.example`, `packages/rbac` (with full matrix, anti-escalation helpers, and unit tests), `packages/db` (`migrations/0001_rls_core.sql`, migration runner, and `seed.ts`), and `apps/web` Next.js scaffold with `GET /api/health`. Run `docker compose up -d`, apply migrations, run seed, and verify `pnpm typecheck && pnpm test` pass.

2. **Milestone 2 (`/swarm` — switch primary `/model` to Claude Sonnet 5.5 first):**
   > Execute Milestone 2 from `plans/full-spec.md` (Section 4) in parallel:
   > 1. Delegate to `db-rls-eng` to implement `packages/db/src/{schema,client,tenant-context,audit}.ts` + Vitest tests proving unscoped RLS returns 0 rows, concurrent advisory-locked SHA-256 chaining works, and `verifyAuditChain()` detects tampering.
   > 2. Delegate to `auth-rbac-eng` to implement session auth, `requirePermission()` with `AUTHZ_DENIED` auditing, Upstash/in-memory brute-force limiter, and nonce CSP `middleware.ts` in `apps/web/src/`.
   > 3. Once both finish, delegate to `red-team-auditor` to audit `packages/db/` and `apps/web/src/lib/`.

3. **Milestone 3 (`/swarm`):**
   > Execute Milestone 3 from `plans/full-spec.md` (Sections 5–6) in parallel:
   > 1. Delegate to `auth-rbac-eng` to implement all API routes in `apps/web/src/app/api/` (`/api/auth/*`, `/api/demo/switch`, `/api/vendors`, `/api/controls`, `/api/evidence`, `/api/members`, `/api/audit`, `/api/audit/verify`).
   > 2. Delegate to `devsecops-qa` to implement `tests/security/breach.spec.ts` covering `SEC-01` through `SEC-05` against local Postgres 16.
   > 3. Run `pnpm typecheck && pnpm test && pnpm test:security` and verify 100% pass.

4. **Milestone 4 (`/swarm`):**
   > Execute Milestone 4 from `plans/full-spec.md` (Section 7) in parallel:
   > 1. Delegate to `app-ui` to build `/login` (with Demo Persona Switcher), `/dashboard`, `/vendors`, `/controls`, `/members`, and `/audit` (with live Hash Chain Verifier) in `apps/web/src/app/`, ensuring zero CSP violations and a clean `pnpm --filter @veriward/web build`.
   > 2. Delegate to `devsecops-qa` to create `.semgrep/tenant-rules.yml`, `.github/workflows/ci.yml`, `.github/dependabot.yml`, `docs/SECURITY.md`, and `docs/TRADEOFFS.md`.
   > 3. Run `red-team-auditor` for a final read-only security sign-off.
