import type { Role } from "@veriward/rbac";

export interface DemoPersona {
  email: string;
  name: string;
  role: Role;
  tenantName: string;
  tenantSlug: string;
}

export const DEMO_PERSONAS: readonly DemoPersona[] = [
  {
    email: "owner@meridian.example",
    name: "Dr. Elena Vance",
    role: "OWNER",
    tenantName: "Meridian Dental Group",
    tenantSlug: "meridian-dental",
  },
  {
    email: "admin@meridian.example",
    name: "Marcus Chen",
    role: "ADMIN",
    tenantName: "Meridian Dental Group",
    tenantSlug: "meridian-dental",
  },
  {
    email: "auditor@meridian.example",
    name: "Priya Nair",
    role: "AUDITOR",
    tenantName: "Meridian Dental Group",
    tenantSlug: "meridian-dental",
  },
  {
    email: "member@meridian.example",
    name: "Jordan Brooks",
    role: "MEMBER",
    tenantName: "Meridian Dental Group",
    tenantSlug: "meridian-dental",
  },
  {
    email: "owner@harborview.example",
    name: "Dr. Samuel Okafor",
    role: "OWNER",
    tenantName: "Harborview Diagnostics",
    tenantSlug: "harborview-dx",
  },
  {
    email: "member@harborview.example",
    name: "Hannah Lin",
    role: "MEMBER",
    tenantName: "Harborview Diagnostics",
    tenantSlug: "harborview-dx",
  },
] as const;
