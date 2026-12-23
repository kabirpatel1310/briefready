import { AlertOctagon, ArrowRight, CheckCircle2 } from "lucide-react";

const CHANGE_BADGE_STYLES = {
  contradiction: {
    borderColor: "var(--cat-missing)",
    color: "var(--cat-missing)",
    backgroundColor: "#FFFFFF",
  },
  update: {
    borderColor: "#2563EB",
    color: "#1E3A8A",
    backgroundColor: "#FFFFFF",
  },
  new_info: {
    borderColor: "var(--cat-confirmed)",
    color: "var(--cat-confirmed)",
    backgroundColor: "#FFFFFF",
  },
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
  return ch?.type !== "contradiction" && Boolean(oldVal) && oldVal === newVal;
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
  const badgeStyle = CHANGE_BADGE_STYLES[change?.type] || CHANGE_BADGE_STYLES.update;

  return (
    <div
      style={
        isConflict
          ? { borderLeft: "4px solid var(--cat-missing)" }
          : undefined
      }
      className="rounded-[16px] border border-[#E2E8F0] bg-white p-4 shadow-2xs sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            style={badgeStyle}
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold"
          >
            {isConflict && <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />}
            <span>{CHANGE_LABELS[change.type] || change.type}</span>
          </span>
          <span className="text-sm font-bold capitalize text-[#191B23]">
            {String(change.topic || "").replace(/_/g, " ")}
          </span>
        </div>

        {chosen && (
          <span
            style={{
              backgroundColor: "var(--cat-confirmed)",
              color: "var(--cat-confirmed-ink)",
            }}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Resolved by you</span>
          </span>
        )}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-[12px] bg-[#F8FAFC] p-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wide text-[#434655]">
            Earlier request
          </div>
          <div className="mt-1 text-sm font-semibold text-[#191B23]">
            {change.old?.value || "Not stated previously"}
          </div>
          {change.old?.quote && (
            <div className="mt-1 text-xs text-[#434655]">
              Quote: &ldquo;{change.old.quote}&rdquo;
            </div>
          )}
        </div>

        <div className="rounded-[12px] border border-[#2563EB]/30 bg-[#F8FAFC] p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide text-[#2563EB]">
              New input
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
          </div>
          <div className="mt-1 text-sm font-semibold text-[#191B23]">{change.new?.value}</div>
          {change.new?.quote && (
            <div className="mt-1 text-xs text-[#434655]">
              Quote: &ldquo;{change.new.quote}&rdquo;
            </div>
          )}
        </div>
      </div>

      {isConflict && (
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[#434655]">Resolve:</span>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onResolve(changeKey, change.topic, "Keep old", change.old?.quote || change.old?.value || "")}
            style={
              chosen?.choice === "Keep old"
                ? {
                    backgroundColor: "var(--cat-excluded)",
                    color: "var(--cat-excluded-ink)",
                    borderColor: "var(--cat-excluded)",
                  }
                : undefined
            }
            className="min-h-[36px] cursor-pointer rounded-full border border-[#E2E8F0] bg-white px-3.5 py-1 text-xs font-semibold text-[#191B23] transition hover:bg-[#F8FAFC] disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
          >
            {isResolvingThis ? "Saving..." : "Keep old"}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onResolve(changeKey, change.topic, "Use new", change.new?.quote || change.new?.value || "")}
            className={`min-h-[36px] cursor-pointer rounded-full border px-3.5 py-1 text-xs font-semibold transition disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
              chosen?.choice === "Use new"
                ? "border-[#2563EB] bg-[#2563EB] text-white"
                : "border-[#2563EB]/40 bg-white text-[#1E3A8A] hover:bg-[#EFF6FF]"
            }`}
          >
            Use new
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onStartEdit(changeKey, change.new?.value || change.old?.quote || change.old?.value || "")}
            className="min-h-[36px] cursor-pointer rounded-full border border-[#E2E8F0] bg-white px-3.5 py-1 text-xs font-semibold text-[#191B23] transition hover:bg-[#F8FAFC] disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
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
                className="min-h-[40px] flex-1 rounded-full border border-[#E2E8F0] bg-white px-3.5 py-1.5 text-xs text-[#191B23] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!customValue.trim() || disabled}
                  onClick={() => onResolve(changeKey, change.topic, "Edit", customValue.trim())}
                  style={{
                    backgroundColor: "var(--cat-excluded)",
                    color: "var(--cat-excluded-ink)",
                  }}
                  className="min-h-[40px] cursor-pointer rounded-full px-4 py-1 text-xs font-semibold disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={onCancelEdit}
                  className="min-h-[40px] cursor-pointer rounded-full border border-[#E2E8F0] bg-white px-3.5 py-1 text-xs font-semibold text-[#434655] hover:bg-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-[#2563EB]"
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
