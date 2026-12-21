import { useEffect, useState } from "react";
import {
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { analyze } from "../api";
import { MAX_COMBINED_CHARS } from "../utils/clarifications";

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

const CHANGE_BADGES = {
  contradiction: "border-rose-300 bg-rose-100 text-rose-900",
  update: "border-blue-200 bg-blue-100 text-blue-900",
  new_info: "border-teal-200 bg-teal-100 text-teal-900",
};

const CHANGE_LABELS = {
  contradiction: "Conflict",
  update: "Updated",
  new_info: "New information",
};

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

function isIdenticalChange(ch) {
  const oldVal = String(ch?.old?.value ?? "").trim().toLowerCase();
  const newVal = String(ch?.new?.value ?? "").trim().toLowerCase();
  return Boolean(oldVal) && oldVal === newVal;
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
      className="no-print mt-6 border-t border-slate-200 pt-6"
    >
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
        <h3 className="text-base font-bold tracking-tight text-slate-950 sm:text-lg">
          Add more to this brief
        </h3>
        <p className="mt-1 text-xs text-slate-600">
          Add a feature, exclude something, or change an answer. The brief updates.
        </p>

        {/* Quick-fill buttons */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {QUICK_FILLS.map((qf) => (
            <button
              key={qf.label}
              type="button"
              disabled={loading || Boolean(resolvingKey)}
              onClick={() => applyQuickFill(qf)}
              className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-blue-300 hover:text-blue-700 disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {qf.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {/* Dynamic entry rows (up to 5) */}
          <div className="space-y-3">
            {rows.map((row, idx) => {
              const kindId = `add-more-kind-${row.id}`;
              const detailsId = `add-more-details-${row.id}`;

              return (
                <div
                  key={row.id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white/80 p-3 md:flex-row md:items-end"
                >
                  <div className="md:w-64 md:shrink-0">
                    <label
                      htmlFor={kindId}
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      What do you want to add?
                    </label>
                    <select
                      ref={idx === 0 ? selectRef : undefined}
                      id={kindId}
                      value={row.kind}
                      onChange={(e) => updateRow(row.id, { kind: e.target.value })}
                      disabled={loading || Boolean(resolvingKey)}
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/10"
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
                        className="text-xs font-semibold text-slate-700"
                      >
                        Details
                      </label>
                      <span
                        className={`text-[11px] font-medium tabular-nums ${
                          row.details.length >= MAX_DETAILS_CHARS
                            ? "text-rose-600"
                            : "text-slate-400"
                        }`}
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
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/10"
                    />
                  </div>

                  {rows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeRow(row.id)}
                      disabled={loading || Boolean(resolvingKey)}
                      aria-label="Remove this addition"
                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 md:w-[44px] md:shrink-0"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* + Add another row control */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={addRow}
              disabled={atMaxRows || loading || Boolean(resolvingKey)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-800 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add another</span>
            </button>
            {atMaxRows && (
              <span className="text-xs font-medium text-slate-600">
                Up to 5 additions at a time.
              </span>
            )}
          </div>

          {/* Footer row: LEFT = "Add to brief" button, RIGHT = status / error */}
          <div className="flex flex-col gap-2 border-t border-slate-200/80 pt-3 md:flex-row md:items-center md:justify-between">
            <button
              type="submit"
              disabled={!canSubmit}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-slate-950 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 md:shrink-0"
            >
              {loading ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Updating...</span>
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add to brief</span>
                </>
              )}
            </button>

            <div className="min-h-[1.25rem] md:text-right">
              {error && (
                <p role="alert" className="text-xs font-semibold text-rose-700">
                  {error}
                </p>
              )}
              {!error && displayedStatus && (
                <p aria-live="polite" className="text-xs font-semibold text-blue-800">
                  {displayedStatus}
                </p>
              )}
            </div>
          </div>
        </form>

        {/* Inline confirmation when manual brief edits exist */}
        {confirmReplaceOpen && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950"
          >
            <p className="font-semibold">
              Adding will replace your manual edits to the brief fields. Continue?
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={executeAdd}
                className="min-h-[36px] rounded-full bg-slate-950 px-4 py-1.5 font-semibold text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                Replace my edits
              </button>
              <button
                type="button"
                onClick={() => setConfirmReplaceOpen(false)}
                className="min-h-[36px] rounded-full border border-slate-300 bg-white px-4 py-1.5 font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Detected change cards (plain text, identical-value conflicts filtered out, zero animation) */}
        <div aria-live="polite">
          {changes.length > 0 && (
            <div className="mt-5 space-y-3 border-t border-slate-200 pt-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Detected changes ({changes.length})
              </h4>

              {changes.map((ch, idx) => {
                const key = `${ch.topic}-${idx}`;
                const chosen = resolutions[key];
                const isConflict = ch.type === "contradiction";
                const isResolvingThis = resolvingKey === key;

                return (
                  <div
                    key={key}
                    className={`rounded-2xl border p-4 ${
                      isConflict
                        ? "border-rose-200 bg-rose-50/40"
                        : "border-blue-200/80 bg-blue-50/30"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                            CHANGE_BADGES[ch.type] || CHANGE_BADGES.update
                          }`}
                        >
                          {isConflict && (
                            <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{CHANGE_LABELS[ch.type] || ch.type}</span>
                        </span>
                        <span className="text-sm font-bold capitalize text-slate-900">
                          {String(ch.topic || "").replace(/_/g, " ")}
                        </span>
                      </div>

                      {chosen && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Resolved by you</span>
                        </span>
                      )}
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                          Earlier request
                        </div>
                        <div className="mt-1 text-sm font-semibold text-slate-900">
                          {ch.old?.value || "Not stated previously"}
                        </div>
                        {ch.old?.quote && (
                          <div className="mt-1 text-xs text-slate-500">
                            Quote: “{ch.old.quote}”
                          </div>
                        )}
                      </div>

                      <div className="rounded-xl border border-blue-200 bg-white p-3">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-wide text-blue-600">
                            New input
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 text-blue-500" aria-hidden="true" />
                        </div>
                        <div className="mt-1 text-sm font-semibold text-slate-900">
                          {ch.new?.value}
                        </div>
                        {ch.new?.quote && (
                          <div className="mt-1 text-xs text-slate-500">
                            Quote: “{ch.new.quote}”
                          </div>
                        )}
                      </div>
                    </div>

                    {isConflict && (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-700">Resolve:</span>
                        <button
                          type="button"
                          disabled={loading || Boolean(resolvingKey)}
                          onClick={() =>
                            handleResolve(key, ch.topic, "Keep old", ch.old?.value || "")
                          }
                          className={`min-h-[36px] rounded-full border px-3 py-1 text-xs font-semibold disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                            chosen?.choice === "Keep old"
                              ? "border-slate-900 bg-slate-900 text-white"
                              : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                          }`}
                        >
                          {isResolvingThis ? "Saving..." : "Keep old"}
                        </button>
                        <button
                          type="button"
                          disabled={loading || Boolean(resolvingKey)}
                          onClick={() =>
                            handleResolve(key, ch.topic, "Use new", ch.new?.value || "")
                          }
                          className={`min-h-[36px] rounded-full border px-3 py-1 text-xs font-semibold disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                            chosen?.choice === "Use new"
                              ? "border-blue-600 bg-blue-600 text-white"
                              : "border-blue-300 bg-blue-50 text-blue-900 hover:bg-blue-100"
                          }`}
                        >
                          Use new
                        </button>
                        <button
                          type="button"
                          disabled={loading || Boolean(resolvingKey)}
                          onClick={() => {
                            setEditingKey(key);
                            setCustomValue(ch.new?.value || ch.old?.value || "");
                          }}
                          className="min-h-[36px] rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-blue-600"
                        >
                          Edit
                        </button>

                        {editingKey === key && (
                          <div className="mt-2 flex w-full flex-col gap-2 sm:flex-row">
                            <label htmlFor={`resolve-edit-${key}`} className="sr-only">
                              Edited resolution value
                            </label>
                            <input
                              id={`resolve-edit-${key}`}
                              type="text"
                              maxLength={MAX_DETAILS_CHARS}
                              value={customValue}
                              onChange={(e) => setCustomValue(e.target.value)}
                              className="min-h-[40px] flex-1 rounded-full border border-slate-300 bg-white px-3 py-1 text-xs text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={!customValue.trim() || Boolean(resolvingKey)}
                                onClick={() =>
                                  handleResolve(key, ch.topic, "Edit", customValue.trim())
                                }
                                className="min-h-[40px] rounded-full bg-slate-900 px-4 py-1 text-xs font-semibold text-white disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-blue-600"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingKey(null)}
                                className="min-h-[40px] rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
