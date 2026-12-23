import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { User } from "lucide-react";
import { analyze, getExamples } from "./api";
import AutomationStack from "./components/AutomationStack";
import BrandLogo from "./components/BrandLogo";
import BriefEditor from "./components/BriefEditor";
import ClarificationQuestions from "./components/ClarificationQuestions";
import ErrorBanner from "./components/ErrorBanner";
import ExportBar from "./components/ExportBar";
import FeatureBento from "./components/FeatureBento";
import FooterAndFaq from "./components/FooterAndFaq";
import HowItWorks from "./components/HowItWorks";
import InputPanel from "./components/InputPanel";
import PainPoints from "./components/PainPoints";
import PersonaAndComparison from "./components/PersonaAndComparison";
import PipelineShowcase from "./components/PipelineShowcase";
import ReviewPanel from "./components/ReviewPanel";
import ShareView from "./components/ShareView";
import mockData from "./mock/exampleResponse.json";
import {
  buildCombinedText,
  buildOpenTopicQuestions,
  MAX_COMBINED_CHARS,
  MAX_REPLY_CHARS,
} from "./utils/clarifications";
import {
  getScrollBehavior,
  scrollToAndFocusHeading,
  scrollToHeroTop,
  scrollToSectionAndFocus,
  smoothScrollToElement,
} from "./utils/scroll";

function buildEditableBrief(rawBrief) {
  const fields = (rawBrief?.fields || []).map((f) => ({
    ...f,
    originalValue: f.value,
    edited: false,
  }));
  return {
    ...rawBrief,
    fields,
    checklist: (rawBrief?.checklist || []).map((c) => ({ ...c, checked: true })),
  };
}

function mergeManualEdits(nextBrief, prevBrief) {
  if (!nextBrief || !prevBrief) return nextBrief;
  const editedByName = new Map();
  for (const f of prevBrief.fields || []) {
    if (f?.edited) {
      const key = String(f.name || "").trim().toLowerCase();
      if (key) {
        editedByName.set(key, {
          value: f.value,
          originalValue: f.originalValue,
        });
      }
    }
  }
  if (editedByName.size === 0) return nextBrief;

  return {
    ...nextBrief,
    fields: (nextBrief.fields || []).map((nf) => {
      const key = String(nf.name || "").trim().toLowerCase();
      const prevEdit = editedByName.get(key);
      if (!prevEdit) return nf;
      const originalValue = prevEdit.originalValue ?? nf.value;
      return {
        ...nf,
        value: prevEdit.value,
        originalValue,
        edited: prevEdit.value !== originalValue,
      };
    }),
  };
}

export default function App() {
  const [hash, setHash] = useState(() => window.location.hash || "");
  const [requestText, setRequestText] = useState("");
  const [examples, setExamples] = useState(mockData.examples);
  const [loading, setLoading] = useState(false);
  const [updatingAnalysis, setUpdatingAnalysis] = useState(false);
  const [error, setError] = useState("");

  // Step A -> B -> C -> D flow state (in-memory only; never stored in browser storage)
  const [flowStage, setFlowStage] = useState("idle"); // "idle" | "questions" | "analysis"
  const [initialAnalysis, setInitialAnalysis] = useState(null);
  const [initialQuestions, setInitialQuestions] = useState([]);
  const [questionAnswers, setQuestionAnswers] = useState({});
  const [originalTextAtAnalyze, setOriginalTextAtAnalyze] = useState("");
  const [sourceText, setSourceText] = useState("");
  const [stepBError, setStepBError] = useState("");
  const [requestChangedNotice, setRequestChangedNotice] = useState(false);
  const [hasManualEdits, setHasManualEdits] = useState(false);
  const [briefUpdatedNotice, setBriefUpdatedNotice] = useState("");
  const [addToBriefResetKey, setAddToBriefResetKey] = useState(0);
  const [coversAllOpenTopics, setCoversAllOpenTopics] = useState(true);

  const [analysis, setAnalysis] = useState(null);
  const [changes, setChanges] = useState([]);
  const [brief, setBrief] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [approved, setApproved] = useState(false);

  const [activeNav, setActiveNav] = useState("analyze");
  const [signInNoticeOpen, setSignInNoticeOpen] = useState(false);
  const signInContainerRef = useRef(null);
  const analyzeRequestIdRef = useRef(0);
  const analyzeAbortRef = useRef(null);

  useEffect(() => {
    return () => {
      analyzeRequestIdRef.current += 1;
      if (analyzeAbortRef.current) {
        analyzeAbortRef.current.abort();
        analyzeAbortRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const onHashChange = () => setHash(window.location.hash || "");
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    let active = true;
    getExamples().then((list) => {
      if (active && Array.isArray(list) && list.length > 0) {
        setExamples(list);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Scroll spy: highlight menu item matching the section currently in view
  useEffect(() => {
    if (hash.startsWith("#/share/")) return;
    if (typeof IntersectionObserver !== "function") return;

    const sectionIds = ["hero-section", "features", "how-it-works-heading", "teams", "faq"];
    const navKeyFor = (id) => (id === "hero-section" ? "analyze" : id);
    const observedMap = new Map();
    const visibleIds = new Set();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const navId = observedMap.get(entry.target);
          if (!navId) continue;
          if (entry.isIntersecting) {
            visibleIds.add(navId);
          } else {
            visibleIds.delete(navId);
          }
        }

        if (visibleIds.size > 0) {
          const match = sectionIds.find((id) => visibleIds.has(id));
          if (match) setActiveNav(navKeyFor(match));
        } else if (window.scrollY < 200) {
          setActiveNav("analyze");
        }
      },
      { rootMargin: "-40% 0px -55% 0px", threshold: 0 }
    );

    for (const id of sectionIds) {
      const target = document.getElementById(id);
      if (!target) continue;
      const el = id === "how-it-works-heading" ? target.closest("section") || target : target;
      observedMap.set(el, id);
      observer.observe(el);
    }

    const onScrollTop = () => {
      const featuresEl = document.getElementById("features");
      if (featuresEl) {
        const rect = featuresEl.getBoundingClientRect();
        if (rect.top > window.innerHeight * 0.45) {
          setActiveNav("analyze");
        }
      }
    };
    window.addEventListener("scroll", onScrollTop, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScrollTop);
    };
  }, [hash, flowStage]);

  useEffect(() => {
    if (!signInNoticeOpen) return undefined;
    const timer = setTimeout(() => setSignInNoticeOpen(false), 4000);
    const handleOutsideClick = (e) => {
      if (signInContainerRef.current && !signInContainerRef.current.contains(e.target)) {
        setSignInNoticeOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [signInNoticeOpen]);

  if (hash.startsWith("#/share/")) {
    return <ShareView hash={hash} />;
  }

  function cancelInFlightAnalyze() {
    analyzeRequestIdRef.current += 1;
    if (analyzeAbortRef.current) {
      analyzeAbortRef.current.abort();
      analyzeAbortRef.current = null;
    }
  }

  function resetReviewState({ keepRequestText = false, showChangedNotice = false } = {}) {
    cancelInFlightAnalyze();
    setLoading(false);
    setUpdatingAnalysis(false);
    if (!keepRequestText) {
      setRequestText("");
    }
    setFlowStage("idle");
    setInitialAnalysis(null);
    setInitialQuestions([]);
    setQuestionAnswers({});
    setOriginalTextAtAnalyze("");
    setSourceText("");
    setStepBError("");
    setAnalysis(null);
    setChanges([]);
    setBrief(null);
    setQuestions([]);
    setApproved(false);
    setHasManualEdits(false);
    setBriefUpdatedNotice("");
    setAddToBriefResetKey((n) => n + 1);
    setCoversAllOpenTopics(true);
    setError("");
    setRequestChangedNotice(showChangedNotice);
  }

  function handleRequestTextChange(nextText) {
    if (loading || updatingAnalysis || analyzeAbortRef.current) {
      cancelInFlightAnalyze();
      setLoading(false);
      setUpdatingAnalysis(false);
      setError("");
    }
    setRequestText(nextText);
    const hasExistingReview =
      flowStage !== "idle" || Boolean(initialAnalysis) || Boolean(analysis);
    if (hasExistingReview && nextText.trim() !== originalTextAtAnalyze.trim()) {
      resetReviewState({ keepRequestText: true, showChangedNotice: true });
    }
  }

  async function runAnalyzeForText(textToRun) {
    if (!textToRun.trim() || textToRun.length > MAX_COMBINED_CHARS) return;
    cancelInFlightAnalyze();
    const requestId = analyzeRequestIdRef.current;
    const controller = new AbortController();
    analyzeAbortRef.current = controller;

    setLoading(true);
    setUpdatingAnalysis(false);
    setError("");
    setStepBError("");
    setRequestChangedNotice(false);
    try {
      const data = await analyze(textToRun, null, null, controller.signal);
      if (requestId !== analyzeRequestIdRef.current || controller.signal.aborted) {
        return;
      }
      const {
        questions: openQuestions,
        coversAllOpenTopics: allCovered,
      } = buildOpenTopicQuestions(data);

      setInitialAnalysis(data);
      setInitialQuestions(openQuestions);
      setCoversAllOpenTopics(allCovered);
      setChanges(Array.isArray(data.changes) ? data.changes : []);
      setQuestionAnswers({});
      setOriginalTextAtAnalyze(textToRun);
      setApproved(false);
      setHasManualEdits(false);
      setBriefUpdatedNotice("");
      setAddToBriefResetKey((n) => n + 1);

      if (openQuestions.length > 0) {
        setAnalysis(null);
        setBrief(null);
        setQuestions(openQuestions);
        setSourceText(textToRun);
        setFlowStage("questions");
        scrollToSectionAndFocus("clarification-questions-section", "clarification-questions-heading");
      } else {
        const nextBrief = buildEditableBrief(data.brief);
        setAnalysis(data);
        setBrief(nextBrief);
        setQuestions([]);
        setSourceText(textToRun);
        setFlowStage("analysis");
        scrollToSectionAndFocus("analysis-section", "review-heading");
      }
    } catch (err) {
      if (requestId !== analyzeRequestIdRef.current || err?.name === "AbortError") {
        return;
      }
      setError(err?.message || "Failed to analyze request.");
    } finally {
      if (requestId === analyzeRequestIdRef.current) {
        analyzeAbortRef.current = null;
        setLoading(false);
      }
    }
  }

  async function handleAnalyze() {
    await runAnalyzeForText(requestText);
  }

  async function handleQuickTry(sampleText) {
    setRequestText(sampleText);
    window.scrollTo({ top: 0, behavior: getScrollBehavior() });
    await runAnalyzeForText(sampleText);
  }

  function handleChangeAnswer(questionKey, value) {
    if (stepBError) setStepBError("");
    setQuestionAnswers((prev) => ({ ...prev, [questionKey]: value }));
  }

  async function handleUpdateAnalysis() {
    const baseText = originalTextAtAnalyze || requestText;
    for (const [k, v] of Object.entries(questionAnswers || {})) {
      const joined = Array.isArray(v) ? v.join("; ") : String(v || "");
      if (joined.length > MAX_REPLY_CHARS) {
        setStepBError(`Reply for "${k}" is too long. Shorten it to ${MAX_REPLY_CHARS} characters or fewer.`);
        return;
      }
    }
    const combinedText = buildCombinedText(baseText, initialQuestions, questionAnswers);

    if (combinedText.length > MAX_COMBINED_CHARS) {
      setStepBError("Too long to analyse. Shorten the answers or the original text.");
      return;
    }

    cancelInFlightAnalyze();
    const requestId = analyzeRequestIdRef.current;
    const controller = new AbortController();
    analyzeAbortRef.current = controller;

    setUpdatingAnalysis(true);
    setStepBError("");
    setError("");
    try {
      const data = await analyze(combinedText, null, null, controller.signal);
      if (requestId !== analyzeRequestIdRef.current || controller.signal.aborted) {
        return;
      }
      const nextBrief = mergeManualEdits(buildEditableBrief(data.brief), brief);
      const keptEdits = (nextBrief?.fields || []).some((f) => f.edited);

      setAnalysis(data);
      setChanges(Array.isArray(data.changes) ? data.changes : []);
      setBrief(nextBrief);
      setQuestions(data.questions || []);
      setSourceText(combinedText);
      setApproved(false);
      setHasManualEdits(keptEdits);
      setBriefUpdatedNotice("");
      setAddToBriefResetKey((n) => n + 1);
      setFlowStage("analysis");
      scrollToSectionAndFocus("analysis-section", "review-heading");
    } catch (err) {
      if (requestId !== analyzeRequestIdRef.current || err?.name === "AbortError") {
        return;
      }
      setError(err?.message || "Failed to update analysis.");
    } finally {
      if (requestId === analyzeRequestIdRef.current) {
        analyzeAbortRef.current = null;
        setUpdatingAnalysis(false);
      }
    }
  }

  function handleSkipQuestions() {
    if (!initialAnalysis) return;
    setStepBError("");
    const nextBrief = buildEditableBrief(initialAnalysis.brief);
    const textUsed = originalTextAtAnalyze || requestText;

    setAnalysis(initialAnalysis);
    setChanges(Array.isArray(initialAnalysis.changes) ? initialAnalysis.changes : []);
    setBrief(nextBrief);
    setQuestions(initialAnalysis.questions || []);
    setSourceText(textUsed);
    setApproved(false);
    setHasManualEdits(false);
    setBriefUpdatedNotice("");
    setAddToBriefResetKey((n) => n + 1);
    setFlowStage("analysis");
    scrollToSectionAndFocus("analysis-section", "review-heading");
  }

  function handleEditAnswers() {
    setStepBError("");
    setFlowStage("questions");
    scrollToSectionAndFocus("clarification-questions-section", "clarification-questions-heading");
  }

  function handleApplyAddition({ data, sourceText: nextSourceText, wasApproved }) {
    const nextBrief = mergeManualEdits(buildEditableBrief(data.brief), brief);
    const keptEdits = (nextBrief?.fields || []).some((f) => f.edited);
    setAnalysis(data);
    setBrief(nextBrief);
    setQuestions(data.questions || []);
    setSourceText(nextSourceText);
    setHasManualEdits(keptEdits);
    setApproved(false);
    setBriefUpdatedNotice(wasApproved ? "Brief updated. Review and approve again." : "");
  }

  function handleConflictResolved({ data, sourceText: nextSourceText }) {
    const nextBrief = mergeManualEdits(buildEditableBrief(data.brief), brief);
    const keptEdits = (nextBrief?.fields || []).some((f) => f.edited);
    const wasApproved = approved;
    setAnalysis(data);
    setBrief(nextBrief);
    setQuestions(data.questions || []);
    setSourceText(nextSourceText);
    setHasManualEdits(keptEdits);
    setApproved(false);
    setBriefUpdatedNotice(wasApproved ? "Brief updated. Review and approve again." : "");
  }

  function handleUpdateField(index, newValue) {
    setApproved(false);
    setBriefUpdatedNotice("");
    const fallbackOriginal = analysis?.brief?.fields?.[index]?.value;
    setBrief((prev) => {
      if (!prev) return prev;
      const updatedFields = prev.fields.map((f, idx) => {
        if (idx !== index) return f;
        const originalValue = f.originalValue ?? fallbackOriginal;
        return {
          ...f,
          value: newValue,
          originalValue,
          edited: newValue !== originalValue,
        };
      });
      setHasManualEdits(updatedFields.some((f) => f.edited));
      return { ...prev, fields: updatedFields };
    });
  }

  function handleToggleApprove() {
    const next = !approved;
    setApproved(next);
    if (next) {
      setBriefUpdatedNotice("");
    }
  }

  function formatBriefText() {
    if (!brief) return "";
    const lines = [brief.title || "Project brief", ""];
    for (const f of brief.fields || []) {
      lines.push(`${f.name}: ${f.value}`);
    }
    if ((brief.exclusions || []).length > 0) {
      lines.push("", "Exclusions:");
      for (const e of brief.exclusions) {
        lines.push(`- ${e.text}`);
      }
    }
    return lines.join("\n");
  }

  const showWorkspace = flowStage === "analysis" && Boolean(analysis && brief);

  return (
    <div className="min-h-screen bg-[#fbfbfc] text-[#0a0a0a]">
      {/* Sticky header: left logo, centred menu pill, right Sign in */}
      <header className="no-print sticky top-0 z-30 border-b border-[#0f0f0f]/8 bg-[#fbfbfc]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 sm:px-6 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-4">
          <a href="#top" className="order-1 flex shrink-0 items-center lg:justify-self-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed] rounded-lg">
            <BrandLogo size="md" />
          </a>

          <div ref={signInContainerRef} className="relative order-2 flex shrink-0 items-center gap-2 lg:order-3 lg:justify-self-end">
            <button
              type="button"
              onClick={() => setSignInNoticeOpen((open) => !open)}
              aria-expanded={signInNoticeOpen}
              className="relative flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#0f0f0f]/12 bg-white px-3.5 py-1.5 text-xs font-bold text-[#0a0a0a] shadow-2xs transition hover:border-[#4580f7]/45 hover:bg-[#4580f7]/5 focus-visible:outline-2 focus-visible:outline-[#0876ed] lg:min-h-0"
            >
              <User className="h-4 w-4 text-[#0a0a0a]" aria-hidden="true" />
              <span>Sign in</span>
            </button>

            {signInNoticeOpen && (
              <div
                role="status"
                className="absolute right-0 top-full z-40 mt-2 w-56 rounded-xl border border-[#0f0f0f]/10 bg-white px-3 py-2 text-xs font-semibold text-[#0a0a0a] shadow-lg"
              >
                Sign-in is not part of this demo yet.
              </div>
            )}
          </div>

          <div className="order-3 w-full max-w-full overflow-x-auto lg:order-2 lg:w-auto lg:justify-self-center">
            <nav
              aria-label="Primary navigation"
              className="inline-flex min-w-full items-center gap-1 rounded-full border border-[#0f0f0f]/10 bg-white/90 p-1 shadow-[0_4px_16px_rgba(10,10,10,0.03)] lg:min-w-0"
            >
              {(() => {
                const isAnalyzeSelected = activeNav === "analyze";
                return (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNav("analyze");
                      scrollToHeroTop();
                    }}
                    className={`relative inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed] ${
                      isAnalyzeSelected
                        ? "text-white"
                        : "text-[#6d727e] hover:bg-slate-200/70 hover:text-[#0a0a0a]"
                    }`}
                  >
                    {isAnalyzeSelected && (
                      <motion.span
                        layoutId="nav-pill"
                        transition={{ type: "spring", stiffness: 360, damping: 28 }}
                        className="absolute inset-0 rounded-full bg-[#0a0a0a] shadow-xs"
                      />
                    )}
                    <span className="relative z-10">Analyze</span>
                  </button>
                );
              })()}

              {[
                { id: "features", label: "Features" },
                { id: "how-it-works-heading", label: "How it works" },
                { id: "teams", label: "Teams" },
                { id: "faq", label: "FAQ" },
              ].map((navItem) => {
                const isSelected = activeNav === navItem.id;
                return (
                  <a
                    key={navItem.id}
                    href={`#${navItem.id}`}
                    onClick={(e) => {
                      const target = document.getElementById(navItem.id);
                      if (!target) return;
                      e.preventDefault();
                      setActiveNav(navItem.id);
                      window.history.replaceState(null, "", `#${navItem.id}`);
                      const scrollTarget =
                        navItem.id === "how-it-works-heading"
                          ? target.closest("section") || target
                          : target;
                      smoothScrollToElement(scrollTarget);
                    }}
                    className={`relative inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed] ${
                      isSelected
                        ? "text-white"
                        : "text-[#6d727e] hover:bg-slate-200/70 hover:text-[#0a0a0a]"
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="nav-pill"
                        transition={{ type: "spring", stiffness: 360, damping: 28 }}
                        className="absolute inset-0 rounded-full bg-[#0a0a0a] shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{navItem.label}</span>
                  </a>
                );
              })}
            </nav>
          </div>
        </div>
      </header>

      <main id="top" className="pb-6">
        <div className="mx-auto max-w-4xl px-4 pt-4 sm:px-6">
          <ErrorBanner
            message={error}
            onRetry={
              flowStage === "questions"
                ? handleUpdateAnalysis
                : requestText.trim()
                  ? handleAnalyze
                  : undefined
            }
            onDismiss={() => setError("")}
          />
        </div>

        {/* Step A — Analyze */}
        <InputPanel
          requestText={requestText}
          onChangeText={handleRequestTextChange}
          examples={examples}
          loading={loading}
          onAnalyze={handleAnalyze}
          hasResult={flowStage !== "idle"}
          noticeMessage={
            requestChangedNotice
              ? "Request changed. Analyse again to update the review."
              : ""
          }
        />

        {/* Step B — Clarification questions */}
        {flowStage === "questions" && initialQuestions.length > 0 && (
          <ClarificationQuestions
            originalText={originalTextAtAnalyze || requestText}
            questions={initialQuestions}
            answers={questionAnswers}
            loading={updatingAnalysis}
            error={stepBError}
            onChangeAnswer={handleChangeAnswer}
            onUpdateAnalysis={handleUpdateAnalysis}
            onSkip={handleSkipQuestions}
          />
        )}

        {/* Steps C & D — Analysis tabs + Conflicts -> Project brief + Add more -> Export */}
        {showWorkspace && (
          <div className="space-y-6 pb-10">
            <ReviewPanel
              sourceText={sourceText || originalTextAtAnalyze || requestText}
              analysis={analysis}
              changes={changes}
              onConflictResolved={handleConflictResolved}
              canEditAnswers={initialQuestions.length > 0}
              onEditAnswers={handleEditAnswers}
              showTopicsCovered={coversAllOpenTopics}
            />

            <div className="mx-auto max-w-6xl space-y-6 px-4 sm:px-6">
              <BriefEditor
                brief={brief}
                approved={approved}
                onToggleApprove={handleToggleApprove}
                onUpdateField={handleUpdateField}
                onExport={() => scrollToAndFocusHeading("export-heading")}
                formatBriefText={formatBriefText}
                addToBriefProps={{
                  baseText: sourceText || originalTextAtAnalyze || requestText,
                  currentRaw: analysis,
                  approved,
                  hasManualEdits,
                  resetKey: addToBriefResetKey,
                  onApplied: handleApplyAddition,
                  externalNotice: briefUpdatedNotice,
                }}
              />

              <ExportBar brief={brief} questions={questions} approved={approved} />
            </div>
          </div>
        )}

        {/* Showcase & marketing sections (order matches menu: Features, How it works, Teams, FAQ) */}
        {flowStage === "idle" && <PipelineShowcase onQuickTry={handleQuickTry} />}
        <PainPoints />
        <FeatureBento />
        <HowItWorks />
        <AutomationStack />
        <PersonaAndComparison />
        <FooterAndFaq />
      </main>
    </div>
  );
}
