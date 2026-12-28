import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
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
import ClientShareView from "./components/ClientShareView";
import { buildEditableBrief, withFieldEdit, outputSnapshot, buildMarkdown } from "./utils/briefOutput.js";
import BriefOutput from "./components/BriefOutput";
import VersionTimeline from "./components/VersionTimeline";
import DependencySection from "./components/DependencySection";
import ProjectSidebar from "./components/ProjectSidebar";
import { buildSnapshot } from "./history/buildSnapshot.js";
import { resolveBrief } from "./history/diff.js";
import {
  clearSnapshots,
  createProject,
  deleteProject,
  getActiveProjectId,
  getSidebarOpen,
  listProjects,
  listSnapshots,
  renameProject,
  setActiveProjectId,
  setSidebarOpen,
} from "./history/store.js";
import { deleteSharesForProject } from "./shares/store.js";
import mockData from "./mock/exampleResponse.json";
import {
  buildCombinedText,
  buildOpenTopicQuestions,
  countCharacters,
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
  const [briefUpdatedNotice, setBriefUpdatedNotice] = useState("");
  const [addToBriefResetKey, setAddToBriefResetKey] = useState(0);
  const [coversAllOpenTopics, setCoversAllOpenTopics] = useState(true);
  const [showAboutSections, setShowAboutSections] = useState(false);

  const [analysis, setAnalysis] = useState(null);
  const [changes, setChanges] = useState([]);
  const [acceptedResolutions, setAcceptedResolutions] = useState([]);
  const [brief, setBrief] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [approved, setApproved] = useState(false);

  const [activeNav, setActiveNav] = useState("analyze");
  const [reviewBusy, setReviewBusy] = useState(false);
  const reviewOperationRef = useRef(null);
  const analyzeRequestIdRef = useRef(0);
  const analyzeAbortRef = useRef(null);

  useEffect(() => {
    return () => {
      reviewOperationRef.current?.abort();
      reviewOperationRef.current = null;
      analyzeRequestIdRef.current += 1;
      if (analyzeAbortRef.current) {
        analyzeAbortRef.current.abort();
        analyzeAbortRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const next = window.location.hash || "";
      if (next.startsWith("#/share/") || next.startsWith("#/s/")) {
        cancelInFlightAnalyze();
        cancelReviewOperation();
        setLoading(false);
        setUpdatingAnalysis(false);
      }
      setHash(next);
    };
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

  const [projects, setProjects] = useState(listProjects);
  const [activeProjectId, setActiveProjectIdState] = useState(getActiveProjectId);
  const [sidebarOpen, setSidebarOpenState] = useState(getSidebarOpen);
  const [versions, setVersions] = useState(() => listSnapshots(getActiveProjectId()));
  const [historyError, setHistoryError] = useState("");
  const versionRef = useRef(null);

  useEffect(() => {
    if (!brief || !analysis) {
      versionRef.current = null;
      return;
    }
    if (reviewBusy) return;
    const conflicts = changes.some((ch) => ch.type === "contradiction" && !ch.resolution);
    const result = buildSnapshot(
      versionRef.current,
      { sourceText, analysis, brief, approved: approved && !conflicts },
      activeProjectId
    );
    if (!result) return;
    setHistoryError(result.ok ? "" : result.error);
    if (result.ok) {
      versionRef.current = result.snapshot;
      setVersions(listSnapshots(activeProjectId));
      setProjects(listProjects());
    }
  }, [sourceText, analysis, brief, approved, changes, reviewBusy, activeProjectId]);

  function loadProjectIntoWorkspace(projectId) {
    cancelInFlightAnalyze();
    cancelReviewOperation();
    setLoading(false);
    setUpdatingAnalysis(false);
    setActiveProjectId(projectId);
    setActiveProjectIdState(projectId);
    const projectVersions = listSnapshots(projectId);
    setVersions(projectVersions);
    setHistoryError("");
    setStepBError("");
    setError("");
    setRequestChangedNotice(false);
    setBriefUpdatedNotice("");
    setAddToBriefResetKey((n) => n + 1);
    setChanges([]);
    setAcceptedResolutions([]);
    setQuestions([]);
    setInitialQuestions([]);
    setQuestionAnswers({});

    const latest = projectVersions.at(-1);
    if (latest && latest.brief) {
      versionRef.current = latest;
      setRequestText(latest.sourceText || "");
      setOriginalTextAtAnalyze(latest.sourceText || "");
      setSourceText(latest.sourceText || "");
      const syntheticAnalysis = {
        claims: latest.requirements ?? [],
        excluded: [],
        changes: [],
        warnings: [],
        vague_terms: [],
        questions: latest.questions ?? [],
        brief: latest.brief,
        dependency_graph: latest.dependency_graph ?? null,
        critical_path: latest.critical_path ?? [],
        risks: latest.risks ?? [],
        restored: true,
      };
      setInitialAnalysis(syntheticAnalysis);
      setAnalysis(syntheticAnalysis);
      setBrief(latest.brief);
      setQuestions(latest.questions ?? []);
      setApproved(latest.status === "approved");
      setFlowStage("analysis");
    } else {
      versionRef.current = null;
      setRequestText("");
      setOriginalTextAtAnalyze("");
      setSourceText("");
      setInitialAnalysis(null);
      setAnalysis(null);
      setBrief(null);
      setApproved(false);
      setFlowStage("idle");
    }
  }

  // Auto-resume the active saved project on page reload (skip on share routes).
  const resumedRef = useRef(false);
  useEffect(() => {
    if (resumedRef.current) return;
    resumedRef.current = true;
    const h = window.location.hash || "";
    if (h.startsWith("#/s/") || h.startsWith("#/share/")) return;
    if (listSnapshots(activeProjectId).length > 0) {
      loadProjectIntoWorkspace(activeProjectId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleToggleSidebar() {
    setSidebarOpenState((prev) => {
      const next = !prev;
      setSidebarOpen(next);
      return next;
    });
  }

  function handleCreateProject(name) {
    const project = createProject(name);
    setProjects(listProjects());
    loadProjectIntoWorkspace(project.project_id);
  }

  function handleRenameProject(projectId, name) {
    renameProject(projectId, name);
    setProjects(listProjects());
  }

  function handleDeleteProject(projectId) {
    deleteSharesForProject(projectId);
    const nextActiveId = deleteProject(projectId);
    setProjects(listProjects());
    loadProjectIntoWorkspace(nextActiveId);
  }

  function handleSelectProject(projectId) {
    if (projectId === activeProjectId) return;
    loadProjectIntoWorkspace(projectId);
  }

  function handleApplyVersionChoices(earlier, later, picks) {
    if (reviewBusy) return "Wait for the current update to finish.";
    if (versionRef.current?.version_id !== later.version_id) {
      return "Only choices for the newest version on screen can be applied.";
    }
    setBrief(resolveBrief(earlier, later, picks));
    setApproved(false);
    setBriefUpdatedNotice("Conflict choices applied to the brief as a draft. Review and approve when ready.");
    return "Choices applied to the brief.";
  }

  function handleApproveVersion(earlier, later, picks) {
    if (reviewBusy || versionRef.current?.version_id !== later.version_id) {
      return "Only the newest version of the brief on screen can be approved.";
    }
    if (changes.some((ch) => ch.type === "contradiction" && !ch.resolution)) {
      return "Resolve the conflict cards in the results first.";
    }
    setBrief(resolveBrief(earlier, later, picks));
    setApproved(true);
    return "Approved. Your choices are now in the brief.";
  }

  function handleClearHistory() {
    if (!clearSnapshots(activeProjectId)) return setHistoryError("Could not clear history.");
    versionRef.current = null;
    setVersions([]);
    setHistoryError("");
  }

  // Scroll spy: highlight menu item matching the section currently in view
  useEffect(() => {
    if (hash.startsWith("#/share/") || hash.startsWith("#/s/")) return;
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

  if (hash.startsWith("#/s/")) {
    return <ClientShareView hash={hash} />;
  }
  if (hash.startsWith("#/share/")) {
    return <ShareView hash={hash} />;
  }

  function cancelReviewOperation() {
    reviewOperationRef.current?.abort();
    reviewOperationRef.current = null;
    setReviewBusy(false);
  }

  function beginReviewOperation() {
    if (reviewOperationRef.current || analyzeAbortRef.current) return null;
    const controller = new AbortController();
    reviewOperationRef.current = controller;
    setReviewBusy(true);
    setApproved(false);
    return controller;
  }

  function finishReviewOperation(controller) {
    if (reviewOperationRef.current === controller) {
      reviewOperationRef.current = null;
      setReviewBusy(false);
    }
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
    cancelReviewOperation();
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
    setAcceptedResolutions([]);
    setBrief(null);
    setQuestions([]);
    setApproved(false);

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
    if (hasExistingReview && nextText !== originalTextAtAnalyze) {
      resetReviewState({ keepRequestText: true, showChangedNotice: true });
    }
  }

  async function runAnalyzeForText(textToRun) {
    if (analyzeAbortRef.current || reviewOperationRef.current) return;
    if (!textToRun.trim() || countCharacters(textToRun) > MAX_COMBINED_CHARS) return;
    resetReviewState({ keepRequestText: true });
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
      setAcceptedResolutions([]);
      setQuestionAnswers({});
      setOriginalTextAtAnalyze(textToRun);
      setApproved(false);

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
        const nextBrief = buildEditableBrief(data.brief, data);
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
    if (analyzeAbortRef.current || reviewOperationRef.current) return;
    handleRequestTextChange(sampleText);
    window.scrollTo({ top: 0, behavior: getScrollBehavior() });
    await runAnalyzeForText(sampleText);
  }

  function handleChangeAnswer(questionKey, value) {
    if (analyzeAbortRef.current) return;
    if (stepBError) setStepBError("");
    setQuestionAnswers((prev) => ({ ...prev, [questionKey]: value }));
  }

  async function handleUpdateAnalysis() {
    if (analyzeAbortRef.current || reviewOperationRef.current) return;
    const baseText = originalTextAtAnalyze || requestText;
    for (const [k, v] of Object.entries(questionAnswers || {})) {
      const joined = Array.isArray(v) ? v.join("; ") : String(v || "");
      if (countCharacters(joined) > MAX_REPLY_CHARS) {
        setStepBError(`Reply for "${k}" is too long. Shorten it to ${MAX_REPLY_CHARS} characters or fewer.`);
        return;
      }
    }
    const combinedText = buildCombinedText(baseText, initialQuestions, questionAnswers);

    if (countCharacters(combinedText) > MAX_COMBINED_CHARS) {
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
      const nextBrief = buildEditableBrief(data.brief, data);


      setAnalysis(data);
      setChanges(Array.isArray(data.changes) ? data.changes : []);
      setAcceptedResolutions([]);
      setBrief(nextBrief);
      setQuestions(buildOpenTopicQuestions(data).questions);
      setSourceText(combinedText);
      setApproved(false);

      setBriefUpdatedNotice("");
      setAddToBriefResetKey((n) => n + 1);
      setFlowStage("analysis");
      scrollToSectionAndFocus("analysis-section", "review-heading");
    } catch (err) {
      if (requestId !== analyzeRequestIdRef.current || err?.name === "AbortError") {
        return;
      }
      setStepBError(err?.message || "Failed to update analysis.");
    } finally {
      if (requestId === analyzeRequestIdRef.current) {
        analyzeAbortRef.current = null;
        setUpdatingAnalysis(false);
      }
    }
  }

  function handleSkipQuestions() {
    if (!initialAnalysis || analyzeAbortRef.current) return;
    setStepBError("");
    const nextBrief = buildEditableBrief(initialAnalysis.brief, initialAnalysis);
    const textUsed = originalTextAtAnalyze || requestText;

    setAnalysis(initialAnalysis);
    setChanges(Array.isArray(initialAnalysis.changes) ? initialAnalysis.changes : []);
    setAcceptedResolutions([]);
    setBrief(nextBrief);
    setQuestions(initialQuestions);
    setSourceText(textUsed);
    setApproved(false);

    setBriefUpdatedNotice("");
    setAddToBriefResetKey((n) => n + 1);
    setFlowStage("analysis");
    scrollToSectionAndFocus("analysis-section", "review-heading");
  }

  function handleEditAnswers() {
    if (reviewOperationRef.current) return;
    if (sourceText !== originalTextAtAnalyze || brief?.fields.some(f => f.edited)) {
      if (!window.confirm("Returning to earlier answers will replace the current additions and manual edits. Continue?")) return;
    }
    setApproved(false);
    setStepBError("");
    setFlowStage("questions");
    scrollToSectionAndFocus("clarification-questions-section", "clarification-questions-heading");
  }

  function handleApplyAddition({ data, changes: additionChanges, sourceText: nextSourceText, wasApproved }) {
    const nextBrief = buildEditableBrief(data.brief, data);

    setAnalysis(data);
    setChanges(additionChanges || []);
    setAcceptedResolutions([]);
    setBrief(nextBrief);
    setQuestions(buildOpenTopicQuestions(data).questions);
    setSourceText(nextSourceText);

    setApproved(false);
    setBriefUpdatedNotice(wasApproved ? "Brief updated. Review and approve again." : "");
  }

  function handleConflictResolved({ data, sourceText: nextSourceText, resolvedChange, resolution }) {
    // A newer scalar/multi-item clarification must not silently undo an earlier choice.
    const nextResolutions = [...acceptedResolutions, resolution];
    if (!nextResolutions.every(r => [...data.claims, ...data.excluded].some(c => c.topic === r.topic && c.quote === r.quote && c.label !== "unclear"))) {
      throw new Error("This choice would undo an earlier resolution. Revise the original request and analyze again.");
    }
    setAcceptedResolutions(nextResolutions);
    setChanges(prev => prev.filter(ch => ch !== resolvedChange));
    const nextBrief = buildEditableBrief(data.brief, data);

    const wasApproved = approved;
    setAnalysis(data);
    setBrief(nextBrief);
    setQuestions(buildOpenTopicQuestions(data).questions);
    setSourceText(nextSourceText);

    setApproved(false);
    setBriefUpdatedNotice(wasApproved ? "Brief updated. Review and approve again." : "");
  }

  function handleUpdateField(index, newValue) {
    if (reviewOperationRef.current) return;
    setApproved(false);
    setBriefUpdatedNotice("");
    setBrief((prev) => prev ? {
      ...prev,
      fields: prev.fields.map((f, idx) => idx === index ? withFieldEdit(f, newValue) : f),
    } : prev);
  }

  function handleToggleApprove() {
    if (reviewOperationRef.current || unresolvedConflicts) return;
    const next = !approved;
    setApproved(next);
    if (next) {
      setBriefUpdatedNotice("");
    }
  }

  const snapshot = brief ? outputSnapshot(brief, questions) : null;
  const currentVersionNumber = versionRef.current?.number ?? versions.at(-1)?.number ?? 1;
  const unresolvedConflicts = changes.some(ch => ch.type === "contradiction" && !ch.resolution);
  const effectiveApproved = approved && !reviewBusy && !unresolvedConflicts;
  const edited = Boolean(brief?.fields.some((f) => f.edited));
  function formatBriefText() {
    return snapshot ? buildMarkdown(snapshot) : "";
  }

  const showWorkspace = flowStage === "analysis" && Boolean(analysis && brief);
  const showMarketing = flowStage === "idle" || showAboutSections;

  return (
    <div className="flex min-h-screen min-w-0 bg-[#fbfbfc] text-[#0a0a0a]">
      <ProjectSidebar
        projects={projects}
        activeProjectId={activeProjectId}
        open={sidebarOpen}
        onToggleOpen={handleToggleSidebar}
        onSelectProject={handleSelectProject}
        onCreateProject={handleCreateProject}
        onRenameProject={handleRenameProject}
        onDeleteProject={handleDeleteProject}
        showAboutToggle={flowStage !== "idle"}
        showAboutSections={showAboutSections}
        onToggleAbout={() => {
          setShowAboutSections((prev) => {
            const next = !prev;
            if (next) {
              requestAnimationFrame(() => {
                const target = document.getElementById("features");
                if (target) smoothScrollToElement(target);
              });
            }
            return next;
          });
        }}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky page header: centered nav links only, disappears once workflow starts */}
        {flowStage === "idle" && (
          <header className="no-print sticky top-0 z-30 border-b border-[#0f0f0f]/8 bg-[#fbfbfc]/90 backdrop-blur-md">
            <div className="flex w-full justify-center px-4 py-2 sm:px-6">
              <div className="max-w-full overflow-x-auto">
                <nav
                  aria-label="Primary navigation"
                  className="inline-flex items-center gap-1 rounded-full border border-[#0f0f0f]/10 bg-white/90 p-1 shadow-[0_4px_16px_rgba(10,10,10,0.03)]"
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

                  {showMarketing && [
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
        )}

        <main id="top" className="min-w-0 flex-1 pb-6">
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
          loading={loading || updatingAnalysis || reviewBusy}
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
            requestType={initialAnalysis?.request_type}
            fallback={initialAnalysis?.mode === "rules_only"}
            questions={initialQuestions}
            answers={questionAnswers}
            loading={updatingAnalysis}
            error={stepBError}
            onChangeAnswer={handleChangeAnswer}
            onUpdateAnalysis={handleUpdateAnalysis}
            onSkip={handleSkipQuestions}
          />
        )}

        {flowStage !== "idle" && initialAnalysis && (
          <DependencySection analysis={flowStage === "analysis" ? analysis : initialAnalysis} />
        )}

        <VersionTimeline
          versions={versions}
          error={historyError}
          onClear={handleClearHistory}
          onApprove={handleApproveVersion}
          onApplyChoices={handleApplyVersionChoices}
        />

        {/* Steps C & D — Analysis tabs + Conflicts -> Project brief + Add more -> Export */}
        {showWorkspace && (
          <div className="space-y-6 pb-10">
            <ReviewPanel
              sourceText={sourceText || originalTextAtAnalyze || requestText}
              analysis={analysis}
              changes={changes}
              onConflictResolved={handleConflictResolved}
              busy={reviewBusy}
              beginOperation={beginReviewOperation}
              finishOperation={finishReviewOperation}
              canEditAnswers={initialQuestions.length > 0}
              onEditAnswers={handleEditAnswers}
              showTopicsCovered={coversAllOpenTopics}
            />

            <div className="mx-auto max-w-6xl space-y-6 px-4 sm:px-6">
              <BriefEditor
                brief={brief}
                approved={effectiveApproved}
                versionNumber={currentVersionNumber}
                busy={reviewBusy}
                approvalBlocked={unresolvedConflicts}
                snapshot={snapshot}
                onToggleApprove={handleToggleApprove}
                onUpdateField={handleUpdateField}
                onExport={() => scrollToAndFocusHeading("export-heading")}
                formatBriefText={formatBriefText}
                addToBriefProps={{
                  baseText: sourceText || originalTextAtAnalyze || requestText,
                  currentRaw: analysis,
                  approved,
                  hasManualEdits: edited,
                  busy: reviewBusy || unresolvedConflicts,
                  beginOperation: beginReviewOperation,
                  finishOperation: finishReviewOperation,
                  resetKey: addToBriefResetKey,
                  onApplied: handleApplyAddition,
                  externalNotice: briefUpdatedNotice,
                }}
              />

              <ExportBar
                projectId={activeProjectId}
                snapshot={snapshot}
                approved={effectiveApproved}
                versionNumber={currentVersionNumber}
                versions={versions}
                originalText={sourceText || originalTextAtAnalyze || requestText}
              />
              <div className="print-output print-only-container relative">
                {!effectiveApproved && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none select-none fixed left-1/2 top-1/2 z-0 -translate-x-1/2 -translate-y-1/2 -rotate-30 text-8xl font-black tracking-widest text-amber-700/10"
                  >
                    DRAFT
                  </div>
                )}
                <div className="relative z-10 mb-3 border-b border-slate-200 pb-2 text-xs font-bold text-slate-700">
                  BriefReady · v{currentVersionNumber} · {effectiveApproved ? "Approved" : "DRAFT — Not yet approved"}
                </div>
                <BriefOutput snapshot={snapshot} includeFields />
              </div>
            </div>
          </div>
        )}

        {/* Showcase & marketing sections (order matches menu: Features, How it works, Teams, FAQ) */}
        {flowStage === "idle" && <PipelineShowcase onQuickTry={handleQuickTry} />}
        {showMarketing && (
          <>
            <PainPoints />
            <FeatureBento />
            <HowItWorks />
            <AutomationStack />
            <PersonaAndComparison />
            <FooterAndFaq />
          </>
        )}
      </main>
      </div>
    </div>
  );
}
