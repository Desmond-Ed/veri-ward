import { z } from "zod";
import { ROLES } from "./permissions";

export const uuidSchema = z.string().uuid();

export const roleSchema = z.enum(ROLES);

export const vendorRiskTierSchema = z.enum([
  "LOW",
  "MEDIUM",
  "HIGH",
  "CRITICAL",
]);
export type VendorRiskTier = z.infer<typeof vendorRiskTierSchema>;

export const vendorStatusSchema = z.enum([
  "ACTIVE",
  "UNDER_REVIEW",
  "SUSPENDED",
]);
export type VendorStatus = z.infer<typeof vendorStatusSchema>;

export const controlStatusSchema = z.enum([
  "NOT_STARTED",
  "IN_PROGRESS",
  "COMPLIANT",
  "NON_COMPLIANT",
]);
export type ControlStatus = z.infer<typeof controlStatusSchema>;

export const evidenceStatusSchema = z.enum(["PENDING", "APPROVED", "REJECTED"]);
export type EvidenceStatus = z.infer<typeof evidenceStatusSchema>;

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date");

export const createVendorSchema = z.object({
  name: z.string().trim().min(2).max(160),
  category: z.string().trim().min(2).max(100),
  riskTier: vendorRiskTierSchema.default("MEDIUM"),
  status: vendorStatusSchema.default("UNDER_REVIEW"),
  baaSigned: z.boolean().default(false),
  nextReviewDate: isoDateSchema.nullable().optional(),
});
export type CreateVendorInput = z.infer<typeof createVendorSchema>;

export const updateVendorSchema = createVendorSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one field must be provided" }
);
export type UpdateVendorInput = z.infer<typeof updateVendorSchema>;

export const createControlSchema = z.object({
  vendorId: uuidSchema.nullable().optional(),
  code: z.string().trim().min(2).max(64),
  title: z.string().trim().min(3).max(200),
  framework: z.string().trim().min(2).max(64),
  status: controlStatusSchema.default("NOT_STARTED"),
  ownerUserId: uuidSchema.nullable().optional(),
  dueDate: isoDateSchema.nullable().optional(),
});
export type CreateControlInput = z.infer<typeof createControlSchema>;

export const updateControlSchema = createControlSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one field must be provided" }
);
export type UpdateControlInput = z.infer<typeof updateControlSchema>;

export const submitEvidenceSchema = z.object({
  controlId: uuidSchema,
  title: z.string().trim().min(3).max(200),
  summary: z.string().trim().min(3).max(2000),
  artifactUrl: z.string().url().max(500).nullable().optional(),
});
export type SubmitEvidenceInput = z.infer<typeof submitEvidenceSchema>;

export const reviewEvidenceSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
});
export type ReviewEvidenceInput = z.infer<typeof reviewEvidenceSchema>;

export const addMemberSchema = z.object({
  email: z.string().trim().email().max(254),
  role: roleSchema,
});
export type AddMemberInput = z.infer<typeof addMemberSchema>;

export const updateMemberRoleSchema = z.object({
  role: roleSchema,
});
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const demoSwitchSchema = z.object({
  email: z.string().trim().email().max(254),
});
export type DemoSwitchInput = z.infer<typeof demoSwitchSchema>;
