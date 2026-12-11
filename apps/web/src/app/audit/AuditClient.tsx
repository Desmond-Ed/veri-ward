"use client";

import { useState } from "react";
import { ShieldAlert, ShieldCheck } from "lucide-react";

export interface AuditLogRow {
  id: string;
  seq: number;
  action: string;
  targetType: string;
  targetId: string;
  entryHash: string;
  prevHash: string;
  createdAtIso: string;
}

interface VerifyResult {
  valid: boolean;
  totalEntries: number;
  headHash: string;
  brokenAtSeq?: number;
  expectedHash?: string;
  actualHash?: string;
}

interface AuditClientProps {
  initialLogs: AuditLogRow[];
  canVerify: boolean;
}

export function AuditClient({ initialLogs, canVerify }: AuditClientProps) {
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleVerify(): Promise<void> {
    setError(null);
    setVerifying(true);
    try {
      const res = await fetch("/api/audit/verify", { method: "POST" });
      const data = (await res.json()) as VerifyResult & { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Verification failed");
        return;
      }
      setResult(data);
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">
            Cryptographic Audit Ledger
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Append-only SHA-256 hash chain serialized per tenant via{" "}
            <code className="text-slate-200">pg_advisory_xact_lock</code>.
          </p>
        </div>

        {canVerify && (
          <button
            type="button"
            disabled={verifying}
            onClick={handleVerify}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" />
            {verifying ? "Verifying Chain..." : "Verify Hash Chain Integrity"}
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      {result && (
        <div
          className={`flex items-start gap-3 rounded-xl border p-4 ${
            result.valid
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
              : "border-rose-500/50 bg-rose-500/15 text-rose-200"
          }`}
        >
          {result.valid ? (
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
          ) : (
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          )}
          <div className="text-xs">
            <p className="font-semibold">
              {result.valid
                ? `Hash Chain Verified (${result.totalEntries} entries intact)`
                : `TAMPER DETECTED at sequence #${result.brokenAtSeq ?? "?"}`}
            </p>
            <p className="mt-1 font-mono text-[11px] opacity-90">
              Head Hash: {result.headHash}
            </p>
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 text-slate-400">
            <tr>
              <th className="px-4 py-3">Seq</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Target</th>
              <th className="px-4 py-3">Entry Hash (SHA-256)</th>
              <th className="px-4 py-3">Timestamp (UTC)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {initialLogs.map((log) => (
              <tr key={log.id} className="text-slate-200">
                <td className="px-4 py-3 font-mono text-slate-400">#{log.seq}</td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                      log.action === "AUTHZ_DENIED"
                        ? "bg-rose-500/20 text-rose-300"
                        : "bg-slate-800 text-slate-200"
                    }`}
                  >
                    {log.action}
                  </span>
                </td>
                <td className="px-4 py-3 font-mono text-slate-400">
                  {log.targetType}:{log.targetId.slice(0, 12)}
                </td>
                <td className="px-4 py-3 font-mono text-emerald-300">
                  {log.entryHash.slice(0, 20)}…
                </td>
                <td className="px-4 py-3 font-mono text-slate-400">
                  {log.createdAtIso.replace("T", " ").slice(0, 19)}Z
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
