import { useMemo, useRef, useState } from "react";
import { AlertTriangle, FileText } from "lucide-react";
import ClaimCard from "./ClaimCard";
import Legend from "./Legend";

const MARK_CLASSES = {
  confirmed:
    "bg-teal-100 text-teal-950 border-b-2 border-teal-500 hover:bg-teal-200/80",
  unclear:
    "bg-amber-100 text-amber-950 border-b-2 border-amber-500 hover:bg-amber-200/80",
  excluded:
    "bg-slate-200 text-slate-900 border-b-2 border-slate-500 line-through decoration-slate-500 hover:bg-slate-300/80",
};

function buildHighlightSegments(text, spans) {
  if (!text) return [{ type: "text", text: "" }];

  const valid = [...spans]
    .filter(
      (s) =>
        typeof s.start === "number" &&
        typeof s.end === "number" &&
        s.start >= 0 &&
        s.end <= text.length &&
        s.start < s.end
    )
    .sort((a, b) => a.start - b.start || a.end - b.end);

  // Enforce non-overlapping spans even if an edge response has overlap
  const clean = [];
  let cursor = 0;
  for (const item of valid) {
    if (item.start < cursor) continue;
    clean.push(item);
    cursor = item.end;
  }

  const segments = [];
  let pos = 0;
  for (const item of clean) {
    if (item.start > pos) {
      segments.push({ type: "text", text: text.slice(pos, item.start) });
    }
    segments.push({
      type: "mark",
      text: text.slice(item.start, item.end),
      claim: item,
    });
    pos = item.end;
  }
  if (pos < text.length) {
    segments.push({ type: "text", text: text.slice(pos) });
  }
  return segments;
}

export default function ReviewPanel({ requestText, analysis }) {
  const [focusedId, setFocusedId] = useState(null);
  const markRefs = useRef({});
  const cardRefs = useRef({});

  const allSpans = useMemo(() => {
    const claims = Array.isArray(analysis?.claims) ? analysis.claims : [];
    const excluded = Array.isArray(analysis?.excluded) ? analysis.excluded : [];
    return [...claims, ...excluded];
  }, [analysis]);

  const segments = useMemo(
    () => buildHighlightSegments(requestText, allSpans),
    [requestText, allSpans]
  );

  const confirmed = (analysis?.claims || []).filter((c) => c.label === "confirmed");
  const unclear = (analysis?.claims || []).filter((c) => c.label === "unclear");
  const excluded = analysis?.excluded || [];
  const missing = analysis?.missing || [];
  const vagueTerms = analysis?.vague_terms || [];
  const stated = analysis?.completeness?.stated ?? confirmed.length;
  const total = analysis?.completeness?.total ?? 10;
  const pct = total > 0 ? Math.min(100, Math.round((stated / total) * 100)) : 0;

  function focusHighlightFromCard(claim) {
    setFocusedId(claim.id);
    const el = markRefs.current[claim.id];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  function focusCardFromHighlight(claim) {
    setFocusedId(claim.id);
    const el = cardRefs.current[claim.id];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  return (
    <section
      aria-labelledby="review-heading"
      className="no-print animate-fade-slide-up mx-auto max-w-6xl px-4 py-6 sm:px-6"
    >
      {/* Rules-only banner */}
      {analysis.mode === "rules_only" && (
        <div
          role="status"
          className="mb-5 flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950 shadow-2xs"
        >
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
          <span>
            {Array.isArray(analysis.warnings) && analysis.warnings.length > 0
              ? analysis.warnings.join(" ")
              : "AI analysis unavailable. Showing rule-based results."}
          </span>
        </div>
      )}

      {/* Top pipeline container */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_8px_36px_rgba(15,23,42,0.05)] sm:p-7">
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-blue-50 px-3 py-0.5 text-xs font-semibold text-blue-700">
                01 / Evidence Review
              </span>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-slate-700">
                Type: {analysis.request_type || "other"}
              </span>
            </div>
            <h2 id="review-heading" className="mt-2 text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">
              Original wording vs. extracted evidence
            </h2>
          </div>

          {/* Completeness bar */}
          <div className="w-full max-w-xs rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>Request completeness</span>
              <span className="text-blue-700">
                {stated} of {total} key decisions stated
              </span>
            </div>
            <div
              className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200"
              role="progressbar"
              aria-valuenow={stated}
              aria-valuemin={0}
              aria-valuemax={total}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-500 transition-all duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="mt-4">
          <Legend vagueTerms={vagueTerms} />
        </div>

        {/* Two columns on desktop; stacked on mobile */}
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* Left column: original text with plain-text <mark> highlights */}
          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-24 rounded-2xl border border-slate-200 bg-slate-50/80 p-5">
              <div className="mb-3 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <FileText className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                  Original client request
                </span>
                <span className="text-[11px] font-medium text-slate-400">
                  Click highlight to jump
                </span>
              </div>

              <div className="whitespace-pre-wrap break-words rounded-xl border border-slate-200/80 bg-white p-4 text-sm leading-7 text-slate-900 sm:text-[15px]">
                {segments.map((seg, idx) => {
                  if (seg.type === "text") {
                    return <span key={`txt-${idx}`}>{seg.text}</span>;
                  }
                  const claim = seg.claim;
                  const markClass = MARK_CLASSES[claim.label] || MARK_CLASSES.unclear;
                  const isFocused = focusedId === claim.id;
                  return (
                    <mark
                      key={`mk-${claim.id}-${idx}`}
                      ref={(el) => {
                        markRefs.current[claim.id] = el;
                      }}
                      role="button"
                      tabIndex={0}
                      onClick={() => focusCardFromHighlight(claim)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          focusCardFromHighlight(claim);
                        }
                      }}
                      title={`${claim.label.toUpperCase()} (${claim.topic}): ${claim.reason}`}
                      className={`cursor-pointer rounded px-1 py-0.5 font-medium transition-all ${markClass} ${
                        isFocused ? "ring-2 ring-blue-600 ring-offset-1 animate-pulse-ring" : ""
                      }`}
                    >
                      {seg.text}
                    </mark>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right column: grouped ClaimCards */}
          <div className="space-y-5 lg:col-span-7">
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800">
                Confirmed ({confirmed.length})
              </h3>
              {confirmed.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-slate-500">
                  No confirmed items with exact evidence yet.
                </p>
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {confirmed.map((c) => (
                    <ClaimCard
                      key={c.id}
                      item={c}
                      status="confirmed"
                      isFocused={focusedId === c.id}
                      cardRef={(el) => {
                        cardRefs.current[c.id] = el;
                      }}
                      onSelect={focusHighlightFromCard}
                    />
                  ))}
                </div>
              )}
            </div>

            {unclear.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-800">
                  Unclear / Hedged ({unclear.length})
                </h3>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {unclear.map((c) => (
                    <ClaimCard
                      key={c.id}
                      item={c}
                      status="unclear"
                      isFocused={focusedId === c.id}
                      cardRef={(el) => {
                        cardRefs.current[c.id] = el;
                      }}
                      onSelect={focusHighlightFromCard}
                    />
                  ))}
                </div>
              </div>
            )}

            {excluded.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Excluded ({excluded.length})
                </h3>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {excluded.map((c) => (
                    <ClaimCard
                      key={c.id}
                      item={c}
                      status="excluded"
                      isFocused={focusedId === c.id}
                      cardRef={(el) => {
                        cardRefs.current[c.id] = el;
                      }}
                      onSelect={focusHighlightFromCard}
                    />
                  ))}
                </div>
              </div>
            )}

            {missing.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-rose-800">
                  Missing decisions ({missing.length})
                </h3>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {missing.map((m, idx) => (
                    <ClaimCard
                      key={`${m.topic}-${idx}`}
                      item={m}
                      status="missing"
                      isFocused={false}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
