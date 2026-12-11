"use client";

import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";

export interface VendorRow {
  id: string;
  name: string;
  category: string;
  riskTier: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  status: "ACTIVE" | "UNDER_REVIEW" | "SUSPENDED";
  baaSigned: boolean;
  nextReviewDate: string | null;
}

interface VendorsClientProps {
  initialVendors: VendorRow[];
  canWrite: boolean;
}

const RISK_STYLES: Record<VendorRow["riskTier"], string> = {
  LOW: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  MEDIUM: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  HIGH: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  CRITICAL: "bg-rose-500/15 text-rose-300 border-rose-500/30",
};

export function VendorsClient({
  initialVendors,
  canWrite,
}: VendorsClientProps) {
  const [items, setItems] = useState<VendorRow[]>(initialVendors);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [riskTier, setRiskTier] = useState<VendorRow["riskTier"]>("MEDIUM");
  const [baaSigned, setBaaSigned] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
      setName("");
      setCategory("");
      setBaaSigned(false);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleBaa(v: VendorRow): Promise<void> {
    setError(null);
    const res = await fetch(`/api/vendors/${v.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ baaSigned: !v.baaSigned }),
    });
    const data = (await res.json()) as { vendor?: VendorRow; error?: string };
    if (!res.ok || !data.vendor) {
      setError(data.error ?? "Failed to update vendor");
      return;
    }
    setItems((prev) => prev.map((row) => (row.id === v.id ? data.vendor! : row)));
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
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Vendors</h1>
          <p className="mt-1 text-sm text-slate-400">
            Track third-party clinic vendors, BAA execution, and risk tiers.
          </p>
        </div>
        {!canWrite && (
          <span className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-400">
            Read-only mode (requires <code className="text-slate-200">vendors:write</code>)
          </span>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
          {error}
        </div>
      )}

      {canWrite && (
        <form
          onSubmit={handleCreate}
          className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 sm:grid-cols-5"
        >
          <input
            type="text"
            required
            placeholder="Vendor name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none sm:col-span-2"
          />
          <input
            type="text"
            required
            placeholder="Category (e.g. Cloud EHR)"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          <select
            value={riskTier}
            onChange={(e) => setRiskTier(e.target.value as VendorRow["riskTier"])}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
          >
            <option value="LOW">LOW risk</option>
            <option value="MEDIUM">MEDIUM risk</option>
            <option value="HIGH">HIGH risk</option>
            <option value="CRITICAL">CRITICAL risk</option>
          </select>
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={baaSigned}
                onChange={(e) => setBaaSigned(e.target.checked)}
                className="rounded border-slate-600 bg-slate-950"
              />
              BAA
            </label>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 text-slate-400">
            <tr>
              <th className="px-4 py-3">Vendor</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Risk</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">BAA</th>
              <th className="px-4 py-3">Next Review</th>
              {canWrite && <th className="px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {items.map((v) => (
              <tr key={v.id} className="text-slate-200">
                <td className="px-4 py-3 font-medium text-white">{v.name}</td>
                <td className="px-4 py-3 text-slate-400">{v.category}</td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${RISK_STYLES[v.riskTier]}`}
                  >
                    {v.riskTier}
                  </span>
                </td>
                <td className="px-4 py-3 text-slate-300">{v.status}</td>
                <td className="px-4 py-3">
                  {canWrite ? (
                    <button
                      type="button"
                      onClick={() => handleToggleBaa(v)}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                        v.baaSigned
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {v.baaSigned ? "Signed" : "Missing"}
                    </button>
                  ) : (
                    <span className={v.baaSigned ? "text-emerald-300" : "text-slate-400"}>
                      {v.baaSigned ? "Signed" : "Missing"}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 font-mono text-slate-400">
                  {v.nextReviewDate ?? "—"}
                </td>
                {canWrite && (
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(v.id)}
                      className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:border-rose-500/40 hover:text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
