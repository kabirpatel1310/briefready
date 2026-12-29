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
import BriefOutput from "./BriefOutput";
import AddToBrief, { createEmptyAdditionRow } from "./AddToBrief";

const PANEL_ID = "add-to-brief-panel";

function getFieldTheme(status) {
  if (status === "confirmed") {
    return {
      bg: "var(--cat-confirmed)",
      ink: "var(--cat-confirmed-ink)",
      badgeBg: "#FFFFFF",
      badgeInk: "var(--cat-confirmed)",
    };
  }
  if (status === "unclear") {
    return {
      bg: "var(--cat-unclear)",
      ink: "var(--cat-unclear-ink)",
      badgeBg: "var(--cat-unclear-ink)",
      badgeInk: "var(--cat-unclear)",
    };
  }
  if (status === "excluded") {
    return {
      bg: "var(--cat-excluded)",
      ink: "var(--cat-excluded-ink)",
      badgeBg: "#FFFFFF",
      badgeInk: "var(--cat-excluded)",
    };
  }
  return {
    bg: "var(--cat-missing)",
    ink: "var(--cat-missing-ink)",
    badgeBg: "#FFFFFF",
    badgeInk: "var(--cat-missing)",
  };
}

export default function BriefEditor({
  brief,
  approved,
  versionNumber = 1,
  busy,
  approvalBlocked,
  approvalReason = "",
  conflictFields = [],
  readinessBlockers = [],
  readinessOverrideConfirmed = false,
  onToggleReadinessOverride,
  snapshot,
  onToggleApprove,
  onUpdateField,
  onExport,
  formatBriefText,
  addToBriefProps,
}) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  useEffect(() => { setCopied(false); setCopyError(""); }, [brief, approved]);

  // Add-more panel open state & preserved row/change state live in the parent
  const [addMoreOpen, setAddMoreOpen] = useState(false);
  const [rows, setRows] = useState(() => [createEmptyAdditionRow()]);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const toggleBtnRef = useRef(null);
  const selectRef = useRef(null);
  const wasOpenRef = useRef(false);

  const resetKey = addToBriefProps?.resetKey;

  useEffect(() => {
    setAddMoreOpen(false);
    setRows([createEmptyAdditionRow()]);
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
      setCopyError("Clipboard unavailable. Use Download Markdown in the export section.");
    }
  }

  return (
    <section
      aria-labelledby="brief-heading"
      className="instantly-shadow animate-fade-slide-up rounded-[24px] border border-[#E2E8F0] bg-white p-5 sm:p-7 no-print"
    >
      {/* Header (mesh background: badge + heading + deterministic note only) */}
      <div className="mesh-panel rounded-[18px] p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="no-print rounded-full border border-white/25 bg-white/15 px-3 py-0.5 text-xs font-semibold text-white">
            02 / Editable Brief
          </span>
          {approved ? (
            <span
              style={{
                backgroundColor: "var(--cat-confirmed)",
                color: "var(--cat-confirmed-ink)",
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-xs font-bold"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Approved · v{versionNumber}
            </span>
          ) : (
            <span
              style={{
                backgroundColor: "var(--cat-unclear)",
                color: "var(--cat-unclear-ink)",
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-xs font-bold"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              DRAFT · v{versionNumber}
            </span>
          )}
        </div>
        <h2
          id="brief-heading"
          className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
        >
          Project brief
        </h2>
        {snapshot.title && snapshot.title.toLowerCase() !== "project brief" && (
          <p className="mt-1 text-sm font-bold text-white">{snapshot.title}</p>
        )}
        <p className="no-print mt-1 text-xs leading-relaxed text-white/90 sm:text-[13px]">
          Review confirmed claims and your edits before approval. Any edit after approval resets to draft.
        </p>
      </div>

      {/* Editable brief fields — solid category colours with crisp white inputs */}
      <div className="mt-6 grid items-stretch gap-4 sm:grid-cols-2">
        {(brief.fields || []).map((field, idx) => {
          const isMissing = field.status === "missing";
          const theme = getFieldTheme(field.status);
          const inputId = `brief-field-${idx}`;

          return (
            <div
              key={`${field.name}-${idx}`}
              style={{
                backgroundColor: theme.bg,
                color: theme.ink,
              }}
              className="print-break-inside-avoid flex flex-col justify-between rounded-[18px] p-4 shadow-sm"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={inputId}
                    className="text-xs font-bold uppercase tracking-wide"
                  >
                    {field.name}
                  </label>
                  <span
                    style={{
                      backgroundColor: theme.badgeBg,
                      color: theme.badgeInk,
                    }}
                    className="inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold capitalize"
                  >
                    {field.edited ? "User-edited" : field.status}
                  </span>
                </div>

                <input
                  id={inputId}
                  type="text"
                  value={field.value}
                  disabled={busy || conflictFields.length > 0}
                  maxLength={5000}
                  onChange={(e) => onUpdateField(idx, e.target.value)}
                  style={{
                    color:
                      isMissing || field.value === "To be confirmed"
                        ? "var(--cat-missing)"
                        : "#111827",
                  }}
                  className={`mt-2.5 min-h-[42px] w-full rounded-[12px] border border-white/80 bg-white px-3 py-2 text-sm font-medium transition focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 ${
                    isMissing || field.value === "To be confirmed" ? "italic" : ""
                  }`}
                />
              </div>

              {field.edited ? (
                <p className="mt-2 text-xs font-medium opacity-100">(edited by you; not source-confirmed)</p>
              ) : (
                field.quote && (
                  <p className="mt-2 text-xs font-medium opacity-100">
                    Evidence: &ldquo;{field.quote}&rdquo;
                  </p>
                )
              )}
            </div>
          );
        })}
      </div>

      {conflictFields.length > 0 && (
        <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900">
          Resolve conflicts before approving: {conflictFields.join(", ")}.
        </p>
      )}
      {!approved && conflictFields.length === 0 && readinessBlockers.length > 0 && (
        <div role="status" className="mt-3 space-y-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3 text-xs text-amber-950">
          <p className="font-bold">
            Approval paused by {readinessBlockers.length} readiness blocker{readinessBlockers.length === 1 ? "" : "s"}:
          </p>
          <ul className="list-disc space-y-0.5 pl-4">
            {readinessBlockers.slice(0, 5).map((b, i) => (
              <li key={b.id || i}>
                <strong>{b.title}:</strong> {b.reason}
              </li>
            ))}
          </ul>
          {typeof onToggleReadinessOverride === "function" && (
            <label className="inline-flex cursor-pointer items-center gap-2 pt-1 font-semibold">
              <input
                type="checkbox"
                checked={readinessOverrideConfirmed}
                onChange={(e) => onToggleReadinessOverride(e.target.checked)}
                className="h-3.5 w-3.5 accent-amber-700"
              />
              I acknowledge these open blockers and want to override approval.
            </label>
          )}
        </div>
      )}
      {approvalBlocked && conflictFields.length === 0 && readinessBlockers.length === 0 && (
        <p role="status" className="mt-3 text-sm font-semibold text-amber-800">
          Resolve the conflicts in Evidence Review before approving or adding more scope.
        </p>
      )}
      {copyError && <p role="alert" className="mt-3 text-sm text-red-700">{copyError}</p>}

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
          error={error}
          setError={setError}
          statusMessage={statusMessage}
          setStatusMessage={setStatusMessage}
        />
      )}

      {/* Bottom action row (16px below panel when open, no divider line) */}
      <div className="no-print mt-4 flex flex-col gap-3 pt-1 md:flex-row md:items-center md:justify-between">
        {/* Left group */}
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-3">
          {addToBriefProps && (
            <button
              ref={toggleBtnRef}
              type="button"
              aria-expanded={addMoreOpen}
              aria-controls={PANEL_ID}
              disabled={busy || conflictFields.length > 0}
              onClick={() => setAddMoreOpen((prev) => !prev)}
              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#C3C6D7] bg-white px-4 py-2 text-xs font-semibold text-[#191B23] transition hover:border-[#2563EB]/50 hover:bg-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] md:min-h-[40px] md:w-auto"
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
              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#C3C6D7] bg-white px-4 py-2 text-xs font-semibold text-[#191B23] transition hover:border-[#2563EB]/50 hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:border-[#C3C6D7] disabled:bg-[#E5E9F2] disabled:text-[#475063] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] md:min-h-[40px] md:w-auto"
            >
              {copied ? (
                <>
                  <Check
                    className="h-3.5 w-3.5"
                    style={{ color: "var(--cat-confirmed)" }}
                    aria-hidden="true"
                  />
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
              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#C3C6D7] bg-white px-4 py-2 text-xs font-semibold text-[#191B23] transition hover:border-[#2563EB]/50 hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:border-[#C3C6D7] disabled:bg-[#E5E9F2] disabled:text-[#475063] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] md:min-h-[40px] md:w-auto"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export</span>
            </button>
          </div>
        </div>

        {approvalReason && !approved && (
          <p role="status" className="text-xs font-semibold text-amber-900">
            {approvalReason}
          </p>
        )}
        {/* Right group: Approve brief */}
        <button
          type="button"
          disabled={busy || approvalBlocked || Boolean(approvalReason)}
          onClick={onToggleApprove}
          style={
            approved
              ? {
                  backgroundColor: "var(--cat-confirmed)",
                  color: "var(--cat-confirmed-ink)",
                }
              : {
                  backgroundColor: "var(--cat-excluded)",
                  color: "var(--cat-excluded-ink)",
                }
          }
          className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full px-5 py-2 text-xs font-semibold shadow-sm transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] md:min-h-[40px] md:w-auto md:shrink-0"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>{approved ? "Approved (click to unapprove)" : "Approve brief"}</span>
        </button>
      </div>
    </section>
  );
}
