import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp, FileText, Pencil } from "lucide-react";
import { analyze } from "../api";
import AnalysisTabs from "./AnalysisTabs";
import ChangeCard, { isIdenticalChange } from "./ChangeCard";
import Legend from "./Legend";
import { MAX_COMBINED_CHARS } from "../utils/clarifications";
import { scrollToElement } from "../utils/scroll";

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

function getDefaultTab(confirmed, unclear, missing, excluded) {
  if (confirmed.length > 0) return "confirmed";
  if (unclear.length > 0) return "unclear";
  if (missing.length > 0) return "missing";
  if (excluded.length > 0) return "excluded";
  return "confirmed";
}

export default function ReviewPanel({
  sourceText,
  analysis,
  changes = [],
  onConflictResolved,
  canEditAnswers = false,
  onEditAnswers,
  showTopicsCovered = true,
}) {
  const confirmed = useMemo(
    () => (analysis?.claims || []).filter((c) => c.label === "confirmed"),
    [analysis]
  );
  const unclear = useMemo(
    () => (analysis?.claims || []).filter((c) => c.label === "unclear"),
    [analysis]
  );
  const excluded = useMemo(() => analysis?.excluded || [], [analysis]);
  const missing = useMemo(() => analysis?.missing || [], [analysis]);
  const vagueTerms = analysis?.vague_terms || [];

  const [activeTab, setActiveTab] = useState(() =>
    getDefaultTab(confirmed, unclear, missing, excluded)
  );
  const [showSource, setShowSource] = useState(false);
  const [focusedId, setFocusedId] = useState(null);
  const [resolutions, setResolutions] = useState({});
  const [resolvingKey, setResolvingKey] = useState(null);
  const [editingKey, setEditingKey] = useState(null);
  const [customValue, setCustomValue] = useState("");
  const [conflictError, setConflictError] = useState("");
  const markRefs = useRef({});
  const cardRefs = useRef({});
  const pendingScrollRef = useRef(null);

  const visibleChanges = useMemo(
    () => (Array.isArray(changes) ? changes.filter((ch) => !isIdenticalChange(ch)) : []),
    [changes]
  );

  // Reset default tab and collapse source disclosure when analysis object changes
  useEffect(() => {
    setActiveTab(getDefaultTab(confirmed, unclear, missing, excluded));
    setShowSource(false);
    setFocusedId(null);
    setEditingKey(null);
    setCustomValue("");
    setConflictError("");
    pendingScrollRef.current = null;
  }, [analysis, confirmed, unclear, missing, excluded]);

  useEffect(() => {
    setResolutions({});
  }, [changes]);

  // Flush scroll after tab switch or disclosure expansion renders target element
  useEffect(() => {
    const pending = pendingScrollRef.current;
    if (!pending) return;
    const el =
      pending.type === "mark"
        ? markRefs.current[pending.id]
        : cardRefs.current[pending.id];
    if (el) {
      pendingScrollRef.current = null;
      scrollToElement(el, "center");
    }
  }, [activeTab, showSource, focusedId]);

  const allSpans = useMemo(() => {
    const claims = Array.isArray(analysis?.claims) ? analysis.claims : [];
    const excl = Array.isArray(analysis?.excluded) ? analysis.excluded : [];
    return [...claims, ...excl];
  }, [analysis]);

  const segments = useMemo(
    () => buildHighlightSegments(sourceText, allSpans),
    [sourceText, allSpans]
  );

  const completeness = analysis?.completeness;
  const hasCompleteness =
    typeof completeness?.stated === "number" &&
    typeof completeness?.total === "number";
  const stated = hasCompleteness ? completeness.stated : null;
  const total = hasCompleteness ? completeness.total : null;
  const pct =
    hasCompleteness && total > 0
      ? Math.min(100, Math.round((stated / total) * 100))
      : 0;

  async function handleResolveConflict(changeKey, topic, choiceLabel, resolvedValue) {
    const valueText = String(resolvedValue || "").trim();
    if (!valueText) return;

    const actionWord = choiceLabel === "Keep old" ? "keep" : "use";
    const resolutionLine = `Resolved (${topic}): ${actionWord} ${valueText}`;
    const newCombinedText = `${String(sourceText || "")}\n\n${resolutionLine}`;

    if (newCombinedText.length > MAX_COMBINED_CHARS) {
      setConflictError("Too long to add. Shorten the entries.");
      return;
    }

    setResolvingKey(changeKey);
    setConflictError("");
    try {
      const updatedResponse = await analyze(newCombinedText);
      setResolutions((prev) => ({
        ...prev,
        [changeKey]: { choice: choiceLabel, value: valueText },
      }));
      setEditingKey(null);
      if (typeof onConflictResolved === "function") {
        await onConflictResolved({
          data: updatedResponse,
          sourceText: newCombinedText,
        });
      }
    } catch (err) {
      setConflictError(err?.message || "Failed to apply resolution.");
    } finally {
      setResolvingKey(null);
    }
  }

  function focusHighlightFromCard(claim) {
    setFocusedId(claim.id);
    if (!showSource) {
      pendingScrollRef.current = { type: "mark", id: claim.id };
      setShowSource(true);
      return;
    }
    const el = markRefs.current[claim.id];
    if (el) scrollToElement(el, "center");
  }

  function focusCardFromHighlight(claim) {
    const targetTab =
      claim.label === "confirmed" || claim.label === "unclear" || claim.label === "excluded"
        ? claim.label
        : "confirmed";
    setFocusedId(claim.id);
    if (activeTab !== targetTab) {
      pendingScrollRef.current = { type: "card", id: claim.id };
      setActiveTab(targetTab);
      return;
    }
    const el = cardRefs.current[claim.id];
    if (el) scrollToElement(el, "center");
  }

  return (
    <section
      id="analysis-section"
      aria-labelledby="review-heading"
      className="no-print animate-fade-slide-up mx-auto max-w-6xl scroll-mt-[94px] px-4 py-6 sm:px-6"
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

      {/* Analysis container */}
      <div className="instantly-shadow rounded-2xl border border-[#0f0f0f]/8 bg-white p-5 sm:p-7">
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-blue-50 px-3 py-0.5 text-xs font-semibold text-blue-700">
                01 / Evidence Review
              </span>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-slate-700">
                Type: {analysis.request_type || "other"}
              </span>
              {canEditAnswers && typeof onEditAnswers === "function" && (
                <button
                  type="button"
                  onClick={onEditAnswers}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                  <span>Edit answers</span>
                </button>
              )}
            </div>
            <h2
              id="review-heading"
              tabIndex={-1}
              className="mt-2 text-xl font-bold tracking-tight text-slate-950 focus:outline-none sm:text-2xl"
            >
              Analysis
            </h2>
          </div>

          {/* Completeness bar */}
          {hasCompleteness && (
            <div
              title="Topics the request covers out of the topics a complete brief needs. Answering questions can increase this."
              className="w-full max-w-xs rounded-xl border border-slate-200 bg-slate-50/70 p-3"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700">
                <span>Request completeness</span>
                {showTopicsCovered && (
                  <span className="text-blue-700">
                    Topics covered: {stated} of {total}
                  </span>
                )}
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
          )}
        </div>

        <div className="mt-4">
          <Legend vagueTerms={vagueTerms} />
        </div>

        {/* Categorised tabs */}
        <div className="mt-6">
          <AnalysisTabs
            confirmed={confirmed}
            unclear={unclear}
            missing={missing}
            excluded={excluded}
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            focusedId={focusedId}
            cardRefs={cardRefs}
            onSelectClaimCard={focusHighlightFromCard}
          />
        </div>

        {/* Conflicts found directly under the analysis tabs */}
        {visibleChanges.length > 0 && (
          <div
            aria-labelledby="conflicts-found-heading"
            aria-live="polite"
            className="mt-6 border-t border-slate-100 pt-5"
          >
            <h3
              id="conflicts-found-heading"
              className="text-sm font-bold tracking-tight text-slate-950 sm:text-base"
            >
              Conflicts found
            </h3>
            {conflictError && (
              <p role="alert" className="mt-2 text-xs font-semibold text-rose-700">
                {conflictError}
              </p>
            )}
            <div className="mt-3 space-y-3">
              {visibleChanges.map((ch, idx) => {
                const key = `analysis-${ch.topic}-${idx}`;
                return (
                  <ChangeCard
                    key={key}
                    change={ch}
                    changeKey={key}
                    chosen={resolutions[key]}
                    disabled={Boolean(resolvingKey)}
                    isResolvingThis={resolvingKey === key}
                    isEditing={editingKey === key}
                    customValue={customValue}
                    onCustomValueChange={setCustomValue}
                    onStartEdit={(k, val) => {
                      setEditingKey(k);
                      setCustomValue(val);
                    }}
                    onCancelEdit={() => setEditingKey(null)}
                    onResolve={handleResolveConflict}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Collapsed disclosure for source text with evidence highlights */}
        <div className="mt-6 border-t border-slate-100 pt-5">
          <button
            type="button"
            aria-expanded={showSource}
            aria-controls="source-highlights-panel"
            onClick={() => setShowSource((prev) => !prev)}
            className="inline-flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-left text-xs font-semibold text-slate-800 transition hover:border-blue-200 hover:bg-blue-50/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 sm:text-sm"
          >
            <span className="inline-flex items-center gap-2">
              <FileText className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
              <span>Show source text with highlights</span>
            </span>
            {showSource ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            )}
          </button>

          {showSource && (
            <div
              id="source-highlights-panel"
              className="mt-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Source text used for this analysis
                </span>
                <span className="text-[11px] font-medium text-slate-500">
                  Click a highlight to select its tab and item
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
                      className={`cursor-pointer rounded px-1 py-0.5 font-medium transition-all focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600 ${markClass} ${
                        isFocused ? "ring-2 ring-blue-600 ring-offset-1 animate-pulse-ring" : ""
                      }`}
                    >
                      {seg.text}
                    </mark>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
