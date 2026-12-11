"use client";

import Link from "next/link";
import { useState } from "react";
import {
  CheckCircle2,
  Lock,
  Play,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  canChangeMemberRole,
  hasPermission,
  ROLES,
  type Permission,
  type Role,
} from "@veriward/rbac";

export interface MemberRow {
  userId: string;
  name: string;
  email: string;
  role: Role;
}

interface MembersClientProps {
  initialMembers: MemberRow[];
  tenantId: string;
  actorRole: Role;
  canReadMembers: boolean;
  canManage: boolean;
}

interface MatrixRow {
  key: Permission | "escalate:owner";
  label: string;
  description: string;
  lockedFor?: readonly Role[];
  escalationProtectedFor?: readonly Role[];
}

const MATRIX_ROWS: readonly MatrixRow[] = [
  {
    key: "vendors:write",
    label: "Manage Vendors",
    description: "Create, edit, and revoke third-party clinic vendor access",
    lockedFor: ["OWNER", "ADMIN"],
  },
  {
    key: "controls:write",
    label: "Manage Compliance Controls",
    description: "Create and update HIPAA/SOC 2 control states and owners",
    lockedFor: ["OWNER", "ADMIN"],
  },
  {
    key: "evidence:review",
    label: "Approve Evidence",
    description: "Verify compliance artifacts and approve/reject submissions",
    lockedFor: ["OWNER", "ADMIN"],
  },
  {
    key: "audit:verify",
    label: "Verify Audit Log Chain",
    description: "Run SHA-256 cryptographic tamper verification across blocks",
    lockedFor: ["OWNER", "ADMIN", "AUDITOR"],
  },
  {
    key: "members:manage",
    label: "Modify Team Roles",
    description: "Update member role assignments within non-escalating bounds",
    lockedFor: ["OWNER"],
    escalationProtectedFor: ["ADMIN"],
  },
  {
    key: "escalate:owner",
    label: "Assign / Modify OWNER",
    description: "Promote to OWNER or demote an existing organization OWNER",
    lockedFor: ["OWNER"],
    escalationProtectedFor: ["ADMIN"],
  },
  {
    key: "org:delete",
    label: "Delete Organization",
    description: "Destructive tenant lifecycle control restricted to OWNER",
    lockedFor: ["OWNER"],
    escalationProtectedFor: ["ADMIN"],
  },
];

type SimAction =
  | { kind: "perm"; id: string; label: string; perm: Permission }
  | {
      kind: "escalate";
      id: string;
      label: string;
      targetCurrent: Role;
      targetNew: Role;
    };

const SIM_ACTIONS: readonly SimAction[] = [
  {
    kind: "perm",
    id: "vendors:write",
    label: "Create / Edit Vendor (vendors:write)",
    perm: "vendors:write",
  },
  {
    kind: "perm",
    id: "controls:write",
    label: "Delete Compliance Control (controls:write)",
    perm: "controls:write",
  },
  {
    kind: "perm",
    id: "evidence:review",
    label: "Approve Evidence (evidence:review)",
    perm: "evidence:review",
  },
  {
    kind: "perm",
    id: "audit:verify",
    label: "Verify Audit Chain (audit:verify)",
    perm: "audit:verify",
  },
  {
    kind: "escalate",
    id: "promote_owner",
    label: "Promote Member to OWNER (Anti-Escalation)",
    targetCurrent: "ADMIN",
    targetNew: "OWNER",
  },
  {
    kind: "escalate",
    id: "demote_owner",
    label: "Demote Existing OWNER (Anti-Escalation)",
    targetCurrent: "OWNER",
    targetNew: "ADMIN",
  },
];

export function MembersClient({
  initialMembers,
  tenantId,
  actorRole,
  canReadMembers,
  canManage,
}: MembersClientProps) {
  const [members, setMembers] = useState<MemberRow[]>(initialMembers);
  const [permSearch, setPermSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [simRole, setSimRole] = useState<Role>("ADMIN");
  const [simActionId, setSimActionId] = useState<string>("promote_owner");
  const [simResult, setSimResult] = useState<{
    allowed: boolean;
    message: string;
  }>({
    allowed: false,
    message: "DENIED — Only OWNER may assign the OWNER role",
  });

  async function handleRoleChange(userId: string, newRole: Role): Promise<void> {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/members/${userId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ role: newRole }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(
        `${data.error ?? "Role update denied"} (AUTHZ_DENIED recorded in SHA-256 audit ledger)`
      );
      return;
    }
    setMembers((prev) =>
      prev.map((m) => (m.userId === userId ? { ...m, role: newRole } : m))
    );
    setNotice(`Updated role to ${newRole} and recorded MEMBER_ROLE_UPDATED.`);
  }

  function runSimulation(): void {
    const action = SIM_ACTIONS.find((a) => a.id === simActionId);
    if (!action) return;

    if (action.kind === "perm") {
      const ok = hasPermission(simRole, action.perm);
      setSimResult({
        allowed: ok,
        message: ok
          ? `ALLOWED — ${simRole} holds ${action.perm} within tenant boundary`
          : `DENIED — ${simRole} lacks ${action.perm} (triggers AUTHZ_DENIED audit log)`,
      });
    } else {
      const decision = canChangeMemberRole(
        simRole,
        action.targetCurrent,
        action.targetNew,
        2
      );
      setSimResult({
        allowed: decision.allowed,
        message: decision.allowed
          ? `ALLOWED — ${simRole} is authorized for this role transition`
          : `DENIED — ${decision.reason ?? "Anti-escalation rule violated"}`,
      });
    }
  }

  const visibleRows = MATRIX_ROWS.filter((row) => {
    const q = permSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      row.label.toLowerCase().includes(q) ||
      row.description.toLowerCase().includes(q)
    );
  });

  function isCellEnabled(row: MatrixRow, role: Role): boolean {
    if (row.key === "escalate:owner") {
      return role === "OWNER";
    }
    return hasPermission(role, row.key);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            VeriWard Anti-Escalation RBAC &amp; Tenant Isolation
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Tenant-scoped role permissions with cryptographic boundary
            protection and anti-escalation enforcement.
          </p>
        </div>

        <Link
          href="/audit"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50"
        >
          View Audit Log
        </Link>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {notice}
        </div>
      )}

      {/* Main 12-Col Layout */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left 8 Cols: Anti-Escalation RBAC Matrix + Live Roster */}
        <div className="space-y-6 lg:col-span-8">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Anti-Escalation RBAC Matrix
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Immutable server-side matrix enforced by{" "}
                  <code className="text-slate-700">@veriward/rbac</code>
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
                <Lock className="h-3.5 w-3.5 text-emerald-600" />
                Core Rules Locked
              </span>
            </div>

            <div className="relative mt-4 max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={permSearch}
                onChange={(e) => setPermSearch(e.target.value)}
                placeholder="Search permissions..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <tr>
                    <th className="pb-3 pr-4">Granular Permissions</th>
                    {ROLES.map((r) => (
                      <th key={r} className="px-2 pb-3 text-center">
                        {r}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleRows.map((row) => (
                    <tr key={row.key}>
                      <td className="py-4 pr-4">
                        <p className="font-semibold text-slate-900">
                          {row.label}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {row.description}
                        </p>
                      </td>
                      {ROLES.map((role) => {
                        const enabled = isCellEnabled(row, role);
                        const isLocked = row.lockedFor?.includes(role);
                        const isEscalation =
                          row.escalationProtectedFor?.includes(role);
                        return (
                          <td key={role} className="px-2 py-4 text-center">
                            <div className="flex flex-col items-center gap-1.5">
                              <span
                                aria-label={`${row.label} for ${role}: ${enabled ? "enabled" : "disabled"}`}
                                className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 ${
                                  enabled
                                    ? "justify-end bg-emerald-500"
                                    : "justify-start bg-slate-300"
                                }`}
                              >
                                <span className="h-4 w-4 rounded-full bg-white shadow-2xs" />
                              </span>
                              {isLocked && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                  <Lock className="h-2.5 w-2.5" />
                                  Locked
                                </span>
                              )}
                              {isEscalation && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
                                  <Lock className="h-2.5 w-2.5" />
                                  Escalation Protected
                                </span>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 rounded-lg bg-slate-100 px-3.5 py-2 text-[11px] font-medium text-slate-600">
              Anti-Escalation Lock Active: Admins cannot elevate self or others
              to OWNER, and the last remaining OWNER can never be demoted.
            </div>
          </div>

          {/* Active Team Roster */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Active Tenant Members
              </h2>
              <span className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                Your Role: {actorRole}
              </span>
            </div>

            {!canReadMembers ? (
              <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
                Your current role (<strong>{actorRole}</strong>) does not have{" "}
                <code>members:read</code> permission. Switch to AUDITOR, ADMIN,
                or OWNER in the top bar to inspect or manage members.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                    <tr>
                      <th className="pb-2.5 pr-4">Member</th>
                      <th className="pb-2.5 pr-4">Email</th>
                      <th className="pb-2.5">Assigned Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {members.map((m) => (
                      <tr key={m.userId}>
                        <td className="py-3 pr-4 font-semibold text-slate-900">
                          {m.name}
                        </td>
                        <td className="py-3 pr-4 text-slate-500">{m.email}</td>
                        <td className="py-3">
                          {canManage ? (
                            <select
                              value={m.role}
                              onChange={(e) =>
                                handleRoleChange(
                                  m.userId,
                                  e.target.value as Role
                                )
                              }
                              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                            >
                              {ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {r}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                              {m.role}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right 4 Cols: Tenant Security Posture + Role Permission Simulator */}
        <div className="space-y-6 lg:col-span-4">
          {/* Tenant Security Posture Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                Tenant Security Posture
              </h2>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Isolated
              </span>
            </div>

            <div className="mt-4 space-y-3">
              <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div className="text-xs">
                  <p className="font-semibold text-slate-900">
                    PostgreSQL FORCE RLS:{" "}
                    <span className="text-emerald-600">Active</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Row-Level Security enforced via{" "}
                    <code className="text-slate-700">veriward_app</code> (Tenant:{" "}
                    {tenantId.slice(0, 8)}…)
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div className="text-xs">
                  <p className="font-semibold text-slate-900">
                    OWASP Nonce CSP:{" "}
                    <span className="text-emerald-600">Enforced</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Per-request 16-byte random nonces applied to response
                    headers
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Cross-Tenant Access</span>
                <span className="font-semibold text-slate-900">Blocked</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Anti-Escalation Safeguard</span>
                <span className="font-semibold text-emerald-600">Active</span>
              </div>
            </div>
          </div>

          {/* One-Click Role Permission Simulator */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h2 className="text-sm font-bold text-slate-900">
              Role Permission Simulator
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Dry-run permission &amp; anti-escalation checks against VeriWard
              policy.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="sim-role"
                  className="block text-[11px] font-semibold text-slate-700"
                >
                  Select Role
                </label>
                <select
                  id="sim-role"
                  value={simRole}
                  onChange={(e) => setSimRole(e.target.value as Role)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="sim-action"
                  className="block text-[11px] font-semibold text-slate-700"
                >
                  Select Action
                </label>
                <select
                  id="sim-action"
                  value={simActionId}
                  onChange={(e) => setSimActionId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                >
                  {SIM_ACTIONS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>

              <div
                className={`flex items-start gap-2 rounded-xl border p-3 text-xs font-medium ${
                  simResult.allowed
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-rose-200 bg-rose-50 text-rose-800"
                }`}
              >
                {simResult.allowed ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                )}
                <span>{simResult.message}</span>
              </div>

              <button
                type="button"
                onClick={runSimulation}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500"
              >
                <Play className="h-3.5 w-3.5" />
                Run Simulation
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
