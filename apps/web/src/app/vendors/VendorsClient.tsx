"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";

export interface VendorRow {
  id: string;
  name: string;
  category: string;
  riskTier: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  status: "ACTIVE" | "UNDER_REVIEW" | "SUSPENDED";
  baaSigned: boolean;
  nextReviewDate: string | null;
}

export interface VendorControlRow {
  id: string;
  vendorId: string | null;
  code: string;
  title: string;
  framework: string;
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLIANT" | "NON_COMPLIANT";
}

export interface VendorEvidenceRow {
  id: string;
  controlId: string;
  title: string;
  summary: string;
  artifactUrl: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
}

interface VendorsClientProps {
  initialVendors: VendorRow[];
  controls: VendorControlRow[];
  evidence: VendorEvidenceRow[];
  canWrite: boolean;
}

const RISK_STYLES: Record<VendorRow["riskTier"], string> = {
  LOW: "border-emerald-200 bg-emerald-50 text-emerald-700",
  MEDIUM: "border-amber-200 bg-amber-50 text-amber-700",
  HIGH: "border-rose-200 bg-rose-50 text-rose-700",
  CRITICAL: "border-rose-300 bg-rose-100 text-rose-800",
};

function daysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const target = new Date(dateStr).getTime();
  if (Number.isNaN(target)) return null;
  return Math.ceil((target - Date.now()) / (1000 * 60 * 60 * 24));
}

function scoreBarWidthClass(score: number): string {
  if (score >= 95) return "w-full";
  if (score >= 85) return "w-5/6";
  if (score >= 70) return "w-3/4";
  if (score >= 55) return "w-1/2";
  if (score >= 35) return "w-1/3";
  return "w-1/6";
}

export function VendorsClient({
  initialVendors,
  controls,
  evidence,
  canWrite,
}: VendorsClientProps) {
  const [items, setItems] = useState<VendorRow[]>(initialVendors);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialVendors[0]?.id ?? null
  );
  const [drawerTab, setDrawerTab] = useState<"evidence" | "controls">(
    "evidence"
  );
  const [search, setSearch] = useState("");
  const [riskFilter, setRiskFilter] = useState<string>("ALL");
  const [baaFilter, setBaaFilter] = useState<string>("ALL");
  const [showAddForm, setShowAddForm] = useState(false);

  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [riskTier, setRiskTier] = useState<VendorRow["riskTier"]>("MEDIUM");
  const [baaSigned, setBaaSigned] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent): void {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === "Escape") {
        setSelectedId(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function computeVendorScore(v: VendorRow): number {
    const vControls = controls.filter((c) => c.vendorId === v.id);
    const total = vControls.length + 1; // +1 for BAA
    const passed =
      vControls.filter((c) => c.status === "COMPLIANT").length +
      (v.baaSigned ? 1 : 0);
    return Math.round((passed / total) * 100);
  }

  async function handleCreate(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/vendors", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          category,
          riskTier,
          status: "UNDER_REVIEW",
          baaSigned,
        }),
      });
      const data = (await res.json()) as { vendor?: VendorRow; error?: string };
      if (!res.ok || !data.vendor) {
        setError(data.error ?? "Failed to create vendor");
        return;
      }
      setItems((prev) => [data.vendor!, ...prev]);
      setSelectedId(data.vendor.id);
      setName("");
      setCategory("");
      setBaaSigned(false);
      setShowAddForm(false);
      setNotice(`Added ${data.vendor.name} and recorded VENDOR_CREATED audit entry.`);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemediateVendor(v: VendorRow): Promise<void> {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/vendors/${v.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        baaSigned: !v.baaSigned,
        status: !v.baaSigned ? "ACTIVE" : "UNDER_REVIEW",
      }),
    });
    const data = (await res.json()) as { vendor?: VendorRow; error?: string };
    if (!res.ok || !data.vendor) {
      setError(data.error ?? "Failed to update vendor");
      return;
    }
    setItems((prev) =>
      prev.map((row) => (row.id === v.id ? data.vendor! : row))
    );
    setNotice(
      `Updated ${data.vendor.name} (BAA: ${data.vendor.baaSigned ? "Signed" : "Pending"}) and logged to audit chain.`
    );
  }

  async function handleDelete(id: string): Promise<void> {
    setError(null);
    const res = await fetch(`/api/vendors/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      setError(data.error ?? "Failed to delete vendor");
      return;
    }
    setItems((prev) => prev.filter((row) => row.id !== id));
    if (selectedId === id) {
      setSelectedId(null);
    }
  }

  function handleExportCsv(): void {
    const header = "Name,Category,RiskTier,Status,BAASigned,NextReviewDate\n";
    const rows = items
      .map(
        (v) =>
          `"${v.name}","${v.category}",${v.riskTier},${v.status},${v.baaSigned},${v.nextReviewDate ?? ""}`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "veriward-vendors.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const filtered = items.filter((v) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      v.name.toLowerCase().includes(q) ||
      v.category.toLowerCase().includes(q);
    const matchesRisk = riskFilter === "ALL" || v.riskTier === riskFilter;
    const matchesBaa =
      baaFilter === "ALL" ||
      (baaFilter === "SIGNED" && v.baaSigned) ||
      (baaFilter === "PENDING" && !v.baaSigned);
    return matchesSearch && matchesRisk && matchesBaa;
  });

  const selectedVendor = items.find((v) => v.id === selectedId) ?? null;
  const selectedControls = selectedVendor
    ? controls.filter((c) => c.vendorId === selectedVendor.id)
    : [];
  const selectedControlIds = new Set(selectedControls.map((c) => c.id));
  const selectedEvidence = evidence.filter((ev) =>
    selectedControlIds.has(ev.controlId)
  );

  const baaPct =
    items.length > 0
      ? Math.round(
          (items.filter((v) => v.baaSigned).length / items.length) * 100
        )
      : 100;
  const approvedEvidencePct =
    evidence.length > 0
      ? Math.round(
          (evidence.filter((e) => e.status === "APPROVED").length /
            evidence.length) *
            100
        )
      : 100;
  const upcomingCount = items.filter((v) => {
    const d = daysUntil(v.nextReviewDate);
    return !v.baaSigned || (d !== null && d <= 30);
  }).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Vendor Compliance Matrix
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Real-time vendor risk, BAA tracking, and security evidence
            validation · {items.length} Vendors · {controls.length} Controls
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canWrite && (
            <button
              type="button"
              onClick={() => setShowAddForm((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Vendor
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search vendors, categories..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-12 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
          <kbd className="pointer-events-none absolute right-2.5 top-2 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
            ⌘K
          </kbd>
        </div>

        <select
          value={riskFilter}
          onChange={(e) => setRiskFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
        >
          <option value="ALL">Risk: All</option>
          <option value="CRITICAL">Risk: Critical</option>
          <option value="HIGH">Risk: High</option>
          <option value="MEDIUM">Risk: Medium</option>
          <option value="LOW">Risk: Low</option>
        </select>

        <select
          value={baaFilter}
          onChange={(e) => setBaaFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
        >
          <option value="ALL">BAA: All</option>
          <option value="SIGNED">BAA: Signed</option>
          <option value="PENDING">BAA: Pending</option>
        </select>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">Total Vendors</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">
            {items.length}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {
              items.filter(
                (v) => v.riskTier === "HIGH" || v.riskTier === "CRITICAL"
              ).length
            }{" "}
            High / Critical Risk
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">BAA Executed</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">{baaPct}%</p>
          <p className="mt-0.5 text-[11px] font-medium text-emerald-600">
            {items.filter((v) => v.baaSigned).length} / {items.length} Signed
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">Valid Evidence</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">
            {approvedEvidencePct}%
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-emerald-600">
            {evidence.filter((e) => e.status === "APPROVED").length} Verified
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">Action Required</p>
          <p className="mt-1.5 text-2xl font-bold text-amber-600">
            {upcomingCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Missing BAA or due &le; 30d
          </p>
        </div>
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

      {/* Collapsible Add Vendor Form */}
      {canWrite && showAddForm && (
        <form
          onSubmit={handleCreate}
          className="grid gap-3 rounded-xl border border-indigo-200 bg-white p-4 shadow-xs sm:grid-cols-5"
        >
          <input
            type="text"
            required
            placeholder="Vendor name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none sm:col-span-2"
          />
          <input
            type="text"
            required
            placeholder="Category (e.g. Cloud EHR)"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
          <select
            value={riskTier}
            onChange={(e) =>
              setRiskTier(e.target.value as VendorRow["riskTier"])
            }
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
          >
            <option value="LOW">LOW risk</option>
            <option value="MEDIUM">MEDIUM risk</option>
            <option value="HIGH">HIGH risk</option>
            <option value="CRITICAL">CRITICAL risk</option>
          </select>
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={baaSigned}
                onChange={(e) => setBaaSigned(e.target.checked)}
                className="rounded border-slate-300"
              />
              BAA Signed
            </label>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              Save
            </button>
          </div>
        </form>
      )}

      {/* Split Layout: Matrix Table + Slide-Over Evidence Drawer */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div
          className={`overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-2xs ${
            selectedVendor ? "lg:col-span-7" : "lg:col-span-12"
          }`}
        >
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-3">Vendor Name</th>
                <th className="px-4 py-3">Risk Tier</th>
                <th className="px-4 py-3">BAA Status</th>
                <th className="px-4 py-3">Review Expiry</th>
                <th className="px-4 py-3">Compliance Score</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((v) => {
                const score = computeVendorScore(v);
                const days = daysUntil(v.nextReviewDate);
                const active = selectedVendor?.id === v.id;
                return (
                  <tr
                    key={v.id}
                    onClick={() => setSelectedId(v.id)}
                    className={`cursor-pointer transition ${
                      active
                        ? "bg-indigo-50/60 ring-1 ring-inset ring-indigo-300"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-900">{v.name}</p>
                      <p className="text-[11px] text-slate-500">{v.category}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${RISK_STYLES[v.riskTier]}`}
                      >
                        {v.riskTier}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                          v.baaSigned
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-slate-200 bg-slate-100 text-slate-600"
                        }`}
                      >
                        {v.baaSigned ? "Signed" : "Pending"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`font-medium ${
                          days !== null && days <= 30
                            ? "text-rose-600"
                            : "text-slate-600"
                        }`}
                      >
                        {days !== null
                          ? days <= 0
                            ? "Expired"
                            : `${days} days left`
                          : "—"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${scoreBarWidthClass(score)} ${
                              score >= 80
                                ? "bg-emerald-500"
                                : score >= 50
                                  ? "bg-amber-500"
                                  : "bg-rose-500"
                            }`}
                          />
                        </div>
                        <span className="font-semibold text-slate-700">
                          {score}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`font-semibold ${
                          v.status === "ACTIVE" && v.baaSigned
                            ? "text-emerald-600"
                            : "text-amber-600"
                        }`}
                      >
                        {v.status === "ACTIVE" && v.baaSigned
                          ? "Compliant"
                          : "Needs Review"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Right-Hand Slide-Over Evidence Drawer */}
        {selectedVendor && (
          <aside className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
            <div>
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {selectedVendor.name}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Evidence &amp; Compliance Verification ·{" "}
                    {selectedVendor.riskTier} Risk · {selectedVendor.category}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Drawer Tabs */}
              <div className="mt-3 flex gap-4 border-b border-slate-200 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setDrawerTab("evidence")}
                  className={`pb-2.5 transition ${
                    drawerTab === "evidence"
                      ? "border-b-2 border-indigo-600 text-indigo-600"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Evidence &amp; Checklist ({selectedEvidence.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab("controls")}
                  className={`pb-2.5 transition ${
                    drawerTab === "controls"
                      ? "border-b-2 border-indigo-600 text-indigo-600"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Linked Controls ({selectedControls.length})
                </button>
              </div>

              {/* Urgent Remediation Callout */}
              {!selectedVendor.baaSigned && (
                <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <div className="text-xs">
                      <p className="font-semibold text-rose-800">
                        BAA Signature Required
                      </p>
                      <p className="text-[11px] text-rose-700">
                        Execute Business Associate Agreement before production
                        PHI/data sync.
                      </p>
                    </div>
                  </div>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => handleRemediateVendor(selectedVendor)}
                      className="shrink-0 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500"
                    >
                      Mark Signed →
                    </button>
                  )}
                </div>
              )}

              {drawerTab === "evidence" ? (
                <div className="mt-4 space-y-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Compliance Checklist
                    </p>
                    <div className="mt-2 space-y-2">
                      <div className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5">
                        {selectedVendor.baaSigned ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        ) : (
                          <Clock className="h-4 w-4 shrink-0 text-amber-500" />
                        )}
                        <div className="text-xs">
                          <p className="font-semibold text-slate-900">
                            Business Associate Agreement (BAA)
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {selectedVendor.baaSigned
                              ? "Signed & Enforced"
                              : "Awaiting countersignature"}
                          </p>
                        </div>
                      </div>

                      {selectedControls.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5"
                        >
                          {c.status === "COMPLIANT" ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                          ) : (
                            <Clock className="h-4 w-4 shrink-0 text-amber-500" />
                          )}
                          <div className="text-xs">
                            <p className="font-semibold text-slate-900">
                              {c.code} · {c.title}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {c.framework} · {c.status}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Uploaded Evidence
                    </p>
                    <div className="mt-2 space-y-2">
                      {selectedEvidence.length === 0 ? (
                        <p className="rounded-lg border border-dashed border-slate-200 p-3 text-center text-xs text-slate-400">
                          No evidence artifacts uploaded for this vendor yet.
                        </p>
                      ) : (
                        selectedEvidence.map((ev) => (
                          <div
                            key={ev.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-rose-50 text-rose-600">
                                <FileText className="h-4 w-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-slate-900">
                                  {ev.title}
                                </p>
                                <p className="truncate text-[11px] text-slate-500">
                                  {ev.summary}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-semibold ${
                                ev.status === "APPROVED"
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  : "border-amber-200 bg-amber-50 text-amber-700"
                              }`}
                            >
                              {ev.status === "APPROVED"
                                ? "✓ VERIFIED"
                                : ev.status}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-4 space-y-2">
                  {selectedControls.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No controls directly linked to this vendor.
                    </p>
                  ) : (
                    selectedControls.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-lg border border-slate-200 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold text-indigo-600">
                            {c.code}
                          </span>
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            {c.status}
                          </span>
                        </div>
                        <p className="mt-1 font-medium text-slate-900">
                          {c.title}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Sticky Footer CTAs */}
            <div className="mt-6 flex items-center gap-2 border-t border-slate-100 pt-4">
              {canWrite ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleRemediateVendor(selectedVendor)}
                    className="flex-1 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-500"
                  >
                    {selectedVendor.baaSigned
                      ? "Request Remediation Update"
                      : "Execute BAA & Activate"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(selectedVendor.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:border-rose-300 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </>
              ) : (
                <p className="text-xs text-slate-500">
                  Read-only access (requires <code>vendors:write</code> to
                  remediate).
                </p>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
