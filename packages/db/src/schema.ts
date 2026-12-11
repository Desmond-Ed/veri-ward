import {
  bigint,
  boolean,
  char,
  date,
  index,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

export const memberRoleEnum = pgEnum("member_role", [
  "OWNER",
  "ADMIN",
  "AUDITOR",
  "MEMBER",
]);

export const vendorRiskTierEnum = pgEnum("vendor_risk_tier", [
  "LOW",
  "MEDIUM",
  "HIGH",
  "CRITICAL",
]);

export const vendorStatusEnum = pgEnum("vendor_status", [
  "ACTIVE",
  "UNDER_REVIEW",
  "SUSPENDED",
]);

export const controlStatusEnum = pgEnum("control_status", [
  "NOT_STARTED",
  "IN_PROGRESS",
  "COMPLIANT",
  "NON_COMPLIANT",
]);

export const evidenceStatusEnum = pgEnum("evidence_status", [
  "PENDING",
  "APPROVED",
  "REJECTED",
]);

export const organizations = pgTable("organizations", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  emailVerified: boolean("email_verified").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    token: text("token").notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    activeTenantId: uuid("active_tenant_id").references(
      () => organizations.id,
      { onDelete: "set null" }
    ),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("idx_sessions_user_id").on(table.userId)]
);

export const organizationMembers = pgTable(
  "organization_members",
  {
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: memberRoleEnum("role").notNull().default("MEMBER"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.tenantId, table.userId] }),
    index("idx_org_members_user_id").on(table.userId),
  ]
);

export const vendors = pgTable(
  "vendors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    category: text("category").notNull(),
    riskTier: vendorRiskTierEnum("risk_tier").notNull().default("MEDIUM"),
    status: vendorStatusEnum("status").notNull().default("UNDER_REVIEW"),
    baaSigned: boolean("baa_signed").notNull().default(false),
    nextReviewDate: date("next_review_date"),
    createdBy: uuid("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_vendors_tenant_created").on(table.tenantId, table.createdAt),
  ]
);

export const complianceControls = pgTable(
  "compliance_controls",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    vendorId: uuid("vendor_id").references(() => vendors.id, {
      onDelete: "cascade",
    }),
    code: text("code").notNull(),
    title: text("title").notNull(),
    framework: text("framework").notNull(),
    status: controlStatusEnum("status").notNull().default("NOT_STARTED"),
    ownerUserId: uuid("owner_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    dueDate: date("due_date"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("compliance_controls_tenant_id_code_key").on(
      table.tenantId,
      table.code
    ),
    index("idx_controls_tenant_status").on(table.tenantId, table.status),
  ]
);

export const evidenceItems = pgTable(
  "evidence_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    controlId: uuid("control_id")
      .notNull()
      .references(() => complianceControls.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    artifactUrl: text("artifact_url"),
    status: evidenceStatusEnum("status").notNull().default("PENDING"),
    submittedBy: uuid("submitted_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    reviewedBy: uuid("reviewed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_evidence_tenant_control").on(table.tenantId, table.controlId),
  ]
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    seq: bigint("seq", { mode: "number" }).notNull(),
    actorId: uuid("actor_id").references(() => users.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    prevHash: char("prev_hash", { length: 64 }).notNull(),
    entryHash: char("entry_hash", { length: 64 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("audit_logs_tenant_id_seq_key").on(table.tenantId, table.seq),
    index("idx_audit_logs_tenant_seq").on(table.tenantId, table.seq),
  ]
);

export const schema = {
  memberRoleEnum,
  vendorRiskTierEnum,
  vendorStatusEnum,
  controlStatusEnum,
  evidenceStatusEnum,
  organizations,
  users,
  sessions,
  organizationMembers,
  vendors,
  complianceControls,
  evidenceItems,
  auditLogs,
};

export type Organization = typeof organizations.$inferSelect;
export type User = typeof users.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type OrganizationMember = typeof organizationMembers.$inferSelect;
export type Vendor = typeof vendors.$inferSelect;
export type ComplianceControl = typeof complianceControls.$inferSelect;
export type EvidenceItem = typeof evidenceItems.$inferSelect;
export type AuditLog = typeof auditLogs.$inferSelect;
