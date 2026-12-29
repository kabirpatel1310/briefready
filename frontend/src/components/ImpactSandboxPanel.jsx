import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, FlaskConical, Minus, Plus, X, XCircle } from "lucide-react";
import { previewImpactSandbox } from "../api";
import { listProposals, saveProposals } from "../history/proposals.js";
import { proposalIsStale } from "../utils/workspaceSafety.js";

const TOPIC_OPTIONS = [
  "features",
  "payments",
  "accounts",
  "platform",
  "integrations",
  "deadline",
  "budget",
  "hosting",
  "maintenance",
  "pages",
  "content",
  "style",
  "goal",
  "audience",
];

function makeProposalId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `prop-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `prop-${Date.now()}`;
}

export default function ImpactSandboxPanel({
  projectId = null,
  revision = null,
  analysis,
  approved = false,
  currentVersionId = null,
  currentVersionNumber = 1,
  onProposalCreated,
  onAcceptProposal,
  onRejectProposal,
}) {
  const [action, setAction] = useState("add");
  const [topic, setTopic] = useState("payments");
  const [value, setValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(null);
  const [proposals, setProposals] = useState(() => listProposals(projectId));

  // Project isolation (Q04) & reload persistence (Q12): always reload proposals scoped to active projectId.
  useEffect(() => {
    setProposals(listProposals(projectId));
    setPreview(null);
    setError("");
  }, [projectId]);

  if (!analysis) return null;

  async function handleRun(e) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const data = await previewImpactSandbox({
        claims: analysis.claims ?? [],
        excluded: analysis.excluded ?? [],
        action,
        topic,
        value,
        baseline_status: approved ? "approved" : "draft",
        request_type: analysis.request_type || null,
      });
      setPreview({
        ...data,
        _action: action,
        _topic: topic,
        _value: value.trim(),
        _base_version_id: currentVersionId,
        _base_revision: revision,
        _base_version_number: currentVersionNumber,
      });
    } catch (err) {
      setError(err?.message || "Could not run what-if simulation.");
    } finally {
      setLoading(false);
    }
  }

  function persistProposals(next) {
    if (projectId && !saveProposals(projectId, next)) {
      setError("Could not save proposals in this browser.");
      return false;
    }
    setProposals(next);
    return true;
  }

  function handleCreateProposal() {
    if (
      !preview ||
      (revision != null &&
        proposalIsStale(
          { base_version_id: preview._base_version_id, base_revision: preview._base_revision },
          currentVersionId,
          revision
        ))
    ) {
      setError("Run the preview on the current saved version first.");
      return;
    }
    const prop = {
      proposal_id: makeProposalId(),
      project_id: projectId,
      action: preview._action,
      topic: preview._topic,
      value: preview._value,
      proposed_label: preview.proposed_label,
      base_version_id: preview._base_version_id,
      base_revision: preview._base_revision,
      base_version_number: preview._base_version_number,
      added_nodes: preview.added_nodes ?? [],
      removed_nodes: preview.removed_nodes ?? [],
      impact_reasons: preview.impact_reasons ?? [],
      status: "proposed",
      created_at: new Date().toISOString(),
    };
    if (!persistProposals([prop, ...proposals])) return;
    setPreview(null);
    setError("");
    onProposalCreated?.(prop);
  }

  function isProposalStale(prop) {
    if (revision != null && prop.base_revision != null) {
      return proposalIsStale(prop, currentVersionId, revision);
    }
    return Boolean(prop.base_version_id && currentVersionId && prop.base_version_id !== currentVersionId);
  }

  function handleAccept(prop) {
    if (prop.status !== "proposed") return;
    if (prop.project_id && projectId && prop.project_id !== projectId) {
      setError("This proposal belongs to a different project and cannot be accepted here.");
      return;
    }
    if (isProposalStale(prop)) {
      setError(
        `Proposal "${prop.value}" is stale (created on v${prop.base_version_number}, current is v${currentVersionNumber}). Re-run the preview on the current version before accepting.`
      );
      return;
    }
    setError("");
    try {
      const ok = onAcceptProposal ? onAcceptProposal(prop) : true;
      if (ok !== false) {
        persistProposals(
          proposals.map((p) => (p.proposal_id === prop.proposal_id ? { ...p, status: "accepted" } : p))
        );
      }
    } catch (err) {
      setError(err?.message || "Could not apply this proposal.");
    }
  }

  function handleReject(prop) {
    if (prop.status !== "proposed") return;
    if (prop.project_id && projectId && prop.project_id !== projectId) {
      setError("This proposal belongs to a different project and cannot be rejected here.");
      return;
    }
    setError("");
    if (
      !persistProposals(
        proposals.map((p) => (p.proposal_id === prop.proposal_id ? { ...p, status: "rejected" } : p))
      )
    ) {
      return;
    }
    onRejectProposal?.(prop);
  }

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[#0A0A0A]">What-if impact sandbox</h3>
            <span className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-[#434655]">
              Preview only
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#434655]">
            Simulate adding, removing, or making a requirement optional without modifying your saved brief. Create a proposal only if you want to formally accept or reject the change.
          </p>
        </div>
        {preview && (
          <button
            type="button"
            onClick={() => setPreview(null)}
            className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full border border-slate-300 bg-white px-3 text-xs font-semibold text-[#191B23] hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Discard preview
          </button>
        )}
      </div>

      <form onSubmit={handleRun} className="grid gap-2 sm:grid-cols-[140px_150px_1fr_auto]">
        <select
          aria-label="Hypothetical action"
          value={action}
          onChange={(e) => setAction(e.target.value)}
          className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-[#0A0A0A] focus:border-[#0876ed] focus:outline-none focus:ring-2 focus:ring-[#0876ed]/25"
        >
          <option value="add">Add</option>
          <option value="remove">Remove</option>
          <option value="toggle_optional">Mark optional</option>
        </select>

        <select
          aria-label="Requirement topic"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold capitalize text-[#0A0A0A] focus:border-[#0876ed] focus:outline-none focus:ring-2 focus:ring-[#0876ed]/25"
        >
          {TOPIC_OPTIONS.map((t) => (
            <option key={t} value={t}>{t.replace(/_/g, " ")}</option>
          ))}
        </select>

        <input
          type="text"
          aria-label="Hypothetical requirement value"
          placeholder="e.g. Stripe payments, dark mode, iOS app"
          maxLength={200}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-[#0A0A0A] focus:border-[#0876ed] focus:outline-none focus:ring-2 focus:ring-[#0876ed]/25"
        />

        <button
          type="submit"
          disabled={loading || !value.trim()}
          className="inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-full bg-[#0A0A0A] px-4 text-xs font-semibold text-white hover:bg-[#191B23] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
        >
          {loading ? "Simulating…" : "Preview impact"}
        </button>
      </form>

      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-900">
          {error}
        </p>
      )}

      {preview && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-bold text-blue-900">
                Hypothetical · Proposed label: {preview.proposed_label}
              </span>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-900">
                Baseline mutated: {preview.mutates_snapshot ? "Yes" : "No"}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCreateProposal}
              className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full bg-[#2563EB] px-3.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
            >
              Create proposal
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="font-bold text-[#0A0A0A]">Added nodes ({preview.added_nodes.length})</p>
              {preview.added_nodes.length ? (
                <ul className="mt-1 space-y-1 text-emerald-900">
                  {preview.added_nodes.map((n) => (
                    <li key={n} className="inline-flex items-center gap-1 mr-2">
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      {n}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-[#434655]">None.</p>
              )}
            </div>

            <div>
              <p className="font-bold text-[#0A0A0A]">Removed nodes ({preview.removed_nodes.length})</p>
              {preview.removed_nodes.length ? (
                <ul className="mt-1 space-y-1 text-red-900">
                  {preview.removed_nodes.map((n) => (
                    <li key={n} className="inline-flex items-center gap-1 mr-2">
                      <Minus className="h-3 w-3" aria-hidden="true" />
                      {n}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-[#434655]">None.</p>
              )}
            </div>
          </div>

          {preview.impact_reasons?.length > 0 && (
            <div>
              <p className="font-bold text-[#0A0A0A]">Impact reasons</p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-[#434655]">
                {preview.impact_reasons.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>
          )}

          <p className="text-[11px] text-[#434655]">
            Preview only — discarding this panel leaves your saved brief and approved snapshot unchanged.
          </p>
        </div>
      )}

      {proposals.length > 0 && (
        <div className="space-y-2 border-t border-slate-200 pt-3">
          <h4 className="text-xs font-bold uppercase tracking-wide text-[#434655]">
            Scope-change proposals ({proposals.length})
          </h4>
          <ul className="space-y-2">
            {proposals.map((prop) => {
              const isStale = prop.status === "proposed" && isProposalStale(prop);
              return (
                <li
                  key={prop.proposal_id}
                  className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full border border-slate-300 bg-slate-50 px-2 py-0.5 text-[10px] font-bold uppercase text-[#191B23]">
                        {prop.status}
                      </span>
                      <strong className="text-[#0A0A0A] capitalize">
                        {prop.action.replace(/_/g, " ")} {prop.topic}: {prop.value}
                      </strong>
                      <span className="text-[10px] text-slate-500">
                        (from v{prop.base_version_number})
                      </span>
                    </div>
                    {isStale && (
                      <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-900">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        Stale — project is now v{currentVersionNumber}. Re-run preview before accepting.
                      </p>
                    )}
                  </div>

                  {prop.status === "proposed" && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleReject(prop)}
                        className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full border border-slate-300 bg-white px-3 font-semibold text-[#191B23] hover:bg-slate-100"
                      >
                        <XCircle className="h-3.5 w-3.5 text-red-700" aria-hidden="true" />
                        Reject
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(isStale)}
                        onClick={() => handleAccept(prop)}
                        className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full bg-emerald-700 px-3 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Accept as draft
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
