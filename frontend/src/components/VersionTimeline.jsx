import { useState } from "react";
import { Check, Download, GitCompare, History, Lock, MessageSquare, Pencil, Search, ShieldCheck, Trash2 } from "lucide-react";
import VersionCompare from "./VersionCompare";
import BriefOutput from "./BriefOutput";
import { outputSnapshot } from "../utils/briefOutput.js";
import { buildVersionedHtml, buildVersionedJson, buildVersionedMarkdown } from "../utils/exportFormats.js";

function downloadText(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const TRIGGER_META = {
  analyze: { label: "Analysis", Icon: Search },
  reply: { label: "Reply", Icon: MessageSquare },
  edit: { label: "Edit", Icon: Pencil },
};

export default function VersionTimeline({ versions, error, onClear, onApprove, onApplyChoices }) {
  const [picked, setPicked] = useState([]);
  const chosen = versions.filter((v) => picked.includes(v.version_id));

  function toggle(id) {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p.slice(-1), id]));
  }

  if (!versions.length && !error) return null;

  return (
    <section
      aria-labelledby="history-heading"
      className="no-print mx-auto max-w-6xl px-4 pb-6 sm:px-6"
    >
      <div className="instantly-shadow rounded-[24px] border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#EFF6FF] text-[#2563EB]">
                <History className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 id="history-heading" className="text-lg font-extrabold tracking-tight text-[#0A0A0A]">
                Version timeline
              </h2>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#434655]">
                {versions.length} saved
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#434655] sm:text-sm">
              Pick any two versions to compare changes and resolve conflicts. Version history stays locally in this browser; only redacted snapshots you choose to share are sent to the server when you create a revocable share link.
            </p>
          </div>

          {versions.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Delete all version history from this browser?")) {
                  setPicked([]);
                  onClear();
                }
              }}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 text-xs font-semibold text-[#434655] transition hover:border-red-300 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear history
            </button>
          )}
        </div>

        {error && (
          <p role="status" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
            {error}
          </p>
        )}

        <div className="mt-4 flex flex-nowrap items-center gap-2 overflow-x-auto pb-2" role="group" aria-label="Saved versions">
          {versions.map((v) => {
            const isPicked = picked.includes(v.version_id);
            const trigger = TRIGGER_META[v.trigger] ?? TRIGGER_META.analyze;
            const TriggerIcon = trigger.Icon;
            const isApproved = v.status === "approved";

            return (
              <button
                key={v.version_id}
                type="button"
                aria-pressed={isPicked}
                onClick={() => toggle(v.version_id)}
                className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed] ${
                  isPicked
                    ? "border-[#0A0A0A] bg-[#0A0A0A] text-white shadow-sm"
                    : "border-slate-300 bg-white text-[#191B23] hover:border-[#2563EB]/60 hover:bg-[#F8FAFC]"
                }`}
              >
                {isPicked ? (
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <TriggerIcon className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                )}
                <span>v{v.number}</span>
                <span className="opacity-60">·</span>
                <span>{trigger.label}</span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                    isApproved
                      ? isPicked
                        ? "bg-emerald-500/25 text-emerald-100"
                        : "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : isPicked
                        ? "bg-amber-400/25 text-amber-100"
                        : "bg-amber-50 text-amber-900 border border-amber-300"
                  }`}
                >
                  {isApproved ? (
                    <ShieldCheck className="h-2.5 w-2.5" aria-hidden="true" />
                  ) : (
                    <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                  )}
                  {isApproved ? "Approved" : "Draft"}
                </span>
              </button>
            );
          })}
        </div>

        {chosen.length === 1 && (
          <div className="mt-4 space-y-3">
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#434655]">
              <GitCompare className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
              Viewing v{chosen[0].number} (read-only). Pick one more version to compare.
            </p>
            <div className="rounded-[18px] border border-slate-200 bg-[#F8FAFC] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <span className="text-xs font-bold uppercase tracking-wide text-[#0A0A0A]">
                  v{chosen[0].number} · {chosen[0].status === "approved" ? "Approved" : "Draft"} (read-only)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {chosen[0].brief && (() => {
                    const snap = outputSnapshot(chosen[0].brief, chosen[0].questions ?? []);
                    const meta = { versionNumber: chosen[0].number, approved: chosen[0].status === "approved" };
                    const suffix = meta.approved ? `v${meta.versionNumber}` : `v${meta.versionNumber}-DRAFT`;
                    return (
                      <>
                        <button
                          type="button"
                          onClick={() => downloadText(buildVersionedMarkdown(snap, meta), `briefready-${suffix}.md`, "text/markdown;charset=utf-8")}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#191B23] hover:bg-slate-50"
                        >
                          <Download className="h-3 w-3" aria-hidden="true" />
                          .md
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadText(buildVersionedHtml(snap, meta), `briefready-${suffix}.html`, "text/html;charset=utf-8")}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#191B23] hover:bg-slate-50"
                        >
                          <Download className="h-3 w-3" aria-hidden="true" />
                          .html
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadText(buildVersionedJson(snap, meta), `briefready-${suffix}.json`, "application/json;charset=utf-8")}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#191B23] hover:bg-slate-50"
                        >
                          <Download className="h-3 w-3" aria-hidden="true" />
                          .json
                        </button>
                      </>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() => setPicked([])}
                    className="cursor-pointer text-xs font-semibold text-[#434655] underline hover:text-[#0A0A0A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
                  >
                    Close preview
                  </button>
                </div>
              </div>
              {chosen[0].brief ? (
                <BriefOutput snapshot={outputSnapshot(chosen[0].brief, [])} includeFields />
              ) : (
                <p className="text-xs text-[#434655]">No brief data saved for this version.</p>
              )}
            </div>
          </div>
        )}

        {chosen.length === 2 && (
          <div className="mt-4">
            <VersionCompare
              earlier={chosen[0]}
              later={chosen[1]}
              onClose={() => setPicked([])}
              onApprove={onApprove}
              onApplyChoices={onApplyChoices}
            />
          </div>
        )}
      </div>
    </section>
  );
}
