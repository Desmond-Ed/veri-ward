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
