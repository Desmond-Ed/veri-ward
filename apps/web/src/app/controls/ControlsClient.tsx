"use client";

import { useState, type FormEvent } from "react";
import { Check, Plus, Trash2, X } from "lucide-react";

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
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [framework, setFramework] = useState("HIPAA-SYNTH");
  const [evTitle, setEvTitle] = useState("");
  const [evSummary, setEvSummary] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function handleCreateControl(
    e: FormEvent<HTMLFormElement>
  ): Promise<void> {
    e.preventDefault();
    setError(null);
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
  }

  async function handleDeleteControl(id: string): Promise<void> {
    setError(null);
    const res = await fetch(`/api/controls/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      setError(data.error ?? "Failed to delete control");
      return;
    }
    setControls((prev) => prev.filter((c) => c.id !== id));
    setEvidence((prev) => prev.filter((ev) => ev.controlId !== id));
  }

  async function handleSubmitEvidence(
    e: FormEvent<HTMLFormElement>
  ): Promise<void> {
    e.preventDefault();
    if (!selectedControlId) return;
    setError(null);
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
  }

  async function handleReviewEvidence(
    id: string,
    status: "APPROVED" | "REJECTED"
  ): Promise<void> {
    setError(null);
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
  }

  const controlEvidence = evidence.filter(
    (ev) => ev.controlId === selectedControlId
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Controls &amp; Evidence
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          Manage synthetic HIPAA/SOC 2 controls and review submitted compliance
          evidence.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {canWriteControls && (
        <form
          onSubmit={handleCreateControl}
          className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:grid-cols-4"
        >
          <input
            type="text"
            required
            placeholder="Code (e.g. HIPAA-AC-02)"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
          <input
            type="text"
            required
            placeholder="Control title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
          <input
            type="text"
            required
            placeholder="Framework"
            value={framework}
            onChange={(e) => setFramework(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-500"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Control
          </button>
        </form>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-2.5 lg:col-span-2">
          {controls.map((c) => {
            const active = c.id === selectedControlId;
            return (
              <div
                key={c.id}
                onClick={() => setSelectedControlId(c.id)}
                className={`cursor-pointer rounded-xl border bg-white p-4 shadow-2xs transition ${
                  active
                    ? "border-indigo-400 ring-1 ring-indigo-200"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-indigo-600">
                        {c.code}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                        {c.framework}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                          c.status === "COMPLIANT"
                            ? "bg-emerald-50 text-emerald-700"
                            : c.status === "NON_COMPLIANT"
                              ? "bg-rose-50 text-rose-700"
                              : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-slate-900">
                      {c.title}
                    </p>
                  </div>
                  {canWriteControls && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteControl(c.id);
                      }}
                      className="rounded border border-slate-200 p-1.5 text-slate-400 hover:border-rose-300 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <h2 className="text-sm font-bold text-slate-900">
            Evidence Checklist
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {controlEvidence.length} item(s) attached to selected control
          </p>

          <div className="mt-4 space-y-3">
            {controlEvidence.map((ev) => (
              <div
                key={ev.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-900">
                    {ev.title}
                  </p>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      ev.status === "APPROVED"
                        ? "bg-emerald-100 text-emerald-700"
                        : ev.status === "REJECTED"
                          ? "bg-rose-100 text-rose-700"
                          : "bg-amber-100 text-amber-700"
                    }`}
                  >
                    {ev.status}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-600">{ev.summary}</p>
                {canReviewEvidence && ev.status === "PENDING" && (
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleReviewEvidence(ev.id, "APPROVED")}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                    >
                      <Check className="h-3 w-3" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewEvidence(ev.id, "REJECTED")}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      <X className="h-3 w-3" />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {canSubmitEvidence && selectedControlId && (
            <form
              onSubmit={handleSubmitEvidence}
              className="mt-5 space-y-2.5 border-t border-slate-100 pt-4"
            >
              <p className="text-xs font-semibold text-slate-700">
                Submit Evidence
              </p>
              <input
                type="text"
                required
                placeholder="Evidence title"
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
              <textarea
                required
                rows={2}
                placeholder="Synthetic attestation summary"
                value={evSummary}
                onChange={(e) => setEvSummary(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                Submit for Review
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
