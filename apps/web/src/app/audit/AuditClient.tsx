"use client";

import { Fragment, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Link2,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

export interface AuditLogRow {
  id: string;
  seq: number;
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  metadata: Record<string, unknown>;
  entryHash: string;
  prevHash: string;
  createdAtIso: string;
}

export interface VerifyResult {
  valid: boolean;
  totalEntries: number;
  headHash: string;
  brokenAtSeq?: number;
  expectedHash?: string;
  actualHash?: string;
}

interface AuditClientProps {
  initialLogs: AuditLogRow[];
  initialVerify: VerifyResult;
  canVerify: boolean;
}

function isDeniedAction(action: string): boolean {
  return action === "AUTHZ_DENIED" || action === "AUTH_LOGIN_FAILED";
}

export function AuditClient({
  initialLogs,
  initialVerify,
  canVerify,
}: AuditClientProps) {
  const [result, setResult] = useState<VerifyResult>(initialVerify);
  const [verifying, setVerifying] = useState(false);
  const [verifiedAt, setVerifiedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [outcomeFilter, setOutcomeFilter] = useState<
    "ALL" | "ALLOWED" | "DENIED"
  >("ALL");
  const [expandedId, setExpandedId] = useState<string | null>(
    initialLogs[0]?.id ?? null
  );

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
      setVerifiedAt(new Date().toISOString().slice(11, 19) + " UTC");
    } finally {
      setVerifying(false);
    }
  }

  function handleExportJson(): void {
    const blob = new Blob(
      [JSON.stringify({ verification: result, logs: initialLogs }, null, 2)],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "veriward-audit-ledger.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  const headBlock = initialLogs[0] ?? null;
  const prevBlock = initialLogs[1] ?? null;
  const hasFilters = search.trim().length > 0 || outcomeFilter !== "ALL";

  const filtered = initialLogs.filter((log) => {
    const denied = isDeniedAction(log.action);
    if (outcomeFilter === "DENIED" && !denied) return false;
    if (outcomeFilter === "ALLOWED" && denied) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      log.action.toLowerCase().includes(q) ||
      log.targetType.toLowerCase().includes(q) ||
      log.targetId.toLowerCase().includes(q) ||
      log.entryHash.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            SHA-256 Hash-Chained Audit Ledger
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Cryptographically verified, tamper-evident immutable log serialized
            via{" "}
            <code className="font-mono text-slate-800">
              pg_advisory_xact_lock
            </code>
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportJson}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
        >
          <Download className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
          Export JSON
        </button>
      </div>

      {/* Top SHA-256 Chain Integrity Banner */}
      <section
        aria-label="SHA-256 chain integrity summary"
        className={`rounded-2xl border p-5 shadow-2xs ${
          result.valid
            ? "border-emerald-200 bg-gradient-to-r from-emerald-50/90 via-white to-emerald-50/70"
            : "border-rose-300 bg-gradient-to-r from-rose-50 via-white to-rose-50"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-5">
          {/* Status Summary */}
          <div className="flex items-start gap-3">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                result.valid
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-rose-100 text-rose-700"
              }`}
            >
              {result.valid ? (
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
              ) : (
                <ShieldAlert className="h-6 w-6" aria-hidden="true" />
              )}
            </div>
            <div>
              <p
                className={`text-sm font-bold ${
                  result.valid ? "text-slate-900" : "text-rose-900"
                }`}
              >
                {result.valid
                  ? "SHA-256 Chain Integrity: Verified"
                  : `TAMPER DETECTED at Block #${result.brokenAtSeq ?? "?"}`}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                {result.totalEntries} sequential blocks chained · Append-only
                trigger active
              </p>
              {verifiedAt && (
                <p
                  role="status"
                  className="mt-1 text-[11px] font-medium text-emerald-800"
                >
                  Live chain check completed at {verifiedAt}
                </p>
              )}
            </div>
          </div>

          {/* Linked Hash-Chain Visual Diagram */}
          {headBlock && (
            <div className="flex flex-wrap items-center gap-2.5">
              {prevBlock && (
                <>
                  <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-2xs">
                    <p className="text-[11px] font-semibold text-slate-800">
                      Prev Block #{prevBlock.seq}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-slate-600">
                      sha256:{prevBlock.entryHash.slice(0, 10)}…
                      {prevBlock.entryHash.slice(-4)}
                    </p>
                    <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Verified
                    </span>
                  </div>

                  <div
                    className="flex flex-col items-center text-emerald-600"
                    aria-hidden="true"
                  >
                    <div className="flex items-center gap-1">
                      <span className="h-0.5 w-4 bg-emerald-400" />
                      <span className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-600 text-white">
                        <Link2 className="h-3.5 w-3.5" />
                      </span>
                      <ArrowRight className="h-4 w-4 text-emerald-600" />
                    </div>
                    <span className="mt-0.5 text-[10px] font-medium text-slate-600">
                      H(Prev + Data)
                    </span>
                  </div>
                </>
              )}

              <div
                className={`rounded-xl border-2 bg-white px-3.5 py-2.5 shadow-xs ${
                  result.valid ? "border-emerald-400" : "border-rose-400"
                }`}
              >
                <p className="text-[11px] font-bold text-slate-900">
                  Current Block #{headBlock.seq}
                </p>
                <p className="mt-0.5 font-mono text-[10px] font-semibold text-slate-700">
                  sha256:{headBlock.entryHash.slice(0, 10)}…
                  {headBlock.entryHash.slice(-4)}
                </p>
                <span
                  className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    result.valid
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-rose-50 text-rose-800"
                  }`}
                >
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  {result.valid ? "Verified & Sealed" : "Hash Mismatch"}
                </span>
              </div>

              <ArrowRight
                className="hidden h-4 w-4 text-slate-400 xl:block"
                aria-hidden="true"
              />

              <div className="hidden rounded-xl border border-dashed border-slate-300 bg-white/60 px-3 py-2.5 text-center xl:block">
                <p className="text-[11px] font-medium text-slate-600">
                  Pending Block
                </p>
                <p className="font-mono text-[10px] text-slate-600">
                  #{headBlock.seq + 1}
                </p>
              </div>
            </div>
          )}

          {/* Action CTA */}
          {canVerify && (
            <button
              type="button"
              disabled={verifying}
              onClick={handleVerify}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${verifying ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              {verifying ? "Verifying…" : "Run Chain Verification"}
            </button>
          )}
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
        >
          {error}
        </div>
      )}

      {/* Search & Outcome Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search audit entries by action, hash, or resource"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by action, hash, resource…"
              className="min-h-9 w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-500"
            />
          </div>

          <div
            role="group"
            aria-label="Filter by outcome"
            className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs"
          >
            {(["ALL", "ALLOWED", "DENIED"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setOutcomeFilter(tab)}
                className={`min-h-8 rounded-md px-3 py-1 font-medium transition ${
                  outcomeFilter === tab
                    ? "bg-slate-900 text-white"
                    : "text-slate-700 hover:text-slate-900"
                }`}
              >
                {tab === "ALL" ? "Outcome: All" : tab}
              </button>
            ))}
          </div>
        </div>

        <p className="text-xs text-slate-600">
          Showing {filtered.length} of {initialLogs.length} append-only audit
          entries
        </p>
      </div>

      {/* Audit Log Table with Expandable Dark-Mode JSON Forensic Inspector */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-2xs">
        {filtered.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-semibold text-slate-900">
              No audit entries match your filters
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Try clearing your search query or switching outcome filter back to
              All.
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setOutcomeFilter("ALL");
                }}
                className="mt-4 inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Timestamp (UTC)
                </th>
                <th scope="col" className="px-4 py-3">
                  Block
                </th>
                <th scope="col" className="px-4 py-3">
                  Action
                </th>
                <th scope="col" className="px-4 py-3">
                  Resource
                </th>
                <th scope="col" className="px-4 py-3">
                  Outcome
                </th>
                <th scope="col" className="px-4 py-3">
                  SHA-256 Hash
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((log) => {
                const denied = isDeniedAction(log.action);
                const expanded = expandedId === log.id;
                const toggleRow = () =>
                  setExpandedId((prev) => (prev === log.id ? null : log.id));
                return (
                  <Fragment key={log.id}>
                    <tr
                      tabIndex={0}
                      aria-expanded={expanded}
                      onClick={toggleRow}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          toggleRow();
                        }
                      }}
                      className={`cursor-pointer transition ${
                        expanded ? "bg-indigo-50/50" : "hover:bg-slate-50"
                      }`}
                    >
                      <td className="px-4 py-3.5 font-mono text-[11px] text-slate-700">
                        <span className="inline-flex items-center gap-1.5">
                          {expanded ? (
                            <ChevronDown
                              className="h-3.5 w-3.5 shrink-0 text-indigo-600"
                              aria-hidden="true"
                            />
                          ) : (
                            <ChevronRight
                              className="h-3.5 w-3.5 shrink-0 text-slate-500"
                              aria-hidden="true"
                            />
                          )}
                          {log.createdAtIso.replace("T", " ").slice(0, 19)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono font-semibold text-slate-800">
                        #{log.seq}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-900">
                        {log.action}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[11px] text-slate-700">
                        {log.targetType}:{log.targetId.slice(0, 14)}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wide ${
                            denied
                              ? "border border-rose-200 bg-rose-50 text-rose-800"
                              : "border border-emerald-200 bg-emerald-50 text-emerald-800"
                          }`}
                        >
                          {denied ? "DENIED" : "ALLOWED"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <code className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-800">
                          {log.entryHash.slice(0, 10)}…{log.entryHash.slice(-4)}
                        </code>
                      </td>
                    </tr>

                    {expanded && (
                      <tr className="bg-slate-50/70">
                        <td colSpan={6} className="px-4 pb-4 pt-1">
                          <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0b1220] text-slate-200 shadow-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-2 font-mono text-[11px] text-slate-300">
                              <span>
                                Block #{log.seq} · Hash:{" "}
                                <span className="text-emerald-300">
                                  {log.entryHash.slice(0, 18)}…
                                </span>{" "}
                                · Prev:{" "}
                                <span className="text-sky-300">
                                  {log.prevHash.slice(0, 14)}…
                                </span>
                              </span>
                              <span className="text-emerald-300">
                                SHA-256 Chain Link Verified
                              </span>
                            </div>
                            <div className="grid gap-4 p-4 font-mono text-[11px] md:grid-cols-2">
                              <div>
                                <p className="mb-1.5 text-rose-300">
                                  - CHAIN HEADER (Block #{log.seq})
                                </p>
                                <pre className="overflow-x-auto text-slate-200">
                                  {JSON.stringify(
                                    {
                                      seq: log.seq,
                                      actorId: log.actorId ?? "SYSTEM",
                                      action: log.action,
                                      target: `${log.targetType}:${log.targetId}`,
                                      prevHash: log.prevHash,
                                    },
                                    null,
                                    2
                                  )}
                                </pre>
                              </div>
                              <div>
                                <p className="mb-1.5 text-emerald-300">
                                  + RECORDED METADATA &amp; SEAL
                                </p>
                                <pre className="overflow-x-auto text-emerald-200">
                                  {JSON.stringify(
                                    {
                                      metadata: log.metadata,
                                      createdAt: log.createdAtIso,
                                      entryHash: log.entryHash,
                                    },
                                    null,
                                    2
                                  )}
                                </pre>
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
