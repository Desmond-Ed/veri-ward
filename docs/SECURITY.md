# VeriWard Security Model (STRIDE & OWASP Top 10)

## 1. Hard Security Invariants
1. **Strict DB Role Separation:** `apps/web` connects exclusively via `DATABASE_APP_URL` (`veriward_app`: `NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`). `DATABASE_MIGRATOR_URL` is restricted to migrations, seed scripts, and the `SEC-04` tamper test harness.
2. **Transaction-Scoped RLS Context:** Every query on tenant tables (`vendors`, `compliance_controls`, `evidence_items`, `audit_logs`) runs inside `withTenantContext({ tenantId, userId }, async (tx) => ...)` using `set_config(..., true)` (`is_local = true`).
3. **Server-Resolved Identity & Role:** User identity is resolved from the `HttpOnly` Postgres-backed session cookie and role is re-verified from `organization_members` inside RLS context on every request.
4. **Atomic Tamper-Evident Auditing:** Every state mutation and every `AUTHZ_DENIED` event appends a SHA-256 hash-chained row inside the same DB transaction, serialized per tenant via `pg_advisory_xact_lock(hashtextextended(tenant_id, 0))`.

## 2. Threat Matrix (STRIDE / OWASP → Enforcement → Verification)

| Threat | OWASP / STRIDE | Enforcement Mechanism | Enforcement File(s) | Verification |
| :--- | :--- | :--- | :--- | :--- |
| **Cross-Tenant IDOR** | A01 Broken Access Control / Information Disclosure | PostgreSQL `ENABLE` + `FORCE ROW LEVEL SECURITY` on all tenant tables using `NULLIF(current_setting('app.current_tenant_id', true), '')::uuid` | `packages/db/migrations/0001_rls_core.sql`, `packages/db/src/tenant-context.ts` | `SEC-01` |
| **Connection-Pool Tenant Leak** | A01 Broken Access Control / Spoofing | Transaction-local `set_config(..., true)` + unscoped queries fail closed with 0 rows + Semgrep rule forbidding session-level `SET` | `packages/db/src/tenant-context.ts`, `.semgrep/tenant-rules.yml` | `SEC-02` |
| **RBAC Privilege Escalation** | A01 Broken Access Control / Elevation of Privilege | Pure TS permission matrix + `canChangeMemberRole()` / `canRemoveMember()` (last-OWNER protection) + `AUTHZ_DENIED` audit log | `packages/rbac/src/permissions.ts`, `apps/web/src/lib/security/guard.ts`, `apps/web/src/app/api/members/[userId]/route.ts` | `SEC-03` |
| **Audit Log Tampering** | A09 Logging Failures / Repudiation & Tampering | `REVOKE UPDATE, DELETE, TRUNCATE` on `audit_logs` + `trg_prevent_audit_mutation` trigger + SHA-256 canonical JSON hash chain + `verifyAuditChain()` | `packages/db/migrations/0001_rls_core.sql`, `packages/db/src/audit.ts` | `SEC-04` |
| **Credential Brute-Force** | A07 Auth Failures / Spoofing | Dual-key sliding-window rate limiter (`rl:auth:ip` 20/15m, `rl:auth:email` 5/15m) with Upstash Redis + deterministic in-memory fallback, HTTP `429` + `Retry-After` | `apps/web/src/lib/security/rate-limit.ts`, `apps/web/src/app/api/auth/login/route.ts` | `SEC-05` |
| **XSS & Clickjacking** | A03 Injection / Tampering | Per-request 16-byte random base64 nonce CSP (`strict-dynamic`, `frame-ancestors 'none'`, `object-src 'none'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS in prod | `apps/web/src/proxy.ts` | CI build + header review |
| **CSRF on State Mutations** | A01 Broken Access Control / Spoofing | `SameSite=Lax` + `HttpOnly` session cookies + `Origin`/`Referer` validation on `POST`/`PATCH`/`PUT`/`DELETE` | `apps/web/src/lib/security/csrf.ts`, `apps/web/src/lib/auth/session.ts` | Guard unit/integration checks |
