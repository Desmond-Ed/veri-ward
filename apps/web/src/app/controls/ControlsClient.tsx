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

  async function handleCreateControl(e: FormEvent<HTMLFormElement>): Promise<void> {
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

  async function handleSubmitEvidence(e: FormEvent<HTMLFormElement>): Promise<void> {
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
    const data = (await res.json()) as { evidence?: EvidenceRow; error?: string };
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
    const data = (await res.json()) as { evidence?: EvidenceRow; error?: string };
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
        <h1 className="text-2xl font-semibold text-white">
          Controls &amp; Evidence
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Manage synthetic HIPAA/SOC2 controls and review submitted compliance evidence.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
          {error}
        </div>
      )}

      {canWriteControls && (
        <form
          onSubmit={handleCreateControl}
          className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 sm:grid-cols-4"
        >
          <input
            type="text"
            required
            placeholder="Code (e.g. HIPAA-AC-02)"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          <input
            type="text"
            required
            placeholder="Control title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          <input
            type="text"
            required
            placeholder="Framework"
            value={framework}
            onChange={(e) => setFramework(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Control
          </button>
        </form>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-2 lg:col-span-2">
          {controls.map((c) => {
            const active = c.id === selectedControlId;
            return (
              <div
                key={c.id}
                onClick={() => setSelectedControlId(c.id)}
                className={`cursor-pointer rounded-xl border p-4 transition ${
                  active
                    ? "border-emerald-500/50 bg-slate-900"
                    : "border-slate-800 bg-slate-900/50 hover:border-slate-700"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-emerald-300">
                        {c.code}
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                        {c.framework}
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-amber-300">
                        {c.status}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-medium text-white">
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
                      className="rounded border border-slate-700 p-1.5 text-slate-400 hover:border-rose-500/40 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-sm font-semibold text-white">
            Evidence Checklist
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {controlEvidence.length} item(s) attached to selected control
          </p>

          <div className="mt-4 space-y-3">
            {controlEvidence.map((ev) => (
              <div
                key={ev.id}
                className="rounded-lg border border-slate-800 bg-slate-950/80 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-white">{ev.title}</p>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      ev.status === "APPROVED"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : ev.status === "REJECTED"
                          ? "bg-rose-500/15 text-rose-300"
                          : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {ev.status}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{ev.summary}</p>
                {canReviewEvidence && ev.status === "PENDING" && (
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleReviewEvidence(ev.id, "APPROVED")}
                      className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/30"
                    >
                      <Check className="h-3 w-3" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewEvidence(ev.id, "REJECTED")}
                      className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-2 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/30"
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
            <form onSubmit={handleSubmitEvidence} className="mt-5 space-y-2.5 border-t border-slate-800 pt-4">
              <p className="text-xs font-medium text-slate-300">Submit Evidence</p>
              <input
                type="text"
                required
                placeholder="Evidence title"
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
              <textarea
                required
                rows={2}
                placeholder="Synthetic attestation summary"
                value={evSummary}
                onChange={(e) => setEvSummary(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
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
