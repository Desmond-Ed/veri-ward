# VeriWard v1.0 — Multi-Tenant Compliance & Security Engine

Security-first multi-tenant SaaS boilerplate and RBAC compliance tracker (**Clinic & Vendor Compliance Tracker**) built on Next.js 15 App Router, PostgreSQL 16 `FORCE ROW LEVEL SECURITY`, Drizzle ORM, and SHA-256 hash-chained audit logging.

## Quickstart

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
- [docs/SECURITY.md](docs/SECURITY.md) — STRIDE & OWASP Top 10 threat model
- [docs/TRADEOFFS.md](docs/TRADEOFFS.md) — Zero-cost architecture trade-offs
