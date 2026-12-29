import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { analyze, getExamples, validateInputIntent } from "./api";
import { isRejectedIntentResponse } from "./utils/inputIntent.js";
import { approvalReason, hasOpposingEvidence, restoreAnalysis } from "./utils/workspaceSafety.js";
import WorkspaceOverview from "./components/WorkspaceOverview";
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
import ReadinessPanel from "./components/ReadinessPanel";
import DecisionReceiptPanel from "./components/DecisionReceiptPanel";
import DecisionLedgerPanel from "./components/DecisionLedgerPanel";
import ResponsibilitiesPanel from "./components/ResponsibilitiesPanel";
import TraceabilityMatrixPanel from "./components/TraceabilityMatrixPanel";
import {
  clearLedgerEvents,
  deleteLedgerForProject,
  listLedgerEvents,
  recordLedgerEvent,
} from "./history/ledger.js";
import {
  addResponsibility,
  deleteResponsibilitiesForProject,
  deleteResponsibility,
  listResponsibilities,
  updateResponsibilityStatus,
} from "./history/responsibilities.js";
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
import { deleteShareMetaForProject } from "./api";
import { deleteProposalsForProject } from "./history/proposals.js";
import mockData from "./mock/exampleResponse.json";
import {
  buildCombinedText,
  buildOpenTopicQuestions,
  countCharacters,
  MAX_COMBINED_CHARS,
  MAX_REPLY_CHARS,
  shouldApplyAnswersOnSkip,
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

  // Step A -> B -> C -> D flow state (active UI state in memory; saved projects/version history persist in localStorage)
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
  const [intentFeedback, setIntentFeedback] = useState(null);
  const [exportVisibility, setExportVisibility] = useState("client_ready");
  const [exportIncludeResp, setExportIncludeResp] = useState(true);
  const [readinessOverrideConfirmed, setReadinessOverrideConfirmed] = useState(false);
  const [readinessKey, setReadinessKey] = useState(null);
  const isRestoringRef = useRef(false);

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
  const [ledgerEvents, setLedgerEvents] = useState(() => listLedgerEvents(getActiveProjectId()));
  const [responsibilities, setResponsibilities] = useState(() => listResponsibilities(getActiveProjectId()));
  const [readinessState, setReadinessState] = useState(null);
  const [historyError, setHistoryError] = useState("");
  const versionRef = useRef(null);

  useEffect(() => {
    if (!brief || !analysis) {
      versionRef.current = null;
      return;
    }
    if (reviewBusy) return;
    // Q11: Read-only restore/reload must never trigger a new snapshot save.
    if (isRestoringRef.current) {
      isRestoringRef.current = false;
      return;
    }
    const unresolved = changes.filter((ch) => ch.type === "contradiction" && !ch.resolution);
    const result = buildSnapshot(
      versionRef.current,
      {
        sourceText,
        analysis,
        brief,
        approved: approved && unresolved.length === 0,
        changes,
        resolutions: acceptedResolutions,
        unresolvedConflicts: unresolved,
      },
      activeProjectId
    );
    if (!result) return;
    setHistoryError(result.ok ? "" : result.error);
    if (result.ok) {
      versionRef.current = result.snapshot;
      setVersions(listSnapshots(activeProjectId));
      setProjects(listProjects());
    }
  }, [sourceText, analysis, brief, approved, changes, acceptedResolutions, reviewBusy, activeProjectId]);

  function loadProjectIntoWorkspace(projectId) {
    cancelInFlightAnalyze();
    cancelReviewOperation();
    setLoading(false);
    setUpdatingAnalysis(false);
    setActiveProjectId(projectId);
    setActiveProjectIdState(projectId);
    const projectVersions = listSnapshots(projectId);
    setVersions(projectVersions);
    setLedgerEvents(listLedgerEvents(projectId));
    setResponsibilities(listResponsibilities(projectId));
    setReadinessState(null);
    setHistoryError("");
    setStepBError("");
    setError("");
    setRequestChangedNotice(false);
    setBriefUpdatedNotice("");
    setAddToBriefResetKey((n) => n + 1);
    setIntentFeedback(null);
    setReadinessOverrideConfirmed(false);
    const latest = projectVersions.at(-1);
    if (latest && latest.brief) {
      isRestoringRef.current = true;
      versionRef.current = latest;
      setRequestText(latest.sourceText || "");
      setOriginalTextAtAnalyze(latest.sourceText || "");
      setSourceText(latest.sourceText || "");
      // Q01: Restore unresolved conflicts & choices across reload.
      setChanges(Array.isArray(latest.changes) ? latest.changes : Array.isArray(latest.unresolved_conflicts) ? latest.unresolved_conflicts : []);
      setAcceptedResolutions(Array.isArray(latest.resolutions) ? latest.resolutions : []);
      // Q08 + Harsh restoreAnalysis: preserve full analysisState + ceeced1 fields across reload.
      const baseRestored = restoreAnalysis(latest);
      const syntheticAnalysis = {
        ...baseRestored,
        claims: baseRestored.claims ?? latest.requirements ?? [],
        excluded: baseRestored.excluded?.length ? baseRestored.excluded : (latest.excluded ?? []),
        missing: baseRestored.missing?.length ? baseRestored.missing : (latest.missing ?? []),
        requirement_coverage: baseRestored.requirement_coverage ?? latest.requirement_coverage ?? [],
        request_type: baseRestored.request_type ?? latest.request_type ?? "other",
        mode: baseRestored.mode ?? latest.mode ?? undefined,
        changes: Array.isArray(latest.changes) ? latest.changes : (baseRestored.changes ?? []),
        questions: baseRestored.questions?.length ? baseRestored.questions : (latest.questions ?? []),
        brief: latest.brief,
        dependency_graph: baseRestored.dependency_graph ?? latest.dependency_graph ?? null,
        critical_path: baseRestored.critical_path?.length ? baseRestored.critical_path : (latest.critical_path ?? []),
        risks: baseRestored.risks?.length ? baseRestored.risks : (latest.risks ?? []),
        restored: true,
      };
      setInitialAnalysis(syntheticAnalysis);
      setAnalysis(syntheticAnalysis);
      setBrief(latest.brief);
      setQuestions(syntheticAnalysis.questions);
      // Do not restore as approved when opposing evidence or legacyReviewRequired applies.
      const cannotRestoreApproved =
        hasOpposingEvidence(syntheticAnalysis) || Boolean(syntheticAnalysis.legacyReviewRequired);
      setApproved(latest.status === "approved" && !cannotRestoreApproved);
      setFlowStage("analysis");
    } else {
      isRestoringRef.current = false;
      setChanges([]);
      setAcceptedResolutions([]);
      setQuestions([]);
      setInitialQuestions([]);
      setQuestionAnswers({});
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
    deleteShareMetaForProject(projectId);
    deleteLedgerForProject(projectId);
    deleteResponsibilitiesForProject(projectId);
    deleteProposalsForProject(projectId);
    const nextActiveId = deleteProject(projectId);
    setProjects(listProjects());
    loadProjectIntoWorkspace(nextActiveId);
  }

  function handleSelectProject(projectId) {
    if (projectId === activeProjectId) return;
    loadProjectIntoWorkspace(projectId);
  }

  function syncTimelineConflictPicks(earlier, later, picks) {
    const resolvedEntries = [];
    for (const [fieldName, pick] of Object.entries(picks || {})) {
      const t = fieldName.trim().toLowerCase().replace(/\s+/g, "_");
      const conflict = changes.find(
        (ch) => ch.type === "contradiction" && (ch.topic || "").trim().toLowerCase().replace(/\s+/g, "_") === t
      );
      if (!conflict) continue;
      const pickedVal =
        pick.choice === "keep_earlier"
          ? conflict.old?.quote || conflict.old?.value || ""
          : pick.choice === "custom"
            ? String(pick.value || "").trim()
            : conflict.new?.quote || conflict.new?.value || "";
      resolvedEntries.push({
        topic: conflict.topic || t,
        quote: pickedVal,
        value: pickedVal,
        choice: pick.choice === "keep_earlier" ? "keep_old" : pick.choice === "custom" ? "custom" : "use_new",
      });
    }
    if (resolvedEntries.length > 0) {
      const resolvedTopics = new Set(resolvedEntries.map((r) => r.topic));
      setChanges((prev) => prev.filter((ch) => !(ch.type === "contradiction" && resolvedTopics.has(ch.topic))));
      setAcceptedResolutions((prev) => {
        const next = prev.filter((r) => !resolvedTopics.has(r.topic));
        return [...next, ...resolvedEntries];
      });
    }
  }

  function handleApplyVersionChoices(earlier, later, picks) {
    if (reviewBusy) return "Wait for the current update to finish.";
    if (versionRef.current?.version_id !== later.version_id) {
      return "Only choices for the newest version on screen can be applied.";
    }
    setBrief(resolveBrief(earlier, later, picks));
    syncTimelineConflictPicks(earlier, later, picks);
    setApproved(false);
    setBriefUpdatedNotice("Conflict choices applied to the brief as a draft. Review and approve when ready.");
    return "Choices applied to the brief.";
  }

  function handleApproveVersion(earlier, later, picks) {
    if (reviewBusy || versionRef.current?.version_id !== later.version_id) {
      return "Only the newest version of the brief on screen can be approved.";
    }
    const pickedTopics = new Set(
      Object.keys(picks || {}).map((k) => k.trim().toLowerCase().replace(/\s+/g, "_"))
    );
    const remainingUnresolved = changes.filter(
      (ch) =>
        ch.type === "contradiction" &&
        !ch.resolution &&
        !pickedTopics.has((ch.topic || "").trim().toLowerCase().replace(/\s+/g, "_"))
    );
    if (remainingUnresolved.length > 0) {
      return "Resolve the conflict cards in the results first.";
    }
    setBrief(resolveBrief(earlier, later, picks));
    syncTimelineConflictPicks(earlier, later, picks);
    setApproved(true);
    const res = recordLedgerEvent(activeProjectId, {
      type: "version_approved",
      summary: `Approved v${later.number} after comparing with v${earlier.number}`,
      version_id: later.version_id,
      version_number: later.number,
      dedupe_key: `approve:${later.version_id}`,
    });
    if (res.ok && res.events) setLedgerEvents(res.events);
    return "Approved. Your choices are now in the brief.";
  }

  function handleClearHistory() {
    if (!clearSnapshots(activeProjectId)) return setHistoryError("Could not clear history.");
    clearLedgerEvents(activeProjectId);
    versionRef.current = null;
    setVersions([]);
    setLedgerEvents([]);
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
    if (intentFeedback) setIntentFeedback(null);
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

    // Pre-extraction intent guard (Fix D / Feature 2): reject non-project input
    // BEFORE creating any snapshot, Decision Ledger event, or brief.
    const intent = await validateInputIntent(textToRun, { hasExistingProject: false });
    if (intent && intent.accepted === false) {
      setIntentFeedback(intent);
      setFlowStage("idle");
      setError("");
      setLoading(false);
      return;
    }

    setIntentFeedback(null);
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
      if (isRejectedIntentResponse(data)) {
        setIntentFeedback(data.intent);
        setFlowStage("idle");
        setAnalysis(null);
        setBrief(null);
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

      const claimCount = (data.claims ?? []).length + (data.excluded ?? []).length;
      const ev1 = recordLedgerEvent(activeProjectId, {
        type: "requirement_extracted",
        summary: `Extracted ${claimCount} requirement${claimCount === 1 ? "" : "s"} (${data.mode || "analysis"})`,
        dedupe_key: `extract:${activeProjectId}:${textToRun.length}:${claimCount}`,
      });
      if (ev1.ok && ev1.events) setLedgerEvents(ev1.events);

      if (openQuestions.length > 0) {
        const evQ = recordLedgerEvent(activeProjectId, {
          type: "clarification_requested",
          summary: `Asked ${openQuestions.length} clarification question${openQuestions.length === 1 ? "" : "s"}`,
          dedupe_key: `clarify_req:${activeProjectId}:${textToRun.length}:${openQuestions.length}`,
        });
        if (evQ.ok && evQ.events) setLedgerEvents(evQ.events);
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

      const answeredCount = Object.values(questionAnswers || {}).filter((v) =>
        Array.isArray(v) ? v.length > 0 : String(v || "").trim().length > 0
      ).length;
      const evAns = recordLedgerEvent(activeProjectId, {
        type: "clarification_answered",
        summary: `Submitted ${answeredCount} clarification answer${answeredCount === 1 ? "" : "s"}`,
        dedupe_key: `clarify_ans:${activeProjectId}:${combinedText.length}:${answeredCount}`,
      });
      if (evAns.ok && evAns.events) setLedgerEvents(evAns.events);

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
    // Q03: If the user answered any clarification question and clicks Skip remaining,
    // apply those answers instead of silently discarding them.
    if (shouldApplyAnswersOnSkip(initialQuestions, questionAnswers)) {
      void handleUpdateAnalysis();
      return;
    }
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
    const resolvedTopics = new Set(nextResolutions.map((r) => String(r?.topic || "").trim().toLowerCase()).filter(Boolean));
    const freshQuestions = buildOpenTopicQuestions(data).questions.filter((q) => {
      const qt = String(q?.topic || "").trim().toLowerCase();
      if (resolvedTopics.has(qt) && /conflicting statements/i.test(String(q?.text || ""))) return false;
      return true;
    });
    setAnalysis(data);
    setBrief(nextBrief);
    setQuestions(freshQuestions);
    setSourceText(nextSourceText);

    const evConf = recordLedgerEvent(activeProjectId, {
      type: "conflict_resolved",
      summary: `Resolved ${resolution.topic} conflict`,
      topic: resolution.topic,
      new_value: resolution.quote,
      quote: resolution.quote,
      dedupe_key: `conflict_res:${activeProjectId}:${resolution.topic}:${resolution.quote}`,
    });
    if (evConf.ok && evConf.events) setLedgerEvents(evConf.events);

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

  // Q01: Collect unresolved contradiction field names.
  const unresolvedConflictFields = changes
    .filter((ch) => ch.type === "contradiction" && !ch.resolution)
    .map((ch) => ch.topic || "conflict");
  // Q02: Detect fields that are both confirmed/manual in brief.fields AND present in exclusions.
  // For multi-item topics (platform, features, integrations), compare actual item values so
  // "Android confirmed, iOS excluded" (IND-07) is NOT falsely flagged as a conflict.
  const exclusionConflicts = [];
  if (brief) {
    const multiItemExclTopics = new Set(["platform", "platforms", "features", "integrations"]);
    const stripItemNeg = (s) =>
      String(s ?? "")
        .trim()
        .toLowerCase()
        .replace(/^(?:platform|feature|integration|payments?|accounts?)\s*:\s*/i, "")
        .replace(/^(?:no|without|exclude|excluding|not)\s+/i, "")
        .replace(/\s+(?:abhi\s+)?(?:nahi\s+chahiye|nahi|excluded|not\s+required)$/i, "")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
    const exclList = brief.exclusions ?? [];
    for (const f of brief.fields ?? []) {
      if (f.status !== "confirmed" && f.status !== "manual") continue;
      const fn = String(f.name || "").trim().toLowerCase();
      const ft = fn.replace(/\s+/g, "_");
      const val = String(f.value || "").trim().toLowerCase();
      if (!val || val === "to be confirmed") continue;
      const valItems = val.split(/[;,]+/).map(stripItemNeg).filter(Boolean);
      const hit = exclList.some((ex) => {
        const et = String(ex?.topic || "").trim().toLowerCase();
        const etxt = String(ex?.text || "").trim().toLowerCase();
        const exItem = stripItemNeg(ex?.quote || ex?.text || "");
        if (multiItemExclTopics.has(ft) || multiItemExclTopics.has(et)) {
          if (et !== ft && et !== fn) return false;
          return Boolean(exItem && valItems.some((vi) => vi === exItem));
        }
        return (et && (et === ft || et === fn)) || (etxt && (etxt.includes(fn) && fn.length > 2));
      });
      if (hit) exclusionConflicts.push(f.name);
    }
  }
  const currentRevision = JSON.stringify({
    sourceText,
    brief,
    changes,
    resolutions: acceptedResolutions,
  });
  const hasReadinessBlockers = Boolean(readinessState && !readinessState.can_approve && (readinessState.blockers?.length ?? 0) > 0);
  const rawApprovalReason = approvalReason({
    analysis,
    changes,
    readiness: readinessState,
    historyError,
  });
  const approvalBlockedByConflict = unresolvedConflictFields.length > 0 || exclusionConflicts.length > 0;
  const approvalBlockedByReadiness = hasReadinessBlockers && !readinessOverrideConfirmed;
  // Preserve ceeced1's explicit allow_override checkbox when readiness reports open blockers;
  // block via approvalBlockReason for history errors, opposing evidence, legacy snapshots, or pending readiness.
  const approvalBlockReason =
    readinessOverrideConfirmed && hasReadinessBlockers && rawApprovalReason === "Resolve the core readiness blockers first."
      ? ""
      : rawApprovalReason;
  const approvalBlocked = approvalBlockedByConflict || approvalBlockedByReadiness || Boolean(approvalBlockReason);

  function handleToggleApprove() {
    if (reviewOperationRef.current) return;
    if (!approved && approvalBlocked) return;
    const next = !approved;
    setApproved(next);
    if (next) {
      setBriefUpdatedNotice("");
      const vNum = versionRef.current?.number ?? versions.at(-1)?.number ?? 1;
      const vId = versionRef.current?.version_id ?? `v${vNum}`;
      const res = recordLedgerEvent(activeProjectId, {
        type: "version_approved",
        summary: readinessOverrideConfirmed && hasReadinessBlockers
          ? `Approved brief v${vNum} (explicit readiness override)`
          : `Approved brief v${vNum}`,
        version_id: vId,
        version_number: vNum,
        dedupe_key: `approve:${vId}`,
      });
      if (res.ok && res.events) setLedgerEvents(res.events);
    }
  }

  const snapshot = brief ? outputSnapshot(brief, questions) : null;
  const currentVersionNumber = versionRef.current?.number ?? versions.at(-1)?.number ?? 1;
  const unresolvedConflicts = unresolvedConflictFields.length > 0;
  const effectiveApproved = approved && !reviewBusy && !approvalBlockedByConflict;
  const edited = Boolean(brief?.fields.some((f) => f.edited));
  function formatBriefText() {
    return snapshot ? buildMarkdown(snapshot) : "";
  }

  const showWorkspace = flowStage === "analysis" && Boolean(analysis && brief);
  const showMarketing = flowStage === "idle" || showAboutSections;

  return (
    <div className="flex min-h-screen min-w-0 overflow-x-hidden bg-[#fbfbfc] text-[#0a0a0a]">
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
          analysis={analysis || initialAnalysis}
          openQuestions={questions.length ? questions : initialQuestions}
          intentFeedback={intentFeedback}
          onDismissIntentFeedback={() => setIntentFeedback(null)}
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
          <DependencySection
            key={`deps-${activeProjectId}`}
            projectId={activeProjectId}
            revision={currentRevision}
            analysis={flowStage === "analysis" ? analysis : initialAnalysis}
            approved={effectiveApproved}
            currentVersionId={versionRef.current?.version_id ?? versions.at(-1)?.version_id ?? null}
            currentVersionNumber={currentVersionNumber}
            onProposalCreated={(prop) => {
              const res = recordLedgerEvent(activeProjectId, {
                type: "scope_change_proposed",
                summary: `Proposed ${prop.action.replace(/_/g, " ")} ${prop.topic}: ${prop.value}`,
                topic: prop.topic,
                new_value: prop.value,
                version_id: prop.base_version_id,
                version_number: prop.base_version_number,
                dedupe_key: `prop_create:${prop.proposal_id}`,
              });
              if (res.ok && res.events) setLedgerEvents(res.events);
            }}
            onRejectProposal={(prop) => {
              const res = recordLedgerEvent(activeProjectId, {
                type: "scope_change_rejected",
                summary: `Rejected proposal to ${prop.action.replace(/_/g, " ")} ${prop.topic}: ${prop.value}`,
                topic: prop.topic,
                new_value: prop.value,
                version_id: prop.base_version_id,
                version_number: prop.base_version_number,
                dedupe_key: `prop_reject:${prop.proposal_id}`,
              });
              if (res.ok && res.events) setLedgerEvents(res.events);
            }}
            onAcceptProposal={(prop) => {
              if (!brief) return false;
              const topicNorm = prop.topic.trim().toLowerCase().replace(/\s+/g, "_");
              const nextValue =
                prop.action === "remove"
                  ? "To be confirmed"
                  : prop.action === "toggle_optional"
                    ? `${prop.value} (optional)`
                    : prop.value;
              setBrief((prev) => {
                if (!prev) return prev;
                const idx = prev.fields.findIndex(
                  (f) => f.name.trim().toLowerCase().replace(/\s+/g, "_") === topicNorm
                );
                if (idx === -1) {
                  return {
                    ...prev,
                    fields: [
                      ...prev.fields,
                      {
                        name: prop.topic.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
                        value: nextValue,
                        originalValue: "",
                        originalStatus: "missing",
                        originalQuote: null,
                        status: "manual",
                        quote: null,
                        edited: true,
                      },
                    ],
                  };
                }
                return {
                  ...prev,
                  fields: prev.fields.map((f, i) => (i === idx ? withFieldEdit(f, nextValue) : f)),
                };
              });
              setApproved(false);
              setBriefUpdatedNotice("Accepted scope change applied as a new draft. Review and approve when ready.");
              const res = recordLedgerEvent(activeProjectId, {
                type: "scope_change_accepted",
                summary: `Accepted proposal to ${prop.action.replace(/_/g, " ")} ${prop.topic}: ${prop.value}`,
                topic: prop.topic,
                new_value: nextValue,
                version_id: prop.base_version_id,
                version_number: prop.base_version_number,
                dedupe_key: `prop_accept:${prop.proposal_id}`,
              });
              if (res.ok && res.events) setLedgerEvents(res.events);
              return true;
            }}
          />
        )}

        <VersionTimeline
          key={`versions-${activeProjectId}`}
          versions={versions}
          error={historyError}
          onClear={handleClearHistory}
          onApprove={handleApproveVersion}
          onApplyChoices={handleApplyVersionChoices}
        />

        {/* Steps C & D — Analysis tabs + Conflicts -> Project brief + Add more -> Export */}
        {showWorkspace && (
          <div className="space-y-6 pb-10">
            <WorkspaceOverview
              brief={brief}
              analysis={analysis}
              conflicts={unresolvedConflictFields.length + exclusionConflicts.length}
              approved={effectiveApproved}
              versionNumber={currentVersionNumber}
              readiness={readinessState}
            />
            <ReadinessPanel
              key={`readiness-${activeProjectId}`}
              analysis={analysis}
              questions={questions}
              changes={changes}
              approved={effectiveApproved}
              inputKey={currentRevision}
              onReadinessKey={setReadinessKey}
              onReadinessChange={setReadinessState}
            />
            <DecisionLedgerPanel
              analysis={analysis}
              brief={brief}
              questions={questions}
              versions={versions}
              events={ledgerEvents}
              readiness={readinessState}
            />
            <TraceabilityMatrixPanel
              snapshot={snapshot}
              brief={brief}
              dependencyGraph={analysis?.dependency_graph ?? null}
              responsibilities={responsibilities}
              questions={questions}
              unresolvedConflictFields={[...unresolvedConflictFields, ...exclusionConflicts]}
              approved={effectiveApproved}
              versionNumber={currentVersionNumber}
            />
            <ResponsibilitiesPanel
              items={responsibilities}
              onAdd={(entry) => {
                const res = addResponsibility(activeProjectId, entry);
                if (res.ok) {
                  setResponsibilities(res.items);
                  const ev = recordLedgerEvent(activeProjectId, {
                    type: "responsibility_assigned",
                    summary: `Assigned (${entry.assigned_to}): ${entry.description}`,
                    dedupe_key: `resp_add:${res.item.responsibility_id}`,
                  });
                  if (ev.ok && ev.events) setLedgerEvents(ev.events);
                }
              }}
              onStatusChange={(id, status) => {
                const res = updateResponsibilityStatus(activeProjectId, id, status);
                if (res.ok) {
                  setResponsibilities(res.items);
                  if (status === "completed") {
                    const item = res.items.find((r) => r.responsibility_id === id);
                    const ev = recordLedgerEvent(activeProjectId, {
                      type: "responsibility_completed",
                      summary: `Marked completed: ${item?.description || id}`,
                      dedupe_key: `resp_done:${id}`,
                    });
                    if (ev.ok && ev.events) setLedgerEvents(ev.events);
                  }
                }
              }}
              onDelete={(id) => {
                setResponsibilities(deleteResponsibility(activeProjectId, id));
              }}
            />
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
                approvalBlocked={approvalBlocked}
                approvalReason={approvalBlockReason}
                conflictFields={[...unresolvedConflictFields, ...exclusionConflicts]}
                readinessBlockers={readinessState?.blockers ?? []}
                readinessOverrideConfirmed={readinessOverrideConfirmed}
                onToggleReadinessOverride={setReadinessOverrideConfirmed}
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
                key={`export-${activeProjectId}`}
                projectId={activeProjectId}
                snapshot={snapshot}
                approved={effectiveApproved}
                versionNumber={currentVersionNumber}
                versions={versions}
                originalText={sourceText || originalTextAtAnalyze || requestText}
                responsibilities={responsibilities}
                dependencyGraph={analysis?.dependency_graph ?? null}
                unresolvedConflictFields={[...unresolvedConflictFields, ...exclusionConflicts]}
                visibility={exportVisibility}
                onVisibilityChange={setExportVisibility}
                includeResponsibilities={exportIncludeResp}
                onIncludeResponsibilitiesChange={setExportIncludeResp}
              />
              <DecisionReceiptPanel
                currentVersion={versions.at(-1) ?? null}
                previousVersion={versions.length >= 2 ? versions.at(-2) : null}
                versions={versions}
                resolutions={acceptedResolutions}
                ledgerEvents={ledgerEvents}
                onReceiptGenerated={(receipt) => {
                  const res = recordLedgerEvent(activeProjectId, {
                    type: "receipt_generated",
                    summary: `Generated decision receipt for v${receipt.version_number} (${receipt.status})`,
                    version_id: receipt.version_id,
                    version_number: receipt.version_number,
                    receipt_ref: `${receipt.version_id}:${receipt.generated_at}`,
                    dedupe_key: `receipt:${receipt.version_id}:${receipt.generated_at}`,
                  });
                  if (res.ok && res.events) setLedgerEvents(res.events);
                }}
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
                  BriefReady · v{currentVersionNumber} · {effectiveApproved ? "Approved" : "DRAFT — Not yet approved"} · {exportVisibility === "client_ready" ? "Client-ready" : "Internal"}
                </div>
                <BriefOutput
                  snapshot={snapshot}
                  includeFields
                  visibility={exportVisibility}
                  responsibilities={exportIncludeResp ? responsibilities : []}
                />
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
