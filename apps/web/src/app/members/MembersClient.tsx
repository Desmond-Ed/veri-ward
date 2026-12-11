"use client";

import { useState } from "react";
import { ROLES, type Role } from "@veriward/rbac";

export interface MemberRow {
  userId: string;
  name: string;
  email: string;
  role: Role;
}

interface MembersClientProps {
  initialMembers: MemberRow[];
  actorRole: Role;
  canManage: boolean;
}

export function MembersClient({
  initialMembers,
  actorRole,
  canManage,
}: MembersClientProps) {
  const [members, setMembers] = useState<MemberRow[]>(initialMembers);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
      setError(data.error ?? "Role update denied");
      return;
    }
    setMembers((prev) =>
      prev.map((m) => (m.userId === userId ? { ...m, role: newRole } : m))
    );
    setNotice(`Updated role to ${newRole} and recorded audit entry.`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Members &amp; RBAC</h1>
          <p className="mt-1 text-sm text-slate-400">
            Server-enforced anti-escalation matrix. Non-OWNER attempts to assign or modify OWNER are blocked and audited.
          </p>
        </div>
        <span className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-300">
          Your role: <strong className="text-emerald-300">{actorRole}</strong>
        </span>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          {notice}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 text-slate-400">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Role</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {members.map((m) => (
              <tr key={m.userId} className="text-slate-200">
                <td className="px-4 py-3 font-medium text-white">{m.name}</td>
                <td className="px-4 py-3 text-slate-400">{m.email}</td>
                <td className="px-4 py-3">
                  {canManage ? (
                    <select
                      value={m.role}
                      onChange={(e) =>
                        handleRoleChange(m.userId, e.target.value as Role)
                      }
                      className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-white focus:border-emerald-500 focus:outline-none"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-semibold text-slate-300">
                      {m.role}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
