# VeriWard Workspace Rules

## Hard Security Invariants
1. **Mandatory Database-Level Tenant Isolation:** Every query against tenant-scoped tables (`vendors`, `compliance_controls`, `evidence_items`, `audit_logs`) MUST execute inside `withTenantContext({ tenantId, userId }, async (tx) => ...)` using the least-privilege `veriward_app` role (`NOSUPERUSER`, `NOBYPASSRLS`). Never import the migrator connection (`DATABASE_MIGRATOR_URL`) inside `apps/web`.
2. **Connection-Pool Safety:** Always scope Postgres session variables to the transaction with `set_config('app.current_tenant_id', $1, true)` (`is_local = true`). Never call session-level `SET app.current_tenant_id = ...`.
3. **Never Trust Client Identity or Role:** Resolve `userId` strictly from the verified Better Auth server session and resolve `role` strictly from `organization_members` in Postgres. Never trust `tenant_id`, `user_id`, or `role` passed in request bodies, query params, or headers without server-side membership verification.
4. **Atomic Tamper-Evident Auditing:** Every state-changing mutation and every `AUTHZ_DENIED` event MUST append a SHA-256 hash-chained record to `audit_logs` inside the same database transaction, serialized per tenant via `pg_advisory_xact_lock(hashtextextended(tenant_id, 0))`.
5. **Zero Real PHI/PII:** Use synthetic clinic and vendor compliance fixtures only. Never log passwords, session tokens, cookies, or database URLs.
6. **TypeScript & Input Strictness:** `strict: true`, `noUncheckedIndexedAccess: true`, zero `any` types. Validate all route/action inputs with Zod and use parameterized Drizzle queries exclusively.
7. **Context Hygiene & Verification Gate:** Read only `plans/m1-core-spec.md` (or `plans/full-spec.md`) and the specific package assigned to you. Every change must pass `pnpm typecheck` and `pnpm test` before completion.
