# VeriWard v1.0: Multi-Tenant Compliance & Security Engine

[![CI](https://github.com/Desmond-Ed/veri-ward/actions/workflows/ci.yml/badge.svg)](https://github.com/Desmond-Ed/veri-ward/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-000000?logo=vercel&logoColor=white)](https://veri-ward.vercel.app)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Security-first multi-tenant SaaS compliance tracker (**Clinic & Vendor Compliance Tracker**) built on **Next.js 16 App Router**, **PostgreSQL 16 `FORCE ROW LEVEL SECURITY`**, **Drizzle ORM**, **OWASP nonce-based CSP**, and **SHA-256 hash-chained audit logging**.

## Live Production Demo (60-Second Reviewer Walkthrough)

- **Live App (Vercel):** [https://veri-ward.vercel.app](https://veri-ward.vercel.app)
- **Health Endpoint:** [https://veri-ward.vercel.app/api/health](https://veri-ward.vercel.app/api/health)

1. Open [https://veri-ward.vercel.app/login](https://veri-ward.vercel.app/login) and use the **Instant Demo Persona Switcher** (or sign in with `owner@meridian.example` / `VeriWard!Demo2026`).
2. Switch between multi-tenant clinic personas to observe strict PostgreSQL `FORCE RLS` tenant isolation and server-resolved RBAC enforcement.
3. Trigger compliance/vendor updates and inspect the tamper-evident **SHA-256 hash-chained audit log** (serialized per tenant via `pg_advisory_xact_lock`).

## Security Architecture & Verified Controls

| Security Control | Implementation | Verification |
| :--- | :--- | :--- |
| **Zero-Leak Multi-Tenancy** | PostgreSQL `ENABLE` + `FORCE ROW LEVEL SECURITY` via dedicated non-superuser role (`veriward_app`, `NOBYPASSRLS`) and transaction-local `set_config(..., true)` | `SEC-01`, `SEC-02`, Semgrep rules |
| **Anti-Escalation RBAC** | Server-resolved `HttpOnly` DB sessions, pure-TS permission matrix, last-`OWNER` protection, and `AUTHZ_DENIED` audit logging | `SEC-03` |
| **Tamper-Evident Audit Ledger** | `REVOKE UPDATE, DELETE, TRUNCATE` + immutability trigger + canonical JSON SHA-256 hash chain (`verifyAuditChain()`) | `SEC-04` |
| **Browser Defense-in-Depth** | Per-request cryptographic nonce CSP (`script-src 'self' 'nonce-...' 'strict-dynamic'`), HSTS preload, `X-Frame-Options: DENY`, `nosniff`, `Permissions-Policy` | `SEC-05`, live response headers |

## Local Quickstart

```bash
cp .env.example .env
pnpm install
docker compose up -d --wait
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Open `http://localhost:3000/login` and use the **Instant Demo Persona Switcher** (or sign in with `owner@meridian.example` / `VeriWard!Demo2026`).

## Verification Suite

```bash
pnpm typecheck      # Strict TypeScript check across all workspaces
pnpm test           # Unit + RLS + Audit chain tests
pnpm test:security  # Adversarial breach suite (SEC-01..SEC-05)
pnpm build          # Full Next.js production build
```

## Security Documentation
- [docs/SECURITY.md](docs/SECURITY.md): STRIDE & OWASP Top 10 threat model
- [docs/TRADEOFFS.md](docs/TRADEOFFS.md): Zero-cost architecture trade-offs
