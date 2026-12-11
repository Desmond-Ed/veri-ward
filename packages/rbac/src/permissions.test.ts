import { describe, expect, it } from "vitest";
import {
  PERMISSIONS,
  ROLE_PERMISSIONS,
  canChangeMemberRole,
  canRemoveMember,
  createVendorSchema,
  hasPermission,
  type Permission,
} from "./index";

describe("RBAC permission matrix", () => {
  it("grants OWNER every permission", () => {
    for (const perm of PERMISSIONS) {
      expect(hasPermission("OWNER", perm)).toBe(true);
    }
  });

  it("grants ADMIN operational permissions but denies org:delete and org:transfer", () => {
    expect(hasPermission("ADMIN", "org:delete")).toBe(false);
    expect(hasPermission("ADMIN", "org:transfer")).toBe(false);
    expect(hasPermission("ADMIN", "members:manage")).toBe(true);
    expect(hasPermission("ADMIN", "vendors:write")).toBe(true);
    expect(hasPermission("ADMIN", "controls:write")).toBe(true);
    expect(hasPermission("ADMIN", "evidence:review")).toBe(true);
    expect(hasPermission("ADMIN", "audit:verify")).toBe(true);
  });

  it("restricts AUDITOR to read and audit verification only", () => {
    const allowed: Permission[] = [
      "members:read",
      "vendors:read",
      "controls:read",
      "evidence:read",
      "audit:read",
      "audit:verify",
    ];
    for (const perm of PERMISSIONS) {
      expect(hasPermission("AUDITOR", perm)).toBe(allowed.includes(perm));
    }
  });

  it("restricts MEMBER to domain read and evidence submission only", () => {
    const allowed: Permission[] = [
      "vendors:read",
      "controls:read",
      "evidence:read",
      "evidence:submit",
    ];
    for (const perm of PERMISSIONS) {
      expect(hasPermission("MEMBER", perm)).toBe(allowed.includes(perm));
    }
    expect(ROLE_PERMISSIONS.MEMBER.size).toBe(4);
  });
});

describe("Anti-escalation guards", () => {
  it("blocks ADMIN from promoting self or others to OWNER", () => {
    expect(canChangeMemberRole("ADMIN", "ADMIN", "OWNER").allowed).toBe(false);
    expect(canChangeMemberRole("ADMIN", "MEMBER", "OWNER").allowed).toBe(false);
  });

  it("blocks ADMIN from modifying or demoting an existing OWNER", () => {
    expect(canChangeMemberRole("ADMIN", "OWNER", "ADMIN", 2).allowed).toBe(
      false
    );
    expect(canChangeMemberRole("ADMIN", "OWNER", "MEMBER", 2).allowed).toBe(
      false
    );
  });

  it("allows ADMIN to manage ADMIN, AUDITOR, and MEMBER roles", () => {
    expect(canChangeMemberRole("ADMIN", "MEMBER", "AUDITOR").allowed).toBe(
      true
    );
    expect(canChangeMemberRole("ADMIN", "AUDITOR", "ADMIN").allowed).toBe(true);
    expect(canChangeMemberRole("ADMIN", "ADMIN", "MEMBER").allowed).toBe(true);
  });

  it("blocks AUDITOR and MEMBER from changing any role", () => {
    expect(canChangeMemberRole("AUDITOR", "MEMBER", "AUDITOR").allowed).toBe(
      false
    );
    expect(canChangeMemberRole("MEMBER", "MEMBER", "ADMIN").allowed).toBe(
      false
    );
  });

  it("allows OWNER to promote to OWNER and demote another OWNER when >1 OWNER exists", () => {
    expect(canChangeMemberRole("OWNER", "ADMIN", "OWNER", 1).allowed).toBe(
      true
    );
    expect(canChangeMemberRole("OWNER", "OWNER", "ADMIN", 2).allowed).toBe(
      true
    );
  });

  it("prevents demoting or removing the last remaining OWNER", () => {
    expect(canChangeMemberRole("OWNER", "OWNER", "ADMIN", 1).allowed).toBe(
      false
    );
    expect(canRemoveMember("OWNER", "OWNER", 1).allowed).toBe(false);
    expect(canRemoveMember("OWNER", "OWNER", 2).allowed).toBe(true);
    expect(canRemoveMember("ADMIN", "OWNER", 2).allowed).toBe(false);
    expect(canRemoveMember("ADMIN", "MEMBER", 1).allowed).toBe(true);
  });
});

describe("Zod domain schemas", () => {
  it("validates vendor payloads and rejects invalid dates", () => {
    const ok = createVendorSchema.safeParse({
      name: "ClearScan Imaging Cloud",
      category: "Radiology Cloud",
      riskTier: "HIGH",
      baaSigned: true,
      nextReviewDate: "2027-01-15",
    });
    expect(ok.success).toBe(true);

    const bad = createVendorSchema.safeParse({
      name: "X",
      category: "Cloud",
      nextReviewDate: "01/15/2027",
    });
    expect(bad.success).toBe(false);
  });
});
