import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, FileText, Info, Pencil } from "lucide-react";
import { analyze } from "../api";
import AnalysisTabs from "./AnalysisTabs";
import ChangeCard, { isIdenticalChange } from "./ChangeCard";
import Legend from "./Legend";
import { MAX_COMBINED_CHARS, countCharacters } from "../utils/clarifications";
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

  // Slice by Unicode code points so indices match Python backend offsets even after emoji
  const codePoints = Array.from(text);

  const valid = [...spans]
    .filter(
      (s) =>
        Number.isInteger(s.start) &&
        Number.isInteger(s.end) &&
        s.start >= 0 &&
        s.end <= codePoints.length &&
        s.start < s.end &&
        codePoints.slice(s.start, s.end).join("") === s.quote
    )
    .sort((a, b) => a.start - b.start || a.end - b.end);

  // Split overlapping valid spans at all boundaries, preserving every source character.
  const boundaries = [...new Set([0, codePoints.length, ...valid.flatMap(s => [s.start, s.end])])].sort((a, b) => a - b);
  const segments = [];
  for (let i = 1; i < boundaries.length; i++) {
    const start = boundaries[i - 1], end = boundaries[i];
    const claims = valid.filter(s => s.start <= start && s.end >= end);
    const text = codePoints.slice(start, end).join("");
    segments.push(claims.length ? { type: "mark", text, claim: claims[0], claims } : { type: "text", text });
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
  busy,
  beginOperation,
  finishOperation,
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

    const resolutionLine = `Clarification - ${topic}: ${valueText.replace(/[\r\n]+/g, " ")}`;
    const newCombinedText = `${String(sourceText || "")}\n\n${resolutionLine}`;

    if (countCharacters(newCombinedText) > MAX_COMBINED_CHARS) {
      setConflictError("Too long to add. Shorten the entries.");
      return;
    }

    const controller = beginOperation();
    if (!controller) return;
    setResolvingKey(changeKey);
    setConflictError("");
    try {
      const updatedResponse = await analyze(newCombinedText, null, null, controller.signal);
      if (controller.signal.aborted) return;
      const expected = [...(updatedResponse.claims || []), ...(updatedResponse.excluded || [])].some(
        c => c.topic === topic && c.quote === valueText && c.label !== "unclear"
      );
      if (!expected) throw new Error("The chosen value could not be verified. Revise the client request and analyze again.");
      if (typeof onConflictResolved === "function") {
        await onConflictResolved({
          data: updatedResponse,
          sourceText: newCombinedText,
          resolvedChange: visibleChanges.find((ch, idx) => `analysis-${ch.topic}-${idx}` === changeKey),
          resolution: { topic, quote: valueText, choice: choiceLabel },
        });
      }
      setResolutions((prev) => ({
        ...prev,
        [changeKey]: { choice: choiceLabel, value: valueText },
      }));
      setEditingKey(null);
    } catch (err) {
      if (controller.signal.aborted) return;
      setConflictError(err?.message || "Failed to apply resolution.");
    } finally {
      setResolvingKey(null);
      finishOperation(controller);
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
      {/* Static mesh Analysis header card */}
      <div className="mesh-panel relative overflow-hidden rounded-[24px] p-6 text-white shadow-[0_14px_38px_rgba(10,58,82,0.2)] sm:p-7">
        <div className="relative z-10 flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-6 items-center rounded-full border border-white/25 bg-white/15 px-2.5 text-[11px] font-semibold text-white backdrop-blur-xs">
                01 / Evidence Review
              </span>
              <span className="inline-flex h-6 items-center rounded-full border border-white/25 bg-white/15 px-2.5 text-[11px] font-semibold capitalize text-white backdrop-blur-xs">
                Type: {analysis.request_type || "other"}
              </span>
              {analysis.mode === "rules_only" && (
                <span
                  role="status"
                  title={
                    Array.isArray(analysis.warnings) && analysis.warnings.length > 0
                      ? analysis.warnings.join(" ")
                      : "AI analysis unavailable. Showing rule-based fallback results."
                  }
                  className="inline-flex h-6 cursor-help items-center gap-1 rounded-full bg-[var(--cat-unclear)] px-2.5 text-[11px] font-semibold text-[var(--cat-unclear-ink)]"
                >
                  <Info className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Rules mode</span>
                </span>
              )}
              {canEditAnswers && typeof onEditAnswers === "function" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onEditAnswers}
                  className="inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-full bg-white px-2.5 text-[11px] font-semibold text-[#191B23] shadow-sm transition hover:bg-[#EFF6FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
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
              {visibleChanges.some(ch => ch.type === "contradiction") ? "Conflicts found" : "Changes found"}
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
                    disabled={busy || Boolean(resolvingKey)}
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
                  const claim = seg.claims.find(c => c.id === focusedId) || seg.claim;
                  const markClass = MARK_CLASSES[claim.label] || MARK_CLASSES.unclear;
                  const isFocused = seg.claims.some(c => c.id === focusedId);
                  return (
                    <mark
                      key={`mk-${claim.id}-${idx}`}
                      ref={(el) => {
                        for (const c of seg.claims) markRefs.current[c.id] = el;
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
