import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Minus, Plus, RefreshCw, X } from "lucide-react";
import { diffSnapshots } from "../history/diff.js";
import ConflictResolver from "./ConflictResolver";
import ChangePacketPanel from "./ChangePacketPanel";

const CHANGE_META = {
  added: {
    label: "Added",
    Icon: Plus,
    badge: "border-emerald-300 bg-emerald-50 text-emerald-900",
    card: "border-emerald-200 hover:border-emerald-400",
  },
  removed: {
    label: "Removed",
    Icon: Minus,
    badge: "border-slate-300 bg-slate-100 text-slate-800",
    card: "border-slate-200 hover:border-slate-400",
  },
  modified: {
    label: "Modified",
    Icon: RefreshCw,
    badge: "border-amber-300 bg-amber-50 text-amber-900",
    card: "border-amber-200 hover:border-amber-400",
  },
  conflict: {
    label: "Conflict",
    Icon: AlertTriangle,
    badge: "border-red-300 bg-red-50 text-red-900",
    card: "border-red-300 hover:border-red-500",
  },
};

const STATUS_LABEL = {
  confirmed: "Confirmed",
  unclear: "Unclear",
  missing: "Missing",
  excluded: "Excluded",
  manual: "Edited by you",
};

function Evidence({ label, item, messages }) {
  if (!item) {
    return (
      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
        <h4 className="font-bold text-[#0A0A0A]">{label}</h4>
        <p className="mt-1 text-xs text-[#434655]">Not present in this version.</p>
      </div>
    );
  }
  if (item.edited || item.status === "manual") {
    return (
      <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
        <h4 className="font-bold text-[#0A0A0A]">{label}</h4>
        <p className="mt-1 font-medium text-[#191B23]">{item.value}</p>
        <p className="mt-1 text-xs font-semibold text-amber-900">
          (edited by you; not source-confirmed)
        </p>
      </div>
    );
  }
  const message = item.quote ? (messages ?? []).find((m) => m.id === item.message_id) : null;
  const at = message && item.quote ? message.text.indexOf(item.quote) : -1;
  return (
    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-bold text-[#0A0A0A]">{label}</h4>
        <span className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-[#434655]">
          {STATUS_LABEL[item.status] ?? item.status}
        </span>
      </div>
      <p className="mt-1 font-medium text-[#191B23]">{item.value}</p>
      {at < 0 ? (
        <p className="mt-1.5 text-xs text-[#434655]">No exact quote in this version.</p>
      ) : (
        <p className="mt-1.5 whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-2.5 text-xs leading-relaxed text-[#191B23]">
          {message.text.slice(0, at)}
          <mark className="rounded bg-[#FACC15]/70 px-0.5 font-semibold text-[#111827]">
            {item.quote}
          </mark>
          {message.text.slice(at + item.quote.length)}
        </p>
      )}
    </div>
  );
}

export default function VersionCompare({ earlier, later, onClose, onApprove, onApplyChoices }) {
  const [diff, setDiff] = useState(null);
  const [error, setError] = useState("");
  const [row, setRow] = useState(null);
  const heading = useRef(null);
  const drawer = useRef(null);
  const opener = useRef(null);

  useEffect(() => {
    setDiff(null);
    setRow(null);
    setError("");
    try {
      setDiff(diffSnapshots(earlier, later));
    } catch {
      setError("Could not compare these versions.");
    }
  }, [earlier, later]);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  useEffect(() => {
    if (row) drawer.current?.focus();
  }, [row]);

  function closeDrawer() {
    setRow(null);
    requestAnimationFrame(() => opener.current?.focus());
  }

  return (
    <div className="space-y-4 rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3
            ref={heading}
            tabIndex={-1}
            className="text-base font-extrabold tracking-tight text-[#0A0A0A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
          >
            Compare v{earlier.number} with v{later.number}
          </h3>
          <p className="mt-0.5 text-xs text-[#434655]">
            Computed locally from your saved versions. Click any change row to inspect exact quotes.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-full border border-slate-300 bg-white px-3.5 text-xs font-semibold text-[#191B23] transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          Close
        </button>
      </div>

      {(error || !diff) && (
        <p role="status" className="text-sm font-medium text-[#434655]">
          {error || "Comparing…"}
        </p>
      )}

      {diff && (
        <>
          <div className="flex flex-wrap gap-2" aria-label="Change summary">
            {[
              ["added", `${diff.summary.added} added`],
              ["removed", `${diff.summary.removed} removed`],
              ["modified", `${diff.summary.modified} modified`],
              ["conflict", `${diff.summary.conflicts} conflict${diff.summary.conflicts === 1 ? "" : "s"}`],
            ].map(([key, label]) => {
              const meta = CHANGE_META[key];
              const Icon = meta.Icon;
              return (
                <span
                  key={key}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${meta.badge}`}
                >
                  <Icon className="h-3 w-3" aria-hidden="true" />
                  {label}
                </span>
              );
            })}
          </div>

          {!diff.rows.length ? (
            <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-[#434655]">
              No differences in the brief fields between v{diff.from.number} and v{diff.to.number}.
            </p>
          ) : (
            <ul className="space-y-2">
              {diff.rows.map((r) => {
                const meta = CHANGE_META[r.change] ?? CHANGE_META.modified;
                const Icon = meta.Icon;
                return (
                  <li key={r.field}>
                    <button
                      type="button"
                      onClick={(e) => {
                        opener.current = e.currentTarget;
                        setRow(r);
                      }}
                      className={`grid w-full cursor-pointer grid-cols-1 gap-2 rounded-xl border bg-white p-3 text-left text-sm transition sm:grid-cols-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed] ${meta.card}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
                        <span className="font-bold text-[#0A0A0A]">{r.field}</span>
                        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${meta.badge}`}>
                          <Icon className="h-3 w-3" aria-hidden="true" />
                          {meta.label}
                        </span>
                      </div>
                      <div className="text-xs text-[#434655]">
                        <span className="font-semibold text-[#191B23]">Before (v{diff.from.number}): </span>
                        {r.before?.value ?? "not present"}
                        {r.before && (
                          <span className="ml-1.5 text-[11px] text-slate-500">
                            ({STATUS_LABEL[r.before.status] ?? r.before.status})
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#434655]">
                        <span className="font-semibold text-[#191B23]">After (v{diff.to.number}): </span>
                        {r.after?.value ?? "not present"}
                        {r.after && (
                          <span className="ml-1.5 text-[11px] text-slate-500">
                            ({STATUS_LABEL[r.after.status] ?? r.after.status})
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <ConflictResolver
            key={`${diff.from.version_id}-${diff.to.version_id}`}
            diff={diff}
            approved={later.status === "approved"}
            onApply={onApplyChoices ? (picks) => onApplyChoices(earlier, later, picks) : null}
            onApprove={(picks) => onApprove(earlier, later, picks)}
          />
          <ChangePacketPanel earlier={earlier} later={later} />
        </>
      )}

      {row && diff && (
        <>
          <div
            className="fixed inset-0 z-30 bg-slate-950/30"
            aria-hidden="true"
            onClick={closeDrawer}
          />
          <aside
            ref={drawer}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={`Evidence for ${row.field}`}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                closeDrawer();
              }
            }}
            className="fixed inset-y-0 right-0 z-40 w-full max-w-md overflow-y-auto border-l border-slate-300 bg-white p-5 shadow-2xl focus-visible:outline-none"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <h3 className="text-base font-extrabold text-[#0A0A0A]">Evidence: {row.field}</h3>
              <button
                type="button"
                onClick={closeDrawer}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-full border border-slate-300 px-3 text-xs font-semibold text-[#191B23] hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Close
              </button>
            </div>
            <Evidence label={`Earlier, v${diff.from.number}`} item={row.before} messages={diff.from.messages} />
            <Evidence label={`Newer, v${diff.to.number}`} item={row.after} messages={diff.to.messages} />
          </aside>
        </>
      )}
    </div>
  );
}
