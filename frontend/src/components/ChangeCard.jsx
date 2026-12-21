import { AlertOctagon, ArrowRight, CheckCircle2 } from "lucide-react";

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

export const MAX_RESOLUTION_CHARS = 200;

export function isIdenticalChange(ch) {
  const oldVal = String(ch?.old?.value ?? "").trim().toLowerCase();
  const newVal = String(ch?.new?.value ?? "").trim().toLowerCase();
  return Boolean(oldVal) && oldVal === newVal;
}

export default function ChangeCard({
  change,
  changeKey,
  chosen,
  disabled = false,
  isResolvingThis = false,
  isEditing = false,
  customValue = "",
  onCustomValueChange,
  onStartEdit,
  onCancelEdit,
  onResolve,
}) {
  const isConflict = change?.type === "contradiction";

  return (
    <div
      className={`rounded-2xl border p-4 ${
        isConflict ? "border-rose-200 bg-rose-50/40" : "border-blue-200/80 bg-blue-50/30"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
              CHANGE_BADGES[change.type] || CHANGE_BADGES.update
            }`}
          >
            {isConflict && <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />}
            <span>{CHANGE_LABELS[change.type] || change.type}</span>
          </span>
          <span className="text-sm font-bold capitalize text-slate-900">
            {String(change.topic || "").replace(/_/g, " ")}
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
            {change.old?.value || "Not stated previously"}
          </div>
          {change.old?.quote && (
            <div className="mt-1 text-xs text-slate-500">
              Quote: &ldquo;{change.old.quote}&rdquo;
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
          <div className="mt-1 text-sm font-semibold text-slate-900">{change.new?.value}</div>
          {change.new?.quote && (
            <div className="mt-1 text-xs text-slate-500">
              Quote: &ldquo;{change.new.quote}&rdquo;
            </div>
          )}
        </div>
      </div>

      {isConflict && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-700">Resolve:</span>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onResolve(changeKey, change.topic, "Keep old", change.old?.value || "")}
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
            disabled={disabled}
            onClick={() => onResolve(changeKey, change.topic, "Use new", change.new?.value || "")}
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
            disabled={disabled}
            onClick={() => onStartEdit(changeKey, change.new?.value || change.old?.value || "")}
            className="min-h-[36px] rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            Edit
          </button>

          {isEditing && (
            <div className="mt-2 flex w-full flex-col gap-2 sm:flex-row">
              <label htmlFor={`resolve-edit-${changeKey}`} className="sr-only">
                Edited resolution value
              </label>
              <input
                id={`resolve-edit-${changeKey}`}
                type="text"
                maxLength={MAX_RESOLUTION_CHARS}
                value={customValue}
                onChange={(e) => onCustomValueChange(e.target.value)}
                className="min-h-[40px] flex-1 rounded-full border border-slate-300 bg-white px-3 py-1 text-xs text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!customValue.trim() || disabled}
                  onClick={() => onResolve(changeKey, change.topic, "Edit", customValue.trim())}
                  className="min-h-[40px] rounded-full bg-slate-900 px-4 py-1 text-xs font-semibold text-white disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={onCancelEdit}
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
}
