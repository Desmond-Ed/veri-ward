# Architecture & Zero-Cost Trade-Offs

VeriWard is engineered to run on **$0 / no-credit-card infrastructure** (Vercel Hobby, Neon Free Postgres 16, Upstash Free Redis, public GitHub Actions) without compromising multi-tenant security invariants.

## 1. Shared PostgreSQL 16 + `FORCE RLS` vs. Database-per-Tenant (e.g. Turso)
- **Choice:** Single PostgreSQL 16 database with `ENABLE` + `FORCE ROW LEVEL SECURITY` enforced against a dedicated `NOSUPERUSER NOBYPASSRLS` application role (`veriward_app`).
- **Why:** Operates cleanly within Neon Free's 1 GB / 100 CU-hr tier, keeps schema migrations atomic across all tenants, and enforces isolation at the database engine layer so an omitted `WHERE tenant_id = ?` in application code still returns `0` rows.
- **Trade-off:** Requires strict discipline on connection pooling (`set_config(..., true)` inside transactions, never session-level `SET`), enforced via `withTenantContext()`, Semgrep CI rules, and `SEC-02`.

## 2. Self-Hosted Postgres Sessions vs. Managed Auth SaaS
- **Choice:** First-party Postgres-backed `sessions` table with Node `scrypt` password hashing (`timingSafeEqual`), `HttpOnly` / `SameSite=Lax` cookies, and CSRF origin checks.
- **Why:** Eliminates per-MAU billing cliffs, third-party email-delivery bottlenecks during demos, and external outages in CI.
- **Trade-off:** Email verification flows and OAuth social providers are intentionally omitted from v1.0; they can be layered on top of the existing `users` and `sessions` schema without altering RLS or RBAC contracts.

## 3. Upstash Redis Sliding Window with Deterministic In-Memory Fallback
- **Choice:** `@upstash/redis` sorted-set sliding-window limiter in production, falling back to an in-memory sliding-window adapter when `UPSTASH_REDIS_REST_URL` is blank.
- **Why:** Keeps local development and GitHub Actions CI 100% deterministic with zero external SaaS quota consumption, while scaling across serverless Vercel instances when Upstash credentials are provided.
- **Trade-off:** The in-memory fallback is single-process only and must not be used for multi-region production deployments (set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in production).

## 4. Server-Side Transactions vs. Direct Client Data APIs
- **Choice:** All reads and writes go through Next.js Route Handlers and Server Components wrapping `withTenantContext()`.
- **Why:** Guarantees that every state mutation and its SHA-256 hash-chained `audit_logs` record commit or roll back atomically in a single Postgres transaction under `pg_advisory_xact_lock`.
