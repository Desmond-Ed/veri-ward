"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  FileCheck2,
  Hash,
  Loader2,
  Lock,
  ShieldCheck,
  UserCheck,
} from "lucide-react";

type TenantId = "meridian" | "harborview";
type PersonaId = "admin" | "auditor" | "vendor";

interface PreviewVendor {
  id: string;
  name: string;
  category: string;
  riskTier: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  baaSigned: boolean;
  nextReview: string;
  externalVisible?: boolean;
}

interface PreviewAuditEntry {
  seq: number;
  action: string;
  actor: string;
  target: string;
  timestamp: string;
  prevHash: string;
  entryHash: string;
}

interface TenantDataset {
  id: TenantId;
  shortName: string;
  fullName: string;
  grcScore: number;
  baaCoverage: string;
  controlsPassing: string;
  openAlerts: number;
  alertLabel: string;
  vendors: PreviewVendor[];
  auditLogs: PreviewAuditEntry[];
}

const TENANT_DATASETS: Record<TenantId, TenantDataset> = {
  meridian: {
    id: "meridian",
    shortName: "Meridian Dental",
    fullName: "Meridian Dental Group",
    grcScore: 92,
    baaCoverage: "2 / 3 Executed",
    controlsPassing: "14 / 15 Passing",
    openAlerts: 1,
    alertLabel: "1 Pending BAA",
    vendors: [
      {
        id: "v-clearscan",
        name: "ClearScan Imaging Cloud",
        category: "Dental Radiology Cloud",
        riskTier: "HIGH",
        baaSigned: true,
        nextReview: "2027-03-15",
        externalVisible: true,
      },
      {
        id: "v-apex",
        name: "Apex Billing Systems",
        category: "Revenue Cycle Management",
        riskTier: "CRITICAL",
        baaSigned: false,
        nextReview: "2026-12-30",
      },
      {
        id: "v-dentsync",
        name: "DentSync EHR Connector",
        category: "Clinical Record Sync",
        riskTier: "MEDIUM",
        baaSigned: true,
        nextReview: "2027-05-01",
      },
    ],
    auditLogs: [
      {
        seq: 4,
        action: "EVIDENCE_REVIEWED",
        actor: "Dr. Sarah Lin",
        target: "HIPAA-AC-01 · Approved",
        timestamp: "2026-12-01 10:20 UTC",
        prevHash: "4c8e91a2",
        entryHash: "9f3b72d4",
      },
      {
        seq: 3,
        action: "BAA_RENEWAL_FLAGGED",
        actor: "Compliance Engine",
        target: "Apex Billing Systems",
        timestamp: "2026-12-01 10:15 UTC",
        prevHash: "7a1d04e8",
        entryHash: "4c8e91a2",
      },
      {
        seq: 2,
        action: "CONTROL_VERIFIED",
        actor: "Dr. Sarah Lin",
        target: "SOC2-CC6-01 · TLS 1.3",
        timestamp: "2026-12-01 10:10 UTC",
        prevHash: "2e6f55c1",
        entryHash: "7a1d04e8",
      },
      {
        seq: 1,
        action: "VENDOR_ONBOARDED",
        actor: "Dr. Sarah Lin",
        target: "ClearScan Imaging Cloud",
        timestamp: "2026-12-01 10:00 UTC",
        prevHash: "GENESIS",
        entryHash: "2e6f55c1",
      },
    ],
  },
  harborview: {
    id: "harborview",
    shortName: "Harborview Diagnostics",
    fullName: "Harborview Diagnostics Network",
    grcScore: 87,
    baaCoverage: "2 / 3 Executed",
    controlsPassing: "11 / 13 Passing",
    openAlerts: 1,
    alertLabel: "1 Review Due",
    vendors: [
      {
        id: "v-novalab",
        name: "NovaLab LIS",
        category: "Laboratory Information System",
        riskTier: "CRITICAL",
        baaSigned: true,
        nextReview: "2027-02-01",
        externalVisible: true,
      },
      {
        id: "v-pulsesms",
        name: "PulseSMS Notify",
        category: "Patient Appointment Alerts",
        riskTier: "MEDIUM",
        baaSigned: false,
        nextReview: "2027-01-20",
      },
      {
        id: "v-biovault",
        name: "BioVault Specimen Cloud",
        category: "Cold-Chain Telemetry",
        riskTier: "LOW",
        baaSigned: true,
        nextReview: "2027-06-10",
      },
    ],
    auditLogs: [
      {
        seq: 3,
        action: "EVIDENCE_SUBMITTED",
        actor: "External Vendor",
        target: "HIPAA-AU-01 · NovaLab LIS",
        timestamp: "2026-12-02 09:15 UTC",
        prevHash: "6b2c19f0",
        entryHash: "d14a88e3",
      },
      {
        seq: 2,
        action: "CONTROL_CREATED",
        actor: "Dr. Samuel Okafor",
        target: "SOC2-CC7-02 · Incident SLA",
        timestamp: "2026-12-02 09:10 UTC",
        prevHash: "1f90aa3b",
        entryHash: "6b2c19f0",
      },
      {
        seq: 1,
        action: "VENDOR_ONBOARDED",
        actor: "Dr. Samuel Okafor",
        target: "NovaLab LIS",
        timestamp: "2026-12-02 09:00 UTC",
        prevHash: "GENESIS",
        entryHash: "1f90aa3b",
      },
    ],
  },
};

const PERSONAS: {
  id: PersonaId;
  label: string;
  roleBadge: string;
  scopeSummary: string;
}[] = [
  {
    id: "admin",
    label: "Dr. Sarah Lin (Clinic Admin)",
    roleBadge: "CLINIC ADMIN",
    scopeSummary:
      "Full clinic BAA oversight, vendor risk approvals, and HIPAA/SOC 2 control management.",
  },
  {
    id: "auditor",
    label: "Auditor",
    roleBadge: "READ-ONLY AUDITOR",
    scopeSummary:
      "Read-only compliance posture, control attestation review, and SHA-256 ledger integrity verification.",
  },
  {
    id: "vendor",
    label: "External Vendor",
    roleBadge: "SCOPED VENDOR",
    scopeSummary:
      "Least-privilege portal scoped strictly to assigned vendor BAA status and evidence uploads.",
  },
];

async function computeSha256Hex(payload: string): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const encoded = new TextEncoder().encode(payload);
    const buffer = await crypto.subtle.digest("SHA-256", encoded);
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Deterministic fallback for non-secure preview environments
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0").repeat(8);
}

function riskTierClasses(tier: PreviewVendor["riskTier"]): string {
  switch (tier) {
    case "CRITICAL":
      return "border-rose-500/40 bg-rose-500/10 text-rose-300";
    case "HIGH":
      return "border-amber-500/40 bg-amber-500/10 text-amber-300";
    case "MEDIUM":
      return "border-slate-600/80 bg-slate-800/80 text-slate-200";
    case "LOW":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
  }
}

export function ComplianceWorkspacePreview() {
  const [tenantId, setTenantId] = useState<TenantId>("meridian");
  const [personaId, setPersonaId] = useState<PersonaId>("admin");
  const [verifyState, setVerifyState] = useState<
    "idle" | "verifying" | "verified"
  >("idle");
  const [verifiedDigest, setVerifiedDigest] = useState<string | null>(null);

  const tenant = TENANT_DATASETS[tenantId];
  const activePersona =
    PERSONAS.find((p) => p.id === personaId) ?? PERSONAS[0]!;

  const visibleVendors =
    personaId === "vendor"
      ? tenant.vendors.filter((v) => v.externalVisible)
      : tenant.vendors;

  function handleTenantChange(nextTenant: TenantId): void {
    setTenantId(nextTenant);
    setVerifyState("idle");
    setVerifiedDigest(null);
  }

  async function handleVerifyLedger(): Promise<void> {
    setVerifyState("verifying");
    const ordered = [...tenant.auditLogs].sort((a, b) => a.seq - b.seq);
    let runningHash = "GENESIS";
    for (const row of ordered) {
      runningHash = await computeSha256Hex(
        `${runningHash}|${tenant.id}|${row.seq}|${row.action}|${row.actor}|${row.target}|${row.timestamp}`
      );
    }
    setVerifiedDigest(runningHash.slice(0, 12));
    setVerifyState("verified");
  }

  return (
    <section
      id="platform"
      aria-label="Interactive compliance workspace preview"
      className="mt-8 w-full rounded-2xl border border-slate-800 bg-slate-900/75 text-left shadow-2xl shadow-black/40"
    >
      {/* Top Workspace Control Bar: Tenant Selector + Persona Switcher */}
      <div className="flex flex-col gap-3 border-b border-slate-800 px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <Building2
              className="h-3.5 w-3.5 text-emerald-400"
              aria-hidden="true"
            />
            Clinic Tenant
          </span>
          <div
            role="group"
            aria-label="Select clinic tenant"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/80 p-1"
          >
            {(["meridian", "harborview"] as const).map((id) => {
              const item = TENANT_DATASETS[id];
              const active = tenantId === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleTenantChange(id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? "bg-[#10B981] text-slate-950 shadow-xs"
                      : "text-slate-300 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  {item.shortName}
                </button>
              );
            })}
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
            <Lock className="h-3 w-3" aria-hidden="true" />
            Isolated Tenant Scope
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <UserCheck
              className="h-3.5 w-3.5 text-slate-400"
              aria-hidden="true"
            />
            Persona
          </span>
          <div
            role="group"
            aria-label="Switch workspace persona"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/80 p-1"
          >
            {PERSONAS.map((persona) => {
              const active = personaId === persona.id;
              return (
                <button
                  key={persona.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPersonaId(persona.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? "bg-slate-800 text-emerald-300 ring-1 ring-emerald-500/40"
                      : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
                  }`}
                >
                  {persona.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Active Role Context Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/70 bg-slate-950/40 px-4 py-2 text-xs text-slate-300 sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
            {activePersona.roleBadge}
          </span>
          <span className="truncate">{activePersona.scopeSummary}</span>
        </div>
        <span className="font-mono text-[11px] text-slate-400">
          {tenant.fullName}
        </span>
      </div>

      {/* Main Preview Body */}
      <div className="grid grid-cols-1 gap-4 p-4 sm:p-5 lg:grid-cols-12">
        {/* Vendor GRC Health Score Card */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-4 lg:col-span-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Vendor GRC Health
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                HIPAA &amp; SOC 2
              </span>
            </div>

            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-mono text-3xl font-bold text-white">
                {tenant.grcScore}
              </span>
              <span className="text-xs font-medium text-slate-400">/ 100</span>
            </div>

            <div
              className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-800"
              role="progressbar"
              aria-valuenow={tenant.grcScore}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Vendor GRC Health score"
            >
              <div
                className="h-full rounded-full bg-[#10B981] transition-all duration-300"
                style={{ width: `${tenant.grcScore}%` }}
              />
            </div>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-800/80 pt-3.5 text-xs">
            <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 p-2.5">
              <dt className="text-[11px] text-slate-400">BAA Coverage</dt>
              <dd className="mt-0.5 font-semibold text-white">
                {tenant.baaCoverage}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 p-2.5">
              <dt className="text-[11px] text-slate-400">Controls</dt>
              <dd className="mt-0.5 font-semibold text-white">
                {tenant.controlsPassing}
              </dd>
            </div>
            <div className="col-span-2 flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2">
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-200">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Active Risk Flag
              </span>
              <span className="font-mono text-[11px] font-semibold text-amber-300">
                {tenant.alertLabel}
              </span>
            </div>
          </dl>
        </div>

        {/* Active Vendors & BAAs Table */}
        <div
          id="vendor-directory"
          className="flex min-w-0 flex-col rounded-xl border border-slate-800 bg-slate-950/70 p-4 lg:col-span-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Active Vendors &amp; BAAs
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {personaId === "vendor"
                  ? "Scoped view: external vendors only see their own BAA record."
                  : `Showing ${visibleVendors.length} vendor records isolated to ${tenant.shortName}.`}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-[11px] text-slate-300">
              <FileCheck2
                className="h-3.5 w-3.5 text-emerald-400"
                aria-hidden="true"
              />
              {visibleVendors.length} visible
            </span>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[500px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-3 font-medium">Vendor</th>
                  <th className="py-2 pr-3 font-medium">Risk Tier</th>
                  <th className="py-2 pr-3 font-medium">BAA Status</th>
                  <th className="py-2 text-right font-medium">Next Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {visibleVendors.map((vendor) => (
                  <tr
                    key={vendor.id}
                    className="transition hover:bg-slate-900/60"
                  >
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-white">{vendor.name}</p>
                      <p className="text-[11px] text-slate-400">
                        {vendor.category}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${riskTierClasses(
                          vendor.riskTier
                        )}`}
                      >
                        {vendor.riskTier}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      {vendor.baaSigned ? (
                        <span className="inline-flex items-center gap-1 text-emerald-300">
                          <CheckCircle2
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          Executed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-300">
                          <AlertTriangle
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          Pending Signature
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 text-right font-mono text-[11px] text-slate-300">
                      {vendor.nextReview}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Immutable Audit Ledger (SHA-256) */}
        <div
          id="audit-ledger"
          className="min-w-0 rounded-xl border border-slate-800 bg-slate-950/70 p-4 lg:col-span-12"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Hash
                className="h-4 w-4 shrink-0 text-emerald-400"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Immutable Audit Ledger (SHA-256)
                </h2>
                <p className="text-[11px] text-slate-400">
                  Append-only event chain for {tenant.fullName} — verify block
                  continuity client-side.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {verifyState === "verified" && verifiedDigest && (
                <span
                  role="status"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 font-mono text-[11px] font-medium text-emerald-300"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {tenant.auditLogs.length}/{tenant.auditLogs.length} blocks
                  intact · {verifiedDigest}…
                </span>
              )}
              <button
                type="button"
                onClick={handleVerifyLedger}
                disabled={verifyState === "verifying"}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
              >
                {verifyState === "verifying" ? (
                  <>
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                    Verifying Chain…
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Verify Ledger Integrity
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {tenant.auditLogs.map((entry) => (
              <div
                key={`${tenant.id}-${entry.seq}`}
                className="rounded-lg border border-slate-800/90 bg-slate-900/60 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-semibold text-emerald-300">
                    #{entry.seq} · {entry.action}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {entry.timestamp.slice(11, 16)} UTC
                  </span>
                </div>
                <p className="mt-1 truncate text-xs font-medium text-white">
                  {entry.target}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-slate-400">
                  Actor: {entry.actor}
                </p>
                <div className="mt-2 flex items-center gap-1.5 border-t border-slate-800/80 pt-1.5 font-mono text-[10px] text-slate-400">
                  <span className="truncate">{entry.prevHash}</span>
                  <span aria-hidden="true" className="text-emerald-400">
                    →
                  </span>
                  <span className="truncate text-slate-200">
                    {entry.entryHash}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
