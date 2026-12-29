import { useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, ClipboardList, FlaskConical, ShieldAlert } from "lucide-react";
import { buildTraceabilityMatrix } from "../utils/traceability.js";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "quoted", label: "With client quote" },
  { id: "edited", label: "User-edited" },
  { id: "deps", label: "Has dependencies" },
];

export default function TraceabilityMatrixPanel({
  snapshot,
  brief,
  dependencyGraph,
  responsibilities,
  questions,
  unresolvedConflictFields,
  approved,
  versionNumber,
}) {
  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState("all");
  const [selectedId, setSelectedId] = useState(null);

  const matrix = useMemo(
    () =>
      buildTraceabilityMatrix({
        snapshot,
        brief,
        dependencyGraph,
        responsibilities,
        questions,
        unresolvedConflictFields,
        approved,
        versionNumber,
      }),
    [snapshot, brief, dependencyGraph, responsibilities, questions, unresolvedConflictFields, approved, versionNumber]
  );

  const visibleRows = useMemo(() => {
    if (filter === "quoted") return matrix.rows.filter((r) => Boolean(r.quote));
    if (filter === "edited") return matrix.rows.filter((r) => r.edited);
    if (filter === "deps") return matrix.rows.filter((r) => r.dependencies.length > 0);
    return matrix.rows;
  }, [matrix.rows, filter]);

  if (!matrix.rows.length) return null;

  const { metrics } = matrix;
  const activeRow = visibleRows.find((r) => r.id === selectedId) || null;

  return (
    <section
      aria-labelledby="traceability-heading"
      className="mx-auto max-w-6xl px-4 sm:px-6"
    >
      <div className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-[#2563EB]" aria-hidden="true" />
              <h2 id="traceability-heading" className="text-lg font-bold tracking-tight text-[#0F172A]">
                Requirement Traceability &amp; Delivery Readiness
              </h2>
              <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                v{versionNumber} · {metrics.approvalStatus}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#475569]">
              Stable <code className="font-mono">REQ-xxx</code> IDs linking client-confirmed evidence to{" "}
              <span className="font-semibold text-[#334155]">suggested</span> acceptance criteria and test scenarios (status:{" "}
              <span className="font-semibold text-[#B45309]">not run</span>).
            </p>
          </div>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-white px-4 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          >
            <span>{expanded ? "Hide matrix" : `View matrix (${matrix.rows.length})`}</span>
            {expanded ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>

        {/* Live delivery readiness metrics computed strictly from app state */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
          <MetricCard label="Confirmed reqs" value={metrics.confirmedRequirements} tone="blue" />
          <MetricCard label="With client quote" value={metrics.withClientQuote} tone="green" />
          <MetricCard label="With criteria*" value={metrics.withAcceptanceCriteria} tone="slate" />
          <MetricCard label="With test cases*" value={metrics.withSuggestedTests} tone="slate" />
          <MetricCard label="Marked done" value={metrics.verifiedRequirements} tone="green" />
          <MetricCard label="Open questions" value={metrics.unresolvedQuestions} tone={metrics.unresolvedQuestions > 0 ? "amber" : "slate"} />
          <MetricCard label="Open conflicts" value={metrics.openConflicts} tone={metrics.openConflicts > 0 ? "red" : "slate"} />
        </div>
        <p className="mt-2 text-[11px] text-[#64748B]">
          *Generated suggestions to review before build. No automated test is claimed as executed.
          {metrics.blockedDependencies > 0 && (
            <span className="ml-2 inline-flex items-center gap-1 font-semibold text-[#B45309]">
              <ShieldAlert className="h-3 w-3" aria-hidden="true" />
              {metrics.blockedDependencies} prerequisite dependency link(s) detected.
            </span>
          )}
        </p>

        {expanded && (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter traceability requirements">
              {FILTERS.map((f) => {
                const active = filter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilter(f.id)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] ${
                      active
                        ? "bg-[#0F172A] text-white"
                        : "border border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
              <span className="ml-auto text-xs text-[#64748B]">{visibleRows.length} shown</span>
            </div>

            {visibleRows.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 text-xs text-[#475569]">
                No requirements match the selected filter.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#E2E8F0]">
                <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                  <thead className="bg-[#F8FAFC] text-[#475569]">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">ID</th>
                      <th className="px-3 py-2.5 font-semibold">Requirement</th>
                      <th className="px-3 py-2.5 font-semibold">Evidence / Source</th>
                      <th className="px-3 py-2.5 font-semibold">Dependencies</th>
                      <th className="px-3 py-2.5 font-semibold">Owner</th>
                      <th className="px-3 py-2.5 font-semibold">Test status</th>
                      <th className="px-3 py-2.5 font-semibold">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {visibleRows.map((row) => {
                      const isSelected = activeRow?.id === row.id;
                      return (
                        <tr
                          key={row.id}
                          className={isSelected ? "bg-[#EFF6FF]/60" : "hover:bg-[#F8FAFC]"}
                        >
                          <td className="whitespace-nowrap px-3 py-2.5 font-mono font-semibold text-[#1D4ED8]">
                            {row.id}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-[#0F172A]">{row.title}</div>
                            <div className="mt-0.5 text-[11px] text-[#64748B]">
                              {row.category} · {row.priority} priority
                            </div>
                          </td>
                          <td className="max-w-[220px] px-3 py-2.5">
                            {row.edited ? (
                              <span className="inline-flex rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold text-[#92400E]">
                                User-edited (not quoted)
                              </span>
                            ) : row.quote ? (
                              <q className="line-clamp-2 text-[11px] text-[#334155]">{row.quote}</q>
                            ) : (
                              <span className="text-[11px] text-[#64748B]">Confirmed item (no quote span)</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-[11px] text-[#475569]">
                            {row.dependencies.length ? row.dependencies.join(", ") : "None detected"}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-[11px] text-[#334155]">
                            {row.owner}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-semibold text-[#475569]">
                              <FlaskConical className="h-3 w-3" aria-hidden="true" />
                              Not run
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5">
                            <button
                              type="button"
                              onClick={() => setSelectedId(isSelected ? null : row.id)}
                              className="cursor-pointer font-semibold text-[#2563EB] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                            >
                              {isSelected ? "Close" : "Criteria"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {activeRow && (
              <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF]/60 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-[#0F172A]">
                    <span className="mr-2 font-mono text-[#1D4ED8]">{activeRow.id}</span>
                    {activeRow.title}
                  </div>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]">
                    Generated suggestions — review before build
                  </span>
                </div>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <div>
                    <h3 className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                      Suggested acceptance criteria
                    </h3>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[#334155]">
                      {activeRow.acceptanceCriteria.map((c, idx) => (
                        <li key={idx}>{c}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                      <FlaskConical className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
                      Suggested test scenarios (not executed)
                    </h3>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[#334155]">
                      {activeRow.suggestedTests.map((t, idx) => (
                        <li key={idx}>{t}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function MetricCard({ label, value, tone }) {
  const toneClass =
    tone === "blue"
      ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]"
      : tone === "green"
      ? "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]"
      : tone === "amber"
      ? "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]"
      : tone === "red"
      ? "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]"
      : "bg-[#F8FAFC] text-[#334155] border-[#E2E8F0]";

  return (
    <div className={`rounded-xl border px-3 py-2 ${toneClass}`}>
      <div className="text-lg font-bold leading-tight tabular-nums">{value}</div>
      <div className="mt-0.5 text-[11px] font-medium leading-tight opacity-90">{label}</div>
    </div>
  );
}
