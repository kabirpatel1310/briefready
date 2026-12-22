import { useEffect, useState } from "react";
import { Plus, RefreshCw, X } from "lucide-react";
import { analyze } from "../api";
import { MAX_COMBINED_CHARS } from "../utils/clarifications";
import ChangeCard, { isIdenticalChange } from "./ChangeCard";

const KIND_OPTIONS = [
  { id: "add", label: "Add a feature or requirement", prefix: "We also need: " },
  { id: "exclude", label: "Exclude something", prefix: "Out of scope: " },
  { id: "change", label: "Change an answer", prefix: "Update: " },
  { id: "other", label: "Other", prefix: "" },
];

const QUICK_FILLS = [
  {
    label: "Try: exclude online payments",
    kind: "exclude",
    details: "online payments",
  },
  {
    label: "Try: add product search",
    kind: "add",
    details: "product search",
  },
  {
    label: "Try: change deadline to 1 Jan",
    kind: "change",
    details: "deadline 1 Jan",
  },
];

const MAX_DETAILS_CHARS = 200;
const MAX_ROWS = 5;

let nextRowSeq = 2;
export function createEmptyAdditionRow() {
  const id = `add-row-${nextRowSeq}`;
  nextRowSeq += 1;
  return { id, kind: "add", details: "" };
}

function getPrefix(kindId) {
  return KIND_OPTIONS.find((k) => k.id === kindId)?.prefix ?? "";
}

export default function AddToBrief({
  panelId = "add-to-brief-panel",
  isOpen,
  onClose,
  selectRef,
  baseText,
  currentRaw,
  approved,
  hasManualEdits,
  onApplied,
  externalNotice,
  rows,
  setRows,
  changes,
  setChanges,
  resolutions,
  setResolutions,
  error,
  setError,
  statusMessage,
  setStatusMessage,
}) {
  const [loading, setLoading] = useState(false);
  const [resolvingKey, setResolvingKey] = useState(null);
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false);
  const [editingKey, setEditingKey] = useState(null);
  const [customValue, setCustomValue] = useState("");

  useEffect(() => {
    setConfirmReplaceOpen(false);
    setEditingKey(null);
    setCustomValue("");
  }, [currentRaw]);

  const nonEmptyAdditions = rows
    .map((row) => {
      const trimmed = String(row.details || "").trim();
      if (!trimmed) return null;
      return `${getPrefix(row.kind)}${trimmed}`.trim();
    })
    .filter(Boolean);

  const canSubmit = nonEmptyAdditions.length > 0 && !loading && !resolvingKey;
  const atMaxRows = rows.length >= MAX_ROWS;

  function updateRow(rowId, patch) {
    setRows((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, ...patch } : row))
    );
    if (error) setError("");
    if (confirmReplaceOpen) setConfirmReplaceOpen(false);
  }

  function removeRow(rowId) {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== rowId) : prev));
    if (error) setError("");
  }

  function addRow() {
    if (rows.length >= MAX_ROWS) return;
    setRows((prev) => [...prev, createEmptyAdditionRow()]);
  }

  function applyQuickFill(qf) {
    setError("");
    setConfirmReplaceOpen(false);
    setRows((prev) => {
      const emptyIdx = prev.findIndex((r) => !String(r.details || "").trim());
      if (emptyIdx !== -1) {
        return prev.map((r, i) =>
          i === emptyIdx ? { ...r, kind: qf.kind, details: qf.details } : r
        );
      }
      if (prev.length < MAX_ROWS) {
        return [
          ...prev,
          { ...createEmptyAdditionRow(), kind: qf.kind, details: qf.details },
        ];
      }
      return prev;
    });
  }

  async function executeAdd() {
    if (nonEmptyAdditions.length === 0 || !currentRaw) return;

    const currentBase = String(baseText || "");
    const newText = `${currentBase}\n\nAdditional client input:\n${nonEmptyAdditions.join("\n")}`;

    if (newText.length > MAX_COMBINED_CHARS) {
      setError("Too long to add. Shorten the entries.");
      return;
    }

    setConfirmReplaceOpen(false);
    setLoading(true);
    setError("");
    setStatusMessage("Checking for conflicts and updating brief...");

    try {
      // Step 6a — One call for all additions to find conflicts/updates
      const diffResponse = await analyze(currentBase, nonEmptyAdditions, currentRaw);
      const rawChanges = Array.isArray(diffResponse?.changes) ? diffResponse.changes : [];
      const visibleChanges = rawChanges.filter((ch) => !isIdenticalChange(ch));
      setChanges(visibleChanges);
      setResolutions({});
      setEditingKey(null);

      // Step 6b — One call to update the brief using { request_text: newText } ONLY
      const updatedResponse = await analyze(newText);
      const wasApproved = approved;

      setRows([createEmptyAdditionRow()]);
      setStatusMessage(
        wasApproved
          ? "Brief updated. Review and approve again."
          : "Brief updated from your additions."
      );
      onApplied({
        data: updatedResponse,
        sourceText: newText,
        wasApproved,
      });
    } catch (err) {
      setStatusMessage("");
      setError(err?.message || "Failed to update brief.");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!canSubmit) return;

    const previewText = `${String(baseText || "")}\n\nAdditional client input:\n${nonEmptyAdditions.join("\n")}`;
    if (previewText.length > MAX_COMBINED_CHARS) {
      setError("Too long to add. Shorten the entries.");
      return;
    }

    if (hasManualEdits) {
      setError("");
      setConfirmReplaceOpen(true);
      return;
    }

    executeAdd();
  }

  async function handleResolve(changeKey, topic, choiceLabel, resolvedValue) {
    const valueText = String(resolvedValue || "").trim();
    if (!valueText) return;

    const actionWord = choiceLabel === "Keep old" ? "keep" : "use";
    const resolutionLine = `Resolved (${topic}): ${actionWord} ${valueText}`;
    const newCombinedText = `${String(baseText || "")}\n\n${resolutionLine}`;

    if (newCombinedText.length > MAX_COMBINED_CHARS) {
      setError("Too long to add. Shorten the entries.");
      return;
    }

    setResolvingKey(changeKey);
    setError("");
    setStatusMessage("Applying conflict resolution...");

    try {
      const updatedResponse = await analyze(newCombinedText);
      const wasApproved = approved;

      setResolutions((prev) => ({
        ...prev,
        [changeKey]: { choice: choiceLabel, value: valueText },
      }));
      setEditingKey(null);
      setStatusMessage(
        wasApproved
          ? "Brief updated. Review and approve again."
          : "Conflict resolved and brief updated."
      );
      onApplied({
        data: updatedResponse,
        sourceText: newCombinedText,
        wasApproved,
      });
    } catch (err) {
      setStatusMessage("");
      setError(err?.message || "Failed to apply resolution.");
    } finally {
      setResolvingKey(null);
    }
  }

  function handleKeyDown(e) {
    if (e.key === "Escape" && isOpen) {
      e.stopPropagation();
      onClose?.();
    }
  }

  const displayedStatus = externalNotice || statusMessage;

  return (
    <div
      id={panelId}
      hidden={!isOpen}
      onKeyDown={handleKeyDown}
      className="no-print mt-6"
    >
      {/* Single white card: 1px #E2E8F0 border, 20px radius, 24px padding */}
      <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-6">
        <div className="mesh-panel rounded-[12px] px-4 py-3.5">
          <h3 className="text-base font-semibold tracking-tight text-white sm:text-lg">
            Add more to this brief
          </h3>
          <p className="mt-1 text-xs text-white/90">
            Add a feature, exclude something, or change an answer. The brief updates.
          </p>
        </div>

        {/* Quick-fill chips in one row */}
        <div className="mt-3 flex flex-wrap gap-2">
          {QUICK_FILLS.map((qf) => (
            <button
              key={qf.label}
              type="button"
              disabled={loading || Boolean(resolvingKey)}
              onClick={() => applyQuickFill(qf)}
              className="cursor-pointer rounded-full border border-[#E2E8F0] bg-white px-3 py-1 text-xs font-medium text-[#191B23] transition hover:border-[#2563EB]/50 hover:text-[#2563EB] disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
            >
              {qf.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="mt-4">
          {/* Entry rows: light #F8FAFC strips, 12px radius, 12px gap, no borders between rows */}
          <div className="space-y-3">
            {rows.map((row, idx) => {
              const kindId = `add-more-kind-${row.id}`;
              const detailsId = `add-more-details-${row.id}`;

              return (
                <div
                  key={row.id}
                  className="flex flex-col gap-3 rounded-[12px] bg-[#F8FAFC] p-3 md:flex-row md:items-end"
                >
                  <div className="md:w-64 md:shrink-0">
                    <label
                      htmlFor={kindId}
                      className="mb-1 block text-xs font-semibold text-[#191B23]"
                    >
                      What do you want to add?
                    </label>
                    <select
                      ref={idx === 0 ? selectRef : undefined}
                      id={kindId}
                      value={row.kind}
                      onChange={(e) => updateRow(row.id, { kind: e.target.value })}
                      disabled={loading || Boolean(resolvingKey)}
                      className="min-h-[44px] w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#191B23] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                    >
                      {KIND_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label
                        htmlFor={detailsId}
                        className="text-xs font-semibold text-[#191B23]"
                      >
                        Details
                      </label>
                      <span
                        style={{
                          color:
                            row.details.length >= MAX_DETAILS_CHARS
                              ? "var(--cat-missing)"
                              : "#64748B",
                        }}
                        className="font-mono text-[11px] font-medium tabular-nums"
                      >
                        {row.details.length} / {MAX_DETAILS_CHARS}
                      </span>
                    </div>
                    <input
                      id={detailsId}
                      type="text"
                      maxLength={MAX_DETAILS_CHARS}
                      value={row.details}
                      onChange={(e) => updateRow(row.id, { details: e.target.value })}
                      disabled={loading || Boolean(resolvingKey)}
                      placeholder="e.g. online payments, product search, deadline 1 Jan"
                      className="min-h-[44px] w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm text-[#191B23] placeholder:text-[#64748B]/70 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                    />
                  </div>

                  {rows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeRow(row.id)}
                      disabled={loading || Boolean(resolvingKey)}
                      aria-label="Remove this addition"
                      className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[10px] bg-white px-3 text-[#64748B] transition hover:text-[#111827] disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] md:w-[44px] md:shrink-0"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Actions row: LEFT = "+ Add another" ghost button, RIGHT = "Update brief" solid black button */}
          <div className="mt-4 flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={addRow}
                disabled={atMaxRows || loading || Boolean(resolvingKey)}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full bg-transparent px-3 py-1.5 text-xs font-semibold text-[#191B23] transition hover:bg-[#F8FAFC] hover:text-[#2563EB] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add another</span>
              </button>
              {atMaxRows && (
                <span className="text-xs font-medium text-[#64748B]">
                  Up to 5 additions at a time.
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={!canSubmit}
              style={{
                backgroundColor: "var(--cat-excluded)",
                color: "var(--cat-excluded-ink)",
              }}
              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full px-5 py-2 text-xs font-semibold transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] md:w-auto md:shrink-0"
            >
              {loading ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Updating...</span>
                </>
              ) : (
                <span>Update brief</span>
              )}
            </button>
          </div>

          {/* Status line directly below the actions row, left-aligned */}
          <div className="mt-2 min-h-[1.25rem] text-left">
            {error && (
              <p
                role="alert"
                style={{ color: "var(--cat-missing)" }}
                className="text-xs font-semibold"
              >
                {error}
              </p>
            )}
            {!error && displayedStatus && (
              <p aria-live="polite" className="text-xs font-medium text-[#64748B]">
                {displayedStatus}
              </p>
            )}
          </div>
        </form>

        {/* Inline confirmation when manual brief edits exist */}
        {confirmReplaceOpen && (
          <div
            role="alert"
            style={{
              backgroundColor: "var(--cat-unclear)",
              color: "var(--cat-unclear-ink)",
            }}
            className="mt-4 rounded-[12px] p-4 text-xs"
          >
            <p className="font-semibold">
              Adding will replace your manual edits to the brief fields. Continue?
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={executeAdd}
                style={{
                  backgroundColor: "var(--cat-excluded)",
                  color: "var(--cat-excluded-ink)",
                }}
                className="min-h-[36px] cursor-pointer rounded-full px-4 py-1.5 font-semibold hover:opacity-90 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
              >
                Replace my edits
              </button>
              <button
                type="button"
                onClick={() => setConfirmReplaceOpen(false)}
                className="min-h-[36px] cursor-pointer rounded-full border border-[#111827]/20 bg-white px-4 py-1.5 font-semibold text-[#111827] hover:bg-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-[#2563EB]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Detected change cards */}
        <div aria-live="polite">
          {changes.length > 0 && (
            <div className="mt-5 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Detected changes ({changes.length})
              </h4>

              {changes.map((ch, idx) => {
                const key = `add-${ch.topic}-${idx}`;
                return (
                  <ChangeCard
                    key={key}
                    change={ch}
                    changeKey={key}
                    chosen={resolutions[key]}
                    disabled={loading || Boolean(resolvingKey)}
                    isResolvingThis={resolvingKey === key}
                    isEditing={editingKey === key}
                    customValue={customValue}
                    onCustomValueChange={setCustomValue}
                    onStartEdit={(k, val) => {
                      setEditingKey(k);
                      setCustomValue(val);
                    }}
                    onCancelEdit={() => setEditingKey(null)}
                    onResolve={handleResolve}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
