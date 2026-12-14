"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Plus,
  RotateCcw,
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
  LOW: "border-emerald-200 bg-emerald-50 text-emerald-800",
  MEDIUM: "border-amber-200 bg-amber-50 text-amber-800",
  HIGH: "border-rose-200 bg-rose-50 text-rose-800",
  CRITICAL: "border-rose-300 bg-rose-100 text-rose-900",
};

function daysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const target = new Date(dateStr).getTime();
  if (Number.isNaN(target)) return null;
  return Math.ceil((target - Date.now()) / (1000 * 60 * 60 * 24));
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
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [riskTier, setRiskTier] = useState<VendorRow["riskTier"]>("MEDIUM");
  const [baaSigned, setBaaSigned] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("focus") === "search") {
      searchInputRef.current?.focus();
    }
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent): void {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === "Escape") {
        if (confirmDeleteId) {
          setConfirmDeleteId(null);
        } else {
          setSelectedId(null);
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmDeleteId]);

  function computeVendorScore(v: VendorRow): number {
    const vControls = controls.filter((c) => c.vendorId === v.id);
    const total = vControls.length + 1;
    const passed =
      vControls.filter((c) => c.status === "COMPLIANT").length +
      (v.baaSigned ? 1 : 0);
    return Math.round((passed / total) * 100);
  }

  function resetFilters(): void {
    setSearch("");
    setRiskFilter("ALL");
    setBaaFilter("ALL");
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
      setNotice(
        `Added ${data.vendor.name} and recorded VENDOR_CREATED audit entry.`
      );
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
    setNotice(null);
    const target = items.find((row) => row.id === id);
    const res = await fetch(`/api/vendors/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      setError(data.error ?? "Failed to delete vendor");
      return;
    }
    setItems((prev) => prev.filter((row) => row.id !== id));
    setConfirmDeleteId(null);
    if (selectedId === id) {
      setSelectedId(null);
    }
    if (target) {
      setNotice(`Removed ${target.name} and recorded VENDOR_DELETED audit entry.`);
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

  const hasActiveFilters =
    search.trim().length > 0 || riskFilter !== "ALL" || baaFilter !== "ALL";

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
          <p className="mt-1 text-xs text-slate-600">
            Real-time vendor risk, BAA tracking, and security evidence
            validation · {items.length} Vendors · {controls.length} Controls
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canWrite && (
            <button
              type="button"
              onClick={() => setShowAddForm((s) => !s)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {showAddForm ? "Close Form" : "Add Vendor"}
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
        <div className="relative min-w-[200px] flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            aria-label="Search vendors or categories"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search vendors, categories…"
            className="min-h-9 w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-12 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white"
          />
          <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
            ⌘K
          </kbd>
        </div>

        <select
          aria-label="Filter by risk tier"
          value={riskFilter}
          onChange={(e) => setRiskFilter(e.target.value)}
          className="min-h-9 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500"
        >
          <option value="ALL">Risk: All</option>
          <option value="CRITICAL">Risk: Critical</option>
          <option value="HIGH">Risk: High</option>
          <option value="MEDIUM">Risk: Medium</option>
          <option value="LOW">Risk: Low</option>
        </select>

        <select
          aria-label="Filter by BAA status"
          value={baaFilter}
          onChange={(e) => setBaaFilter(e.target.value)}
          className="min-h-9 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500"
        >
          <option value="ALL">BAA: All</option>
          <option value="SIGNED">BAA: Signed</option>
          <option value="PENDING">BAA: Pending</option>
        </select>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-600">Total Vendors</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">
            {items.length}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            {
              items.filter(
                (v) => v.riskTier === "HIGH" || v.riskTier === "CRITICAL"
              ).length
            }{" "}
            High / Critical Risk
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-600">BAA Executed</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">{baaPct}%</p>
          <p className="mt-0.5 text-xs font-medium text-emerald-700">
            {items.filter((v) => v.baaSigned).length} / {items.length} Signed
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-600">Valid Evidence</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">
            {approvedEvidencePct}%
          </p>
          <p className="mt-0.5 text-xs font-medium text-emerald-700">
            {evidence.filter((e) => e.status === "APPROVED").length} Verified
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-600">Action Required</p>
          <p className="mt-1.5 text-2xl font-bold text-amber-700">
            {upcomingCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            Missing BAA or due &le; 30d
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
        >
          {notice}
        </div>
      )}

      {/* Collapsible Add Vendor Form */}
      {canWrite && showAddForm && (
        <form
          onSubmit={handleCreate}
          aria-label="Add new vendor"
          className="grid gap-3 rounded-xl border border-indigo-200 bg-white p-4 shadow-xs sm:grid-cols-5"
        >
          <input
            type="text"
            aria-label="Vendor name"
            required
            placeholder="Vendor name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white sm:col-span-2"
          />
          <input
            type="text"
            aria-label="Vendor category"
            required
            placeholder="Category (e.g. Cloud EHR)"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white"
          />
          <select
            aria-label="Vendor risk tier"
            value={riskTier}
            onChange={(e) =>
              setRiskTier(e.target.value as VendorRow["riskTier"])
            }
            className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500"
          >
            <option value="LOW">LOW risk</option>
            <option value="MEDIUM">MEDIUM risk</option>
            <option value="HIGH">HIGH risk</option>
            <option value="CRITICAL">CRITICAL risk</option>
          </select>
          <div className="flex items-center justify-between gap-2">
            <label className="flex min-h-9 cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={baaSigned}
                onChange={(e) => setBaaSigned(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              BAA Signed
            </label>
            <button
              type="submit"
              disabled={busy}
              className="min-h-9 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {busy ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      )}

      {/* Split Layout: Matrix Table + Slide-Over Evidence Drawer */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div
          className={`min-w-0 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-2xs ${
            selectedVendor ? "lg:col-span-7" : "lg:col-span-12"
          }`}
        >
          {filtered.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold text-slate-900">
                {items.length === 0
                  ? "No vendors registered in this tenant"
                  : "No vendors match your filters"}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {items.length === 0
                  ? "Add a third-party vendor to begin tracking BAAs and security controls."
                  : "Try clearing or broadening your search and risk/BAA filters."}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset all filters
                </button>
              )}
            </div>
          ) : (
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Vendor Name
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Risk Tier
                  </th>
                  <th scope="col" className="px-4 py-3">
                    BAA Status
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Review Expiry
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Compliance Score
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Status
                  </th>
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
                      tabIndex={0}
                      aria-selected={active}
                      onClick={() => {
                        setSelectedId(v.id);
                        setConfirmDeleteId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedId(v.id);
                          setConfirmDeleteId(null);
                        }
                      }}
                      className={`cursor-pointer transition ${
                        active
                          ? "bg-indigo-50/60 ring-1 ring-inset ring-indigo-300"
                          : "hover:bg-slate-50"
                      }`}
                    >
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-900">{v.name}</p>
                        <p className="text-[11px] text-slate-600">
                          {v.category}
                        </p>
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
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-slate-200 bg-slate-100 text-slate-700"
                          }`}
                        >
                          {v.baaSigned ? "Signed" : "Pending"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`font-medium ${
                            days !== null && days <= 30
                              ? "text-rose-700"
                              : "text-slate-700"
                          }`}
                        >
                          {days !== null
                            ? days <= 0
                              ? "Expired"
                              : `${days} days left`
                            : "-"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-200">
                            <div
                              className={`h-full rounded-full ${
                                score >= 80
                                  ? "bg-emerald-500"
                                  : score >= 50
                                    ? "bg-amber-500"
                                    : "bg-rose-500"
                              }`}
                              style={{ width: `${score}%` }}
                            />
                          </div>
                          <span className="font-semibold text-slate-800">
                            {score}%
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`font-semibold ${
                            v.status === "ACTIVE" && v.baaSigned
                              ? "text-emerald-700"
                              : "text-amber-700"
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
          )}
        </div>

        {/* Right-Hand Detail Evidence Drawer */}
        {selectedVendor && (
          <aside
            aria-label={`Details for ${selectedVendor.name}`}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5"
          >
            <div>
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {selectedVendor.name}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Evidence &amp; Compliance Verification ·{" "}
                    {selectedVendor.riskTier} Risk · {selectedVendor.category}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close vendor details"
                  onClick={() => setSelectedId(null)}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Drawer Tabs */}
              <div
                role="tablist"
                aria-label="Vendor inspection sections"
                className="mt-3 flex gap-4 border-b border-slate-200 text-xs font-semibold"
              >
                <button
                  role="tab"
                  aria-selected={drawerTab === "evidence"}
                  type="button"
                  onClick={() => setDrawerTab("evidence")}
                  className={`min-h-9 pb-2 transition ${
                    drawerTab === "evidence"
                      ? "border-b-2 border-indigo-600 text-indigo-700"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Evidence &amp; Checklist ({selectedEvidence.length})
                </button>
                <button
                  role="tab"
                  aria-selected={drawerTab === "controls"}
                  type="button"
                  onClick={() => setDrawerTab("controls")}
                  className={`min-h-9 pb-2 transition ${
                    drawerTab === "controls"
                      ? "border-b-2 border-indigo-600 text-indigo-700"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Linked Controls ({selectedControls.length})
                </button>
              </div>

              {/* Urgent Remediation Callout */}
              {!selectedVendor.baaSigned && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3">
                  <div className="flex items-start gap-2">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-rose-700"
                      aria-hidden="true"
                    />
                    <div className="text-xs">
                      <p className="font-semibold text-rose-900">
                        BAA Signature Required
                      </p>
                      <p className="text-[11px] text-rose-800">
                        Execute Business Associate Agreement before production
                        PHI/data sync.
                      </p>
                    </div>
                  </div>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => handleRemediateVendor(selectedVendor)}
                      className="min-h-8 shrink-0 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      Mark Signed →
                    </button>
                  )}
                </div>
              )}

              {drawerTab === "evidence" ? (
                <div className="mt-4 space-y-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                      Compliance Checklist
                    </p>
                    <div className="mt-2 space-y-2">
                      <div className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5">
                        {selectedVendor.baaSigned ? (
                          <CheckCircle2
                            className="h-4 w-4 shrink-0 text-emerald-600"
                            aria-hidden="true"
                          />
                        ) : (
                          <Clock
                            className="h-4 w-4 shrink-0 text-amber-600"
                            aria-hidden="true"
                          />
                        )}
                        <div className="text-xs">
                          <p className="font-semibold text-slate-900">
                            Business Associate Agreement (BAA)
                          </p>
                          <p className="text-[11px] text-slate-600">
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
                            <CheckCircle2
                              className="h-4 w-4 shrink-0 text-emerald-600"
                              aria-hidden="true"
                            />
                          ) : (
                            <Clock
                              className="h-4 w-4 shrink-0 text-amber-600"
                              aria-hidden="true"
                            />
                          )}
                          <div className="text-xs">
                            <p className="font-semibold text-slate-900">
                              {c.code} · {c.title}
                            </p>
                            <p className="text-[11px] text-slate-600">
                              {c.framework} · {c.status}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                      Uploaded Evidence
                    </p>
                    <div className="mt-2 space-y-2">
                      {selectedEvidence.length === 0 ? (
                        <p className="rounded-lg border border-dashed border-slate-200 p-3 text-center text-xs text-slate-600">
                          No evidence artifacts uploaded for this vendor yet.
                        </p>
                      ) : (
                        selectedEvidence.map((ev) => (
                          <div
                            key={ev.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-rose-50 text-rose-700">
                                <FileText
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-slate-900">
                                  {ev.title}
                                </p>
                                <p className="truncate text-[11px] text-slate-600">
                                  {ev.summary}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-semibold ${
                                ev.status === "APPROVED"
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                  : "border-amber-200 bg-amber-50 text-amber-800"
                              }`}
                            >
                              {ev.status === "APPROVED"
                                ? "VERIFIED"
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
                    <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-600">
                      No controls directly linked to this vendor.
                    </p>
                  ) : (
                    selectedControls.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-lg border border-slate-200 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold text-indigo-700">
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

            {/* Sticky Footer CTAs with Two-Step Destructive Confirmation */}
            <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
              {canWrite ? (
                confirmDeleteId === selectedVendor.id ? (
                  <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2">
                    <span className="text-xs font-semibold text-rose-900">
                      Remove {selectedVendor.name}?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-8 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(selectedVendor.id)}
                        className="min-h-8 rounded-md bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                      >
                        Confirm Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleRemediateVendor(selectedVendor)}
                      className="min-h-9 flex-1 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-500"
                    >
                      {selectedVendor.baaSigned
                        ? "Mark BAA Pending Review"
                        : "Execute BAA & Activate"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(selectedVendor.id)}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-rose-300 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  </>
                )
              ) : (
                <p className="text-xs text-slate-600">
                  Read-only access (requires{" "}
                  <code className="font-mono text-slate-800">
                    vendors:write
                  </code>{" "}
                  to remediate).
                </p>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
