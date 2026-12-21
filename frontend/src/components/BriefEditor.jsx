import { useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCopy,
  Download,
  Lock,
  ShieldCheck,
} from "lucide-react";
import AddToBrief, { createEmptyAdditionRow } from "./AddToBrief";

const PANEL_ID = "add-to-brief-panel";

export default function BriefEditor({
  brief,
  approved,
  onToggleApprove,
  onUpdateField,
  onExport,
  formatBriefText,
  addToBriefProps,
}) {
  const [copied, setCopied] = useState(false);

  // Add-more panel open state & preserved row/change state live in the parent
  const [addMoreOpen, setAddMoreOpen] = useState(false);
  const [rows, setRows] = useState(() => [createEmptyAdditionRow()]);
  const [changes, setChanges] = useState([]);
  const [resolutions, setResolutions] = useState({});
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const toggleBtnRef = useRef(null);
  const selectRef = useRef(null);
  const wasOpenRef = useRef(false);

  const resetKey = addToBriefProps?.resetKey;

  useEffect(() => {
    setAddMoreOpen(false);
    setRows([createEmptyAdditionRow()]);
    setChanges([]);
    setResolutions({});
    setError("");
    setStatusMessage("");
  }, [resetKey]);

  // Move focus to first row dropdown on open; return focus to toggle on close
  useEffect(() => {
    if (addMoreOpen && !wasOpenRef.current) {
      requestAnimationFrame(() => {
        selectRef.current?.focus();
      });
    } else if (!addMoreOpen && wasOpenRef.current) {
      requestAnimationFrame(() => {
        toggleBtnRef.current?.focus();
      });
    }
    wasOpenRef.current = addMoreOpen;
  }, [addMoreOpen]);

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
      {/* Header (badge + heading + deterministic note only) */}
      <div className="border-b border-slate-100 pb-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="no-print rounded-full bg-blue-50 px-3 py-0.5 text-xs font-semibold text-blue-700">
            02 / Editable Brief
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
        <h2
          id="brief-heading"
          className="mt-2 text-xl font-bold tracking-tight text-slate-950 sm:text-2xl"
        >
          Project brief
        </h2>
        {brief.title && brief.title.toLowerCase() !== "project brief" && (
          <p className="mt-0.5 text-sm font-semibold text-slate-700">{brief.title}</p>
        )}
        <p className="no-print mt-1 text-xs text-slate-500">
          Built deterministically from confirmed claims. Any edit after approval resets to draft.
        </p>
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

      {/* Collapsible "Add more to this brief" panel — hidden by default, zero height when closed */}
      {addToBriefProps && (
        <AddToBrief
          {...addToBriefProps}
          panelId={PANEL_ID}
          isOpen={addMoreOpen}
          onClose={() => setAddMoreOpen(false)}
          selectRef={selectRef}
          rows={rows}
          setRows={setRows}
          changes={changes}
          setChanges={setChanges}
          resolutions={resolutions}
          setResolutions={setResolutions}
          error={error}
          setError={setError}
          statusMessage={statusMessage}
          setStatusMessage={setStatusMessage}
        />
      )}

      {/* Bottom action row */}
      <div className="no-print mt-6 flex flex-col gap-3 border-t border-slate-100 pt-5 md:flex-row md:items-center md:justify-between">
        {/* Left group */}
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-3">
          {addToBriefProps && (
            <button
              ref={toggleBtnRef}
              type="button"
              aria-expanded={addMoreOpen}
              aria-controls={PANEL_ID}
              onClick={() => setAddMoreOpen((prev) => !prev)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 md:min-h-[40px] md:w-auto"
            >
              <span>Add more to this brief</span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 motion-safe:transition-transform motion-safe:duration-200 ${
                  addMoreOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>
          )}

          <div className="grid grid-cols-2 gap-3 md:flex md:items-center md:gap-3">
            <button
              type="button"
              disabled={!approved}
              onClick={handleCopyBrief}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 md:min-h-[40px] md:w-auto"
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

            <button
              type="button"
              disabled={!approved}
              onClick={() => approved && onExport?.()}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 md:min-h-[40px] md:w-auto"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export</span>
            </button>
          </div>
        </div>

        {/* Right group: Approve brief */}
        <button
          type="button"
          onClick={onToggleApprove}
          className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full px-5 py-2 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 md:min-h-[40px] md:w-auto md:shrink-0 ${
            approved
              ? "border border-teal-300 bg-teal-50 text-teal-900 hover:bg-teal-100"
              : "bg-slate-950 text-white shadow-sm hover:bg-slate-800"
          }`}
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>{approved ? "Approved (click to unapprove)" : "Approve brief"}</span>
        </button>
      </div>
    </section>
  );
}
