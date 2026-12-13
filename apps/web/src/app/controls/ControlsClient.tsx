"use client";

import { useState, type FormEvent } from "react";
import { Check, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";

export interface ControlRow {
  id: string;
  code: string;
  title: string;
  framework: string;
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLIANT" | "NON_COMPLIANT";
  dueDate: string | null;
}

export interface EvidenceRow {
  id: string;
  controlId: string;
  title: string;
  summary: string;
  artifactUrl: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
}

interface ControlsClientProps {
  initialControls: ControlRow[];
  initialEvidence: EvidenceRow[];
  canWriteControls: boolean;
  canSubmitEvidence: boolean;
  canReviewEvidence: boolean;
}

type StatusFilter = "ALL" | ControlRow["status"];

export function ControlsClient({
  initialControls,
  initialEvidence,
  canWriteControls,
  canSubmitEvidence,
  canReviewEvidence,
}: ControlsClientProps) {
  const [controls, setControls] = useState<ControlRow[]>(initialControls);
  const [evidence, setEvidence] = useState<EvidenceRow[]>(initialEvidence);
  const [selectedControlId, setSelectedControlId] = useState<string>(
    initialControls[0]?.id ?? ""
  );
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [framework, setFramework] = useState("HIPAA-SYNTH");
  const [evTitle, setEvTitle] = useState("");
  const [evSummary, setEvSummary] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleCreateControl(
    e: FormEvent<HTMLFormElement>
  ): Promise<void> {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const res = await fetch("/api/controls", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code, title, framework, status: "IN_PROGRESS" }),
    });
    const data = (await res.json()) as { control?: ControlRow; error?: string };
    if (!res.ok || !data.control) {
      setError(data.error ?? "Failed to create control");
      return;
    }
    setControls((prev) => [data.control!, ...prev]);
    setSelectedControlId(data.control.id);
    setCode("");
    setTitle("");
    setNotice(
      `Created control ${data.control.code} and recorded CONTROL_CREATED audit entry.`
    );
  }

  async function handleDeleteControl(id: string): Promise<void> {
    setError(null);
    setNotice(null);
    const target = controls.find((c) => c.id === id);
    const res = await fetch(`/api/controls/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      setError(data.error ?? "Failed to delete control");
      return;
    }
    const nextControls = controls.filter((c) => c.id !== id);
    setControls(nextControls);
    setEvidence((prev) => prev.filter((ev) => ev.controlId !== id));
    setConfirmDeleteId(null);
    if (selectedControlId === id) {
      setSelectedControlId(nextControls[0]?.id ?? "");
    }
    if (target) {
      setNotice(
        `Deleted control ${target.code} and recorded CONTROL_DELETED audit entry.`
      );
    }
  }

  async function handleSubmitEvidence(
    e: FormEvent<HTMLFormElement>
  ): Promise<void> {
    e.preventDefault();
    if (!selectedControlId) return;
    setError(null);
    setNotice(null);
    const res = await fetch("/api/evidence", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        controlId: selectedControlId,
        title: evTitle,
        summary: evSummary,
      }),
    });
    const data = (await res.json()) as {
      evidence?: EvidenceRow;
      error?: string;
    };
    if (!res.ok || !data.evidence) {
      setError(data.error ?? "Failed to submit evidence");
      return;
    }
    setEvidence((prev) => [data.evidence!, ...prev]);
    setEvTitle("");
    setEvSummary("");
    setNotice(
      `Submitted "${data.evidence.title}" for compliance review (EVIDENCE_SUBMITTED logged).`
    );
  }

  async function handleReviewEvidence(
    id: string,
    status: "APPROVED" | "REJECTED"
  ): Promise<void> {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/evidence/${id}/review`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const data = (await res.json()) as {
      evidence?: EvidenceRow;
      error?: string;
    };
    if (!res.ok || !data.evidence) {
      setError(data.error ?? "Failed to review evidence");
      return;
    }
    setEvidence((prev) =>
      prev.map((ev) => (ev.id === id ? data.evidence! : ev))
    );
    setNotice(
      `Marked evidence "${data.evidence.title}" as ${status} (EVIDENCE_REVIEWED logged).`
    );
  }

  const filteredControls = controls.filter((c) => {
    if (statusFilter !== "ALL" && c.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.code.toLowerCase().includes(q) ||
      c.title.toLowerCase().includes(q) ||
      c.framework.toLowerCase().includes(q)
    );
  });

  const selectedControl =
    controls.find((c) => c.id === selectedControlId) ?? null;
  const controlEvidence = evidence.filter(
    (ev) => ev.controlId === selectedControlId
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Controls &amp; Evidence
        </h1>
        <p className="mt-1 text-xs text-slate-600">
          Manage synthetic HIPAA &amp; SOC 2 controls and review submitted
          compliance evidence · {controls.length} controls · {evidence.length}{" "}
          evidence items
        </p>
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

      {canWriteControls && (
        <form
          onSubmit={handleCreateControl}
          aria-label="Add compliance control"
          className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:grid-cols-4"
        >
          <input
            type="text"
            aria-label="Control code"
            required
            placeholder="Code (e.g. HIPAA-AC-02)"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white"
          />
          <input
            type="text"
            aria-label="Control title"
            required
            placeholder="Control title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white"
          />
          <input
            type="text"
            aria-label="Compliance framework"
            required
            placeholder="Framework"
            value={framework}
            onChange={(e) => setFramework(e.target.value)}
            className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white"
          />
          <button
            type="submit"
            className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Control
          </button>
        </form>
      )}

      {/* Search & Status Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search compliance controls"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search controls by code or title…"
            className="min-h-9 w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-500"
          />
        </div>

        <div
          role="group"
          aria-label="Filter controls by status"
          className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-white p-0.5 text-xs"
        >
          {(
            [
              ["ALL", "All"],
              ["COMPLIANT", "Compliant"],
              ["IN_PROGRESS", "In Progress"],
              ["NON_COMPLIANT", "Non-Compliant"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setStatusFilter(val)}
              className={`min-h-8 rounded-md px-3 py-1 font-medium transition ${
                statusFilter === val
                  ? "bg-slate-900 text-white"
                  : "text-slate-700 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-2.5 lg:col-span-2">
          {filteredControls.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-2xs">
              <p className="text-sm font-semibold text-slate-900">
                No controls match your filter
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Clear the search or switch status filter to view all tenant
                controls.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("ALL");
                }}
                className="mt-4 inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset filters
              </button>
            </div>
          ) : (
            filteredControls.map((c) => {
              const active = c.id === selectedControlId;
              const isConfirming = confirmDeleteId === c.id;
              return (
                <div
                  key={c.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={active}
                  onClick={() => setSelectedControlId(c.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedControlId(c.id);
                    }
                  }}
                  className={`cursor-pointer rounded-xl border bg-white p-4 shadow-2xs transition ${
                    active
                      ? "border-indigo-400 ring-1 ring-indigo-200"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-indigo-700">
                          {c.code}
                        </span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                          {c.framework}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                            c.status === "COMPLIANT"
                              ? "bg-emerald-50 text-emerald-800"
                              : c.status === "NON_COMPLIANT"
                                ? "bg-rose-50 text-rose-800"
                                : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {c.status}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-slate-900">
                        {c.title}
                      </p>
                    </div>

                    {canWriteControls &&
                      (isConfirming ? (
                        <div
                          className="flex shrink-0 items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-8 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteControl(c.id)}
                            className="min-h-8 rounded bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
                          >
                            Delete
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete control ${c.code}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(c.id);
                          }}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-500 transition hover:border-rose-300 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ))}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <aside
          aria-label="Evidence checklist"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
        >
          <h2 className="text-sm font-bold text-slate-900">
            Evidence Checklist
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            {selectedControl ? (
              <>
                <span className="font-mono font-semibold text-indigo-700">
                  {selectedControl.code}
                </span>{" "}
                · {controlEvidence.length} item(s) attached
              </>
            ) : (
              "Select a control to inspect evidence"
            )}
          </p>

          <div className="mt-4 space-y-3">
            {controlEvidence.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-600">
                No evidence artifacts submitted for this control yet.
              </p>
            ) : (
              controlEvidence.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900">
                      {ev.title}
                    </p>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        ev.status === "APPROVED"
                          ? "bg-emerald-100 text-emerald-800"
                          : ev.status === "REJECTED"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {ev.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{ev.summary}</p>
                  {canReviewEvidence && ev.status === "PENDING" && (
                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleReviewEvidence(ev.id, "APPROVED")}
                        className="inline-flex min-h-8 items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewEvidence(ev.id, "REJECTED")}
                        className="inline-flex min-h-8 items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {canSubmitEvidence && selectedControlId && (
            <form
              onSubmit={handleSubmitEvidence}
              aria-label="Submit compliance evidence"
              className="mt-5 space-y-2.5 border-t border-slate-100 pt-4"
            >
              <p className="text-xs font-semibold text-slate-800">
                Submit Evidence
              </p>
              <input
                type="text"
                aria-label="Evidence title"
                required
                placeholder="Evidence title"
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                className="min-h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white"
              />
              <textarea
                aria-label="Synthetic attestation summary"
                required
                rows={2}
                placeholder="Synthetic attestation summary"
                value={evSummary}
                onChange={(e) => setEvSummary(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white"
              />
              <button
                type="submit"
                className="min-h-9 w-full rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
              >
                Submit for Review
              </button>
            </form>
          )}
        </aside>
      </div>
    </div>
  );
}
