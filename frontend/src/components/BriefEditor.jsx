import { useState } from "react";
import {
  Ban,
  Check,
  CheckCircle2,
  ClipboardCopy,
  HelpCircle,
  Lock,
  ShieldCheck,
} from "lucide-react";

export default function BriefEditor({
  brief,
  approved,
  onToggleApprove,
  onUpdateField,
  onToggleChecklist,
  formatBriefText,
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopyBrief() {
    if (!approved) return;
    try {
      await navigator.clipboard.writeText(formatBriefText());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored if denied
    }
  }

  return (
    <section
      aria-labelledby="brief-heading"
      className="animate-fade-slide-up rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_8px_36px_rgba(15,23,42,0.05)] sm:p-7 print-only-container"
    >
      {/* Header + approval gate */}
      <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="no-print rounded-full bg-blue-50 px-3 py-0.5 text-xs font-semibold text-blue-700">
              02 / Editable Brief &amp; Checklist
            </span>
            {approved ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-300 bg-teal-50 px-3 py-0.5 text-xs font-bold text-teal-800">
                <ShieldCheck className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                Approved
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-0.5 text-xs font-bold text-amber-900">
                <Lock className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                DRAFT - needs review
              </span>
            )}
          </div>
          <h2 id="brief-heading" className="mt-2 text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">
            {brief.title || "Project brief"}
          </h2>
          <p className="no-print mt-1 text-xs text-slate-500">
            Built deterministically from confirmed claims. Any edit after approval resets to draft.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleApprove}
            className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
              approved
                ? "border border-teal-300 bg-teal-50 text-teal-900 hover:bg-teal-100"
                : "bg-slate-950 text-white shadow-sm hover:bg-slate-800"
            }`}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{approved ? "Approved (click to unapprove)" : "Approve brief"}</span>
          </button>

          <button
            type="button"
            disabled={!approved}
            onClick={handleCopyBrief}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy brief</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Editable brief fields */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {(brief.fields || []).map((field, idx) => {
          const isMissing = field.status === "missing";
          const isUnclear = field.status === "unclear";
          const isExcluded = field.status === "excluded";
          const inputId = `brief-field-${idx}`;

          return (
            <div
              key={`${field.name}-${idx}`}
              className={`print-break-inside-avoid rounded-xl border p-3 transition ${
                isMissing
                  ? "border-dashed border-rose-200 bg-rose-50/35"
                  : isUnclear
                    ? "border-amber-200 bg-amber-50/30"
                    : isExcluded
                      ? "border-slate-300 bg-slate-100/60"
                      : "border-teal-200/80 bg-teal-50/25"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={inputId}
                  className="text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  {field.name}
                </label>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                    field.status === "confirmed"
                      ? "bg-teal-100 text-teal-800"
                      : field.status === "unclear"
                        ? "bg-amber-100 text-amber-900"
                        : field.status === "excluded"
                          ? "bg-slate-200 text-slate-700"
                          : "bg-rose-100 text-rose-800"
                  }`}
                >
                  {field.status}
                </span>
              </div>

              <input
                id={inputId}
                type="text"
                value={field.value}
                onChange={(e) => onUpdateField(idx, e.target.value)}
                className={`mt-1.5 w-full rounded-lg border px-2.5 py-1.5 text-sm transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15 ${
                  isMissing || field.value === "To be confirmed"
                    ? "border-rose-200 bg-white/90 font-medium italic text-rose-800"
                    : "border-slate-200 bg-white font-medium text-slate-900"
                }`}
              />

              {field.quote && (
                <p className="mt-1 text-[11px] text-slate-500">
                  Evidence: <span className="font-medium text-slate-700">“{field.quote}”</span>
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Checklist + Needs Clarification + Exclusions */}
      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        {/* Deliverables Checklist */}
        <div className="print-break-inside-avoid rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Deliverables checklist
          </h3>
          {(brief.checklist || []).length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">
              No confirmed deliverables yet.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {brief.checklist.map((entry, idx) => (
                <li key={`${entry.item}-${idx}`} className="flex items-start gap-2.5">
                  <input
                    id={`chk-${idx}`}
                    type="checkbox"
                    checked={Boolean(entry.checked ?? true)}
                    onChange={() => onToggleChecklist(idx)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                  />
                  <label htmlFor={`chk-${idx}`} className="text-sm font-medium text-slate-800">
                    {entry.item}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Needs clarification */}
        <div className="print-break-inside-avoid rounded-xl border border-amber-200/80 bg-amber-50/40 p-4">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-900">
            <HelpCircle className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
            Needs clarification
          </h3>
          {(brief.needs_clarification || []).length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">Nothing flagged as unclear.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-xs text-amber-950">
              {brief.needs_clarification.map((item, idx) => (
                <li key={`${item.topic}-${idx}`} className="rounded-lg bg-white/80 p-2 border border-amber-200/70">
                  <span className="font-bold capitalize">{item.topic.replace(/_/g, " ")}:</span>{" "}
                  <span>{item.note}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Exclusions */}
        <div className="print-break-inside-avoid rounded-xl border border-slate-300/80 bg-slate-100/60 p-4">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-800">
            <Ban className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
            Exclusions (out of scope)
          </h3>
          {(brief.exclusions || []).length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">No explicit exclusions stated.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-xs text-slate-800">
              {brief.exclusions.map((item, idx) => (
                <li key={`${item.topic}-${idx}`} className="rounded-lg bg-white/85 p-2 border border-slate-200">
                  <div className="font-semibold">{item.text}</div>
                  {item.quote && (
                    <div className="mt-0.5 text-slate-500">Quote: “{item.quote}”</div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
