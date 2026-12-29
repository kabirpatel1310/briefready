import { useState } from "react";
import { AlertTriangle, CheckCircle2, ShieldCheck } from "lucide-react";

const CHOICES = [
  ["keep_earlier", "Keep earlier"],
  ["use_newer", "Use newer"],
  ["custom", "Enter custom value"],
];

export default function ConflictResolver({ diff, approved, onApply, onApprove }) {
  const [picks, setPicks] = useState({});
  const [reviewed, setReviewed] = useState(false);
  const [message, setMessage] = useState("");
  const [applying, setApplying] = useState(false);
  const conflicts = diff.rows.filter((r) => r.change === "conflict");
  const open = conflicts.filter(({ field }) => {
    const p = picks[field];
    return !p?.choice || (p.choice === "custom" && !p.value?.trim());
  }).length;

  function pick(field, patch) {
    setPicks((all) => ({ ...all, [field]: { ...all[field], ...patch } }));
    setReviewed(false);
    setMessage("");
  }

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      {conflicts.length > 0 && (
        <div className="space-y-3">
          {conflicts.map(({ field, before, after }) => (
            <fieldset key={field} className="rounded-xl border border-red-200 bg-red-50/40 p-3.5">
              <legend className="inline-flex items-center gap-1.5 rounded-full border border-red-300 bg-white px-2.5 py-0.5 text-xs font-bold text-red-900">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                Conflict: {field}
              </legend>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                {CHOICES.map(([value, label]) => (
                  <label
                    key={value}
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-medium text-[#191B23]"
                  >
                    <input
                      type="radio"
                      name={`conflict-${field}`}
                      checked={picks[field]?.choice === value}
                      onChange={() => pick(field, { choice: value })}
                      className="h-4 w-4 accent-[#0A0A0A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
                    />
                    <span>
                      {label}
                      {value === "keep_earlier" ? ` (“${before?.value ?? "not present"}”)` : value === "use_newer" ? ` (“${after?.value ?? "not present"}”)` : ""}
                    </span>
                  </label>
                ))}
              </div>
              {picks[field]?.choice === "custom" && (
                <div className="mt-2">
                  <input
                    type="text"
                    aria-label={`Custom value for ${field}`}
                    placeholder="Type a custom value (marked as edited by you, not client evidence)"
                    value={picks[field].value ?? ""}
                    onChange={(e) => pick(field, { value: e.target.value })}
                    className="block min-h-[42px] w-full rounded-lg border border-slate-400 bg-white px-3 py-2 text-sm text-[#0A0A0A] focus:border-[#0876ed] focus:outline-none focus:ring-2 focus:ring-[#0876ed]/25"
                  />
                  <p className="mt-1 text-[11px] font-medium text-amber-900">
                    Custom values are never shown as client evidence — they are labeled “(edited by you)”.
                  </p>
                </div>
              )}
            </fieldset>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-semibold text-[#191B23]">
          <input
            type="checkbox"
            checked={reviewed}
            onChange={(e) => setReviewed(e.target.checked)}
            className="h-4 w-4 accent-[#0A0A0A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
          />
          I reviewed these changes
        </label>

        <p aria-live="polite" className="text-xs font-semibold text-[#434655]">
          {open ? `${open} conflict${open === 1 ? "" : "s"} still to resolve.` : conflicts.length ? "Choices selected; not yet applied." : "No conflicts between these versions."}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {onApply && conflicts.length > 0 && (
          <button
            type="button"
            disabled={applying || open > 0 || !reviewed}
            onClick={async () => {
              setApplying(true);
              try {
                setMessage(await onApply(picks));
              } finally {
                setApplying(false);
              }
            }}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 text-xs font-semibold text-[#191B23] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Apply choices to brief
          </button>
        )}

        <button
          type="button"
          disabled={applying || approved || open > 0 || !reviewed}
          onClick={async () => {
            setApplying(true);
            try {
              setMessage(await onApprove(picks));
            } finally {
              setApplying(false);
            }
          }}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full bg-[#0A0A0A] px-5 text-xs font-semibold text-white transition hover:bg-[#191B23] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          {approved ? `v${diff.to.number} is approved` : `Approve v${diff.to.number}`}
        </button>
      </div>

      {message && (
        <p role="status" className="text-xs font-semibold text-emerald-800">
          {message}
        </p>
      )}
    </div>
  );
}
