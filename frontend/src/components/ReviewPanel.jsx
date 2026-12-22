import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ChevronDown, FileText, Pencil } from "lucide-react";
import { analyze } from "../api";
import AnalysisTabs from "./AnalysisTabs";
import ChangeCard, { isIdenticalChange } from "./ChangeCard";
import Legend from "./Legend";
import { MAX_COMBINED_CHARS } from "../utils/clarifications";
import { scrollToElement } from "../utils/scroll";

const MARK_CLASSES = {
  confirmed:
    "bg-[#15803D]/15 text-[#111827] border-b-2 border-[var(--cat-confirmed)] hover:bg-[#15803D]/25",
  unclear:
    "bg-[#FACC15]/30 text-[#111827] border-b-2 border-[var(--cat-unclear)] hover:bg-[#FACC15]/45",
  excluded:
    "bg-[#0A0A0A]/12 text-[#111827] border-b-2 border-[var(--cat-excluded)] line-through decoration-[var(--cat-excluded)] hover:bg-[#0A0A0A]/20",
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
      className="no-print animate-fade-slide-up mx-auto max-w-6xl scroll-mt-[94px] space-y-5 px-4 py-6 sm:px-6"
    >
      {/* Rules-only banner */}
      {analysis.mode === "rules_only" && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#FCD34D] bg-[#FFFBEB] px-4 py-3 text-xs font-medium text-[#92400E] shadow-2xs sm:text-sm"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706] sm:h-5 sm:w-5" aria-hidden="true" />
            <span>
              {Array.isArray(analysis.warnings) && analysis.warnings.length > 0
                ? analysis.warnings.join(" ")
                : "AI analysis unavailable. Showing rule-based results."}
            </span>
          </div>
          <span className="shrink-0 whitespace-nowrap text-xs font-semibold text-[#92400E]">
            Rules mode
          </span>
        </div>
      )}

      {/* Blue gradient Analysis header card */}
      <div className="stitch-blue-banner rounded-[24px] p-6 text-white shadow-[0_14px_38px_rgba(4,57,94,0.18)] sm:p-7">
        <div
          aria-hidden="true"
          className="stitch-orb-a pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-[#60A5FA]/40 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="stitch-orb-b pointer-events-none absolute -bottom-16 left-12 h-48 w-48 rounded-full bg-[#3B82F6]/35 blur-3xl"
        />

        <div className="relative z-10 flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-white/25 bg-white/15 px-3 py-0.5 text-xs font-semibold text-white backdrop-blur-xs">
                01 / Evidence Review
              </span>
              <span className="rounded-full border border-white/25 bg-white/15 px-3 py-0.5 text-xs font-semibold capitalize text-white backdrop-blur-xs">
                Type: {analysis.request_type || "other"}
              </span>
              {canEditAnswers && typeof onEditAnswers === "function" && (
                <button
                  type="button"
                  onClick={onEditAnswers}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-3 py-0.5 text-xs font-semibold text-[#191B23] shadow-sm transition hover:bg-[#EFF6FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <Pencil className="h-3 w-3 text-[#2563EB]" aria-hidden="true" />
                  <span>Edit answers</span>
                </button>
              )}
            </div>
            <h2
              id="review-heading"
              tabIndex={-1}
              className="mt-3 text-2xl font-extrabold tracking-tight text-white focus:outline-none sm:text-3xl"
            >
              Analysis
            </h2>
          </div>

          {/* White glass Request completeness card */}
          {hasCompleteness && (
            <div
              title="Topics the request covers out of the topics a complete brief needs. Answering questions can increase this."
              className="w-full shrink-0 rounded-[18px] border border-white/30 bg-white/95 p-4 text-[#191B23] shadow-md backdrop-blur-md md:w-auto md:min-w-[270px]"
            >
              <div className="flex items-center justify-between gap-4 text-xs font-semibold">
                <span className="text-[#191B23]">Request completeness</span>
                {showTopicsCovered && (
                  <span className="whitespace-nowrap font-bold text-[#2563EB] tabular-nums">
                    Topics covered: {stated} of {total}
                  </span>
                )}
              </div>
              <div
                className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#E5E9F2]"
                role="progressbar"
                aria-valuenow={stated}
                aria-valuemin={0}
                aria-valuemax={total}
              >
                <div
                  className="h-full rounded-full bg-[#2563EB] transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Main white workspace card */}
      <div className="instantly-shadow rounded-[24px] border border-[#C3C6D7]/60 bg-white p-5 sm:p-7">
        {vagueTerms.length > 0 && (
          <div className="mb-5">
            <Legend vagueTerms={vagueTerms} />
          </div>
        )}

        {/* Categorised segmented pill tabs */}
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

        {/* Conflicts found directly under the analysis tabs */}
        {visibleChanges.length > 0 && (
          <div
            aria-labelledby="conflicts-found-heading"
            aria-live="polite"
            className="mt-6 border-t border-[#C3C6D7]/50 pt-5"
          >
            <h3
              id="conflicts-found-heading"
              className="text-sm font-bold tracking-tight text-[#191B23] sm:text-base"
            >
              Conflicts found
            </h3>
            {conflictError && (
              <p role="alert" className="mt-2 text-xs font-semibold text-[#9F1239]">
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
        <div className="mt-6">
          <button
            type="button"
            aria-expanded={showSource}
            aria-controls="source-highlights-panel"
            onClick={() => setShowSource((prev) => !prev)}
            className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-2 rounded-[16px] border border-[#C3C6D7]/80 bg-[#F7F9FC] px-4 py-3 text-left text-xs font-semibold text-[#191B23] transition hover:border-[#2563EB]/45 hover:bg-[#F3F3FE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] sm:text-sm"
          >
            <span className="inline-flex items-center gap-2.5">
              <FileText className="h-4 w-4 shrink-0 text-[#2563EB]" aria-hidden="true" />
              <span>Show source text with highlights</span>
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-[#434655] motion-safe:transition-transform motion-safe:duration-200 ${
                showSource ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            />
          </button>

          {showSource && (
            <div
              id="source-highlights-panel"
              className="mt-3 rounded-[20px] border border-[#C3C6D7]/70 bg-[#F3F3FE]/65 p-4 sm:p-5"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#434655]">
                  Source text used for this analysis
                </span>
                <span className="text-[11px] font-medium text-[#434655]">
                  Click a highlight to select its tab and item
                </span>
              </div>

              <div className="whitespace-pre-wrap break-words rounded-[14px] border border-[#C3C6D7]/60 bg-white p-4 text-sm leading-7 text-[#191B23] sm:text-[15px]">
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
                      className={`cursor-pointer rounded px-1 py-0.5 font-medium transition-all focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2563EB] ${markClass} ${
                        isFocused ? "ring-2 ring-[#2563EB] ring-offset-1 animate-pulse-ring" : ""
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
