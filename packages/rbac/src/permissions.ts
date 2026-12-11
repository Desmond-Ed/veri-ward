export const ROLES = ["OWNER", "ADMIN", "AUDITOR", "MEMBER"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  "org:delete",
  "org:transfer",
  "members:read",
  "members:manage",
  "vendors:read",
  "vendors:write",
  "controls:read",
  "controls:write",
  "evidence:read",
  "evidence:submit",
  "evidence:review",
  "audit:read",
  "audit:verify",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  OWNER: new Set<Permission>(PERMISSIONS),
  ADMIN: new Set<Permission>([
    "members:read",
    "members:manage",
    "vendors:read",
    "vendors:write",
    "controls:read",
    "controls:write",
    "evidence:read",
    "evidence:submit",
    "evidence:review",
    "audit:read",
    "audit:verify",
  ]),
  AUDITOR: new Set<Permission>([
    "members:read",
    "vendors:read",
    "controls:read",
    "evidence:read",
    "audit:read",
    "audit:verify",
  ]),
  MEMBER: new Set<Permission>([
    "vendors:read",
    "controls:read",
    "evidence:read",
    "evidence:submit",
  ]),
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

export interface RoleChangeContext {
  actorRole: Role;
  targetCurrentRole: Role;
  targetNewRole: Role;
  ownerCount?: number;
}

export interface RoleChangeDecision {
  allowed: boolean;
  reason?: string;
}

/**
 * Anti-escalation guard for role updates:
 * - Only OWNER or ADMIN hold `members:manage`.
 * - Only OWNER may assign OWNER or modify an existing OWNER.
 * - ADMIN may only assign/modify between ADMIN, AUDITOR, and MEMBER.
 * - No user may demote the last remaining OWNER of an organization.
 */
export function canChangeMemberRole(
  actorRole: Role,
  targetCurrentRole: Role,
  targetNewRole: Role,
  ownerCount = 2
): RoleChangeDecision {
  if (!hasPermission(actorRole, "members:manage")) {
    return { allowed: false, reason: "Actor lacks members:manage permission" };
  }

  if (actorRole !== "OWNER") {
    if (targetCurrentRole === "OWNER") {
      return {
        allowed: false,
        reason: "Only OWNER may modify an existing OWNER",
      };
    }
    if (targetNewRole === "OWNER") {
      return {
        allowed: false,
        reason: "Only OWNER may assign the OWNER role",
      };
    }
  }

  if (
    targetCurrentRole === "OWNER" &&
    targetNewRole !== "OWNER" &&
    ownerCount <= 1
  ) {
    return {
      allowed: false,
      reason: "Cannot demote the last remaining OWNER of an organization",
    };
  }

  return { allowed: true };
}

/**
 * Anti-escalation guard for removing a member:
 * - Actor must hold `members:manage`.
 * - Only OWNER may remove an existing OWNER.
 * - Cannot remove the last remaining OWNER.
 */
export function canRemoveMember(
  actorRole: Role,
  targetCurrentRole: Role,
  ownerCount = 2
): RoleChangeDecision {
  if (!hasPermission(actorRole, "members:manage")) {
    return { allowed: false, reason: "Actor lacks members:manage permission" };
  }

  if (targetCurrentRole === "OWNER") {
    if (actorRole !== "OWNER") {
      return {
        allowed: false,
        reason: "Only OWNER may remove an existing OWNER",
      };
    }
    if (ownerCount <= 1) {
      return {
        allowed: false,
        reason: "Cannot remove the last remaining OWNER of an organization",
      };
    }
  }

  return { allowed: true };
}
