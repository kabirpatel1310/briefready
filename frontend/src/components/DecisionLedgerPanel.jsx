import { useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  History,
  Pencil,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { buildLedgerEntries } from "../history/ledger.js";

const FILTERS = [
  ["all", "All"],
  ["confirmed", "Confirmed"],
  ["unclear", "Unclear"],
  ["excluded", "Excluded"],
  ["manual", "User-edited"],
  ["blocked", "Blocked"],
];

const CLASS_META = {
  confirmed: { label: "Confirmed", Icon: CheckCircle2, cls: "border-emerald-300 bg-emerald-50 text-emerald-900" },
  unclear: { label: "Unclear", Icon: HelpCircle, cls: "border-amber-300 bg-amber-50 text-amber-900" },
  excluded: { label: "Excluded", Icon: XCircle, cls: "border-slate-400 bg-slate-100 text-slate-900" },
  manual: { label: "Edited by you", Icon: Pencil, cls: "border-blue-300 bg-blue-50 text-blue-900" },
  missing: { label: "Missing", Icon: AlertTriangle, cls: "border-red-300 bg-red-50 text-red-900" },
};

export default function DecisionLedgerPanel({
  analysis,
  brief,
  questions = [],
  versions = [],
  events = [],
  readiness = null,
}) {
  const [filter, setFilter] = useState("all");
  const [expandedId, setExpandedId] = useState(null);

  const entries = useMemo(
    () => buildLedgerEntries({ analysis, brief, questions, versions, events, readiness }),
    [analysis, brief, questions, versions, events, readiness]
  );

  const filtered = useMemo(() => {
    if (filter === "all") return entries;
    if (filter === "blocked") return entries.filter((e) => e.blockers.length > 0);
    return entries.filter((e) => e.classification === filter);
  }, [entries, filter]);

  const counts = useMemo(
    () => ({
      confirmed: entries.filter((e) => e.classification === "confirmed").length,
      unclear: entries.filter((e) => e.classification === "unclear").length,
      excluded: entries.filter((e) => e.classification === "excluded").length,
      blocked: entries.filter((e) => e.blockers.length > 0).length,
      approvals: events.filter((e) => e.type === "version_approved").length,
      receipts: events.filter((e) => e.type === "receipt_generated").length,
    }),
    [entries, events]
  );

  const recentEvents = useMemo(() => [...events].reverse().slice(0, 8), [events]);

  if (!analysis || !brief) return null;

  return (
    <section
      aria-labelledby="ledger-heading"
      className="no-print mx-auto max-w-6xl px-4 sm:px-6"
    >
      <div className="instantly-shadow space-y-4 rounded-[24px] border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#EFF6FF] text-[#2563EB]">
                <BookOpenCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 id="ledger-heading" className="text-lg font-extrabold tracking-tight text-[#0A0A0A]">
                Decision Ledger
              </h2>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#434655]">
                {entries.length} requirement{entries.length === 1 ? "" : "s"} · {events.length} event{events.length === 1 ? "" : "s"}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#434655]">
              Trace every requirement from source quote through clarification, conflict resolution, approval, and decision receipt. Stored locally in this browser (not a tamper-proof server log).
            </p>
          </div>
        </div>

        {/* Summary chips derived strictly from real project data */}
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-900">
            {counts.confirmed} confirmed
          </span>
          <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 font-semibold text-amber-900">
            {counts.unclear} unclear
          </span>
          <span className="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-1 font-semibold text-slate-800">
            {counts.excluded} excluded
          </span>
          <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-1 font-semibold text-red-900">
            {counts.blocked} blocked
          </span>
          <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 font-semibold text-blue-900">
            {counts.approvals} approval{counts.approvals === 1 ? "" : "s"}
          </span>
          <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 font-semibold text-[#434655]">
            {counts.receipts} receipt{counts.receipts === 1 ? "" : "s"}
          </span>
        </div>

        {/* Filter bar */}
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter decision ledger">
          {FILTERS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={`min-h-[34px] cursor-pointer rounded-full border px-3 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed] ${
                filter === key
                  ? "border-[#0A0A0A] bg-[#0A0A0A] text-white"
                  : "border-slate-300 bg-white text-[#434655] hover:bg-slate-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Entries list */}
        {!filtered.length ? (
          <p className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 text-xs text-[#434655]">
            No requirements match this filter yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {filtered.map((entry) => {
              const meta = CLASS_META[entry.classification] ?? CLASS_META.unclear;
              const StatusIcon = meta.Icon;
              const isOpen = expandedId === entry.requirement_id;
              return (
                <li key={entry.requirement_id} className="rounded-xl border border-slate-200 bg-[#F8FAFC]">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setExpandedId(isOpen ? null : entry.requirement_id)}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 p-3 text-left text-xs focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#0876ed] rounded-xl"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <strong className="capitalize text-[#0A0A0A]">{entry.title}</strong>
                        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.cls}`}>
                          <StatusIcon className="h-3 w-3" aria-hidden="true" />
                          {meta.label}
                        </span>
                        {entry.blockers.length > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-900">
                            <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                            {entry.blockers.length} blocker{entry.blockers.length === 1 ? "" : "s"}
                          </span>
                        )}
                        {entry.version_number && (
                          <span className="text-[10px] font-semibold text-slate-500">
                            v{entry.version_number} · {entry.version_status}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[#434655]">{entry.value || "No value recorded"}</p>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-[#434655]" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[#434655]" aria-hidden="true" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="space-y-3 border-t border-slate-200 bg-white p-3.5 text-xs">
                      <div>
                        <p className="font-bold text-[#0A0A0A]">Source evidence</p>
                        {entry.user_edited ? (
                          <p className="mt-0.5 font-medium text-amber-900">(edited by you; not source-confirmed)</p>
                        ) : entry.quote ? (
                          <p className="mt-0.5 text-[#191B23]">
                            “{entry.quote}”
                            {entry.start != null && entry.end != null && (
                              <span className="ml-2 text-[10px] text-slate-500">
                                (offsets {entry.start}–{entry.end})
                              </span>
                            )}
                          </p>
                        ) : (
                          <p className="mt-0.5 text-[#434655]">No exact quote recorded.</p>
                        )}
                      </div>

                      {entry.questions.length > 0 && (
                        <div>
                          <p className="font-bold text-[#0A0A0A]">Linked clarification questions</p>
                          <ul className="mt-1 list-disc space-y-1 pl-4 text-[#434655]">
                            {entry.questions.map((q, i) => <li key={i}>{q.text}</li>)}
                          </ul>
                        </div>
                      )}

                      {entry.blockers.length > 0 && (
                        <div>
                          <p className="font-bold text-red-900">Readiness blockers</p>
                          <ul className="mt-1 list-disc space-y-1 pl-4 text-red-800">
                            {entry.blockers.map((b) => <li key={b.id}>{b.title}: {b.next_action}</li>)}
                          </ul>
                        </div>
                      )}

                      {entry.events.length > 0 && (
                        <div>
                          <p className="font-bold text-[#0A0A0A]">Decision events</p>
                          <ul className="mt-1 space-y-1 text-[11px] text-[#434655]">
                            {entry.events.map((ev) => (
                              <li key={ev.event_id}>
                                <span className="font-semibold text-[#191B23]">{ev.summary}</span>
                                {ev.version_number && ` (v${ev.version_number})`}
                                {" · "}
                                {new Date(ev.timestamp).toLocaleString()}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {/* Recent project decision event trail */}
        <div className="border-t border-slate-200 pt-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#0A0A0A]">
            <History className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
            Recent decision events
          </div>
          {!recentEvents.length ? (
            <p className="mt-1 text-[11px] text-[#434655]">
              No decision events recorded yet for this project. Events are logged automatically when you analyze, edit, resolve conflicts, approve, or generate a receipt. Earlier pre-Ledger versions are not retroactively fabricated.
            </p>
          ) : (
            <ul className="mt-2 space-y-1 text-[11px] text-[#434655]">
              {recentEvents.map((ev) => (
                <li key={ev.event_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5">
                  <span>
                    <strong className="text-[#191B23]">{ev.summary}</strong>
                    {ev.version_number ? ` · v${ev.version_number}` : ""}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {new Date(ev.timestamp).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
