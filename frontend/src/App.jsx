import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { BookmarkPlus, History, User } from "lucide-react";
import {
  analyze,
  deleteAccount,
  deleteChat,
  fetchChats,
  fetchProfile,
  getExamples,
  getStoredToken,
  login,
  logout,
  saveChat,
  setStoredToken,
  signup,
  updateChat,
  updateProfile,
} from "./api";
import AccountDrawer from "./components/AccountDrawer";
import AutomationStack from "./components/AutomationStack";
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
} from "./utils/clarifications";
import {
  getScrollBehavior,
  scrollToAndFocusHeading,
  scrollToHeroTop,
  scrollToSectionAndFocus,
  smoothScrollToElement,
} from "./utils/scroll";

const SHOW_AUTH_ENTRY_POINTS = false;

function buildEditableBrief(rawBrief) {
  return {
    ...rawBrief,
    checklist: (rawBrief?.checklist || []).map((c) => ({ ...c, checked: true })),
  };
}

export default function App() {
  const [hash, setHash] = useState(() => window.location.hash || "");
  const [requestText, setRequestText] = useState("");
  const [examples, setExamples] = useState(mockData.examples);
  const [loading, setLoading] = useState(false);
  const [updatingAnalysis, setUpdatingAnalysis] = useState(false);
  const [error, setError] = useState("");

  // Step A -> B -> C -> D flow state (in-memory only; never stored in localStorage)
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

  // Auth & saved brief history state
  const [user, setUser] = useState(null);
  const [chats, setChats] = useState([]);
  const [activeChatId, setActiveChatId] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeNav, setActiveNav] = useState("analyze");
  const [signInNoticeOpen, setSignInNoticeOpen] = useState(false);
  const signInContainerRef = useRef(null);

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

    if (getStoredToken()) {
      fetchProfile()
        .then(async (profile) => {
          if (!active) return;
          setUser(profile);
          const list = await fetchChats();
          if (active) setChats(list);
        })
        .catch(() => {
          setStoredToken("");
        });
    }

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
          // Prefer the first visible section in page order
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
      // For HowItWorks, observe the outer tall section instead of only the h2 heading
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

  // Dismiss "Sign-in is not part of this demo yet." after 4s or on outside click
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

  async function refreshChatsIfSignedIn() {
    if (!getStoredToken()) return;
    try {
      const list = await fetchChats();
      setChats(list);
    } catch {
      // ignore background refresh errors
    }
  }

  async function autoSaveChatIfSignedIn(rawResponse, nextBrief, textUsed) {
    if (!user || !rawResponse || !nextBrief) return;
    try {
      const title = nextBrief.title || textUsed.slice(0, 48);
      if (activeChatId) {
        await updateChat(activeChatId, {
          title,
          request_text: textUsed,
          reply_text: "",
          analysis: { ...rawResponse, brief: nextBrief, questions: rawResponse.questions || [] },
          approved: false,
        });
      } else {
        const saved = await saveChat({
          title,
          request_text: textUsed,
          reply_text: "",
          analysis: { ...rawResponse, brief: nextBrief, questions: rawResponse.questions || [] },
          approved: false,
        });
        setActiveChatId(saved.id);
      }
      await refreshChatsIfSignedIn();
    } catch {
      // non-blocking
    }
  }

  function resetReviewState({ keepRequestText = false, showChangedNotice = false } = {}) {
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
    setActiveChatId(null);
    setError("");
    setRequestChangedNotice(showChangedNotice);
  }

  function handleRequestTextChange(nextText) {
    setRequestText(nextText);
    const hasExistingReview =
      flowStage !== "idle" || Boolean(initialAnalysis) || Boolean(analysis);
    if (hasExistingReview && nextText.trim() !== originalTextAtAnalyze.trim()) {
      resetReviewState({ keepRequestText: true, showChangedNotice: true });
    }
  }

  // Step A — Analyze original client request
  async function runAnalyzeForText(textToRun) {
    if (!textToRun.trim()) return;
    setLoading(true);
    setError("");
    setStepBError("");
    setRequestChangedNotice(false);
    try {
      // Call POST /analyze with { request_text } only
      const data = await analyze(textToRun);
      const {
        questions: openQuestions,
        coversAllOpenTopics: allCovered,
      } = buildOpenTopicQuestions(data);

      // Store RAW response exactly as received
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
      setActiveChatId(null);

      if (openQuestions.length > 0) {
        // Do not show analysis or brief yet — go to Step B and scroll + focus heading
        setAnalysis(null);
        setBrief(null);
        setQuestions(openQuestions);
        setSourceText(textToRun);
        setFlowStage("questions");
        scrollToSectionAndFocus("clarification-questions-section", "clarification-questions-heading");
      } else {
        // No questions — skip directly to Step C
        const nextBrief = buildEditableBrief(data.brief);
        setAnalysis(data);
        setBrief(nextBrief);
        setQuestions([]);
        setSourceText(textToRun);
        setFlowStage("analysis");
        scrollToSectionAndFocus("analysis-section", "review-heading");
        await autoSaveChatIfSignedIn(data, nextBrief, textToRun);
      }
    } catch (err) {
      setError(err?.message || "Failed to analyze request.");
    } finally {
      setLoading(false);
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

  // Step B — Answer change
  function handleChangeAnswer(questionKey, value) {
    if (stepBError) setStepBError("");
    setQuestionAnswers((prev) => ({ ...prev, [questionKey]: value }));
  }

  // Step B — Update analysis using combined text
  async function handleUpdateAnalysis() {
    const baseText = originalTextAtAnalyze || requestText;
    const combinedText = buildCombinedText(baseText, initialQuestions, questionAnswers);

    if (combinedText.length > MAX_COMBINED_CHARS) {
      setStepBError("Too long to analyse. Shorten the answers or the original text.");
      return;
    }

    setUpdatingAnalysis(true);
    setStepBError("");
    setError("");
    try {
      // Call POST /analyze with { request_text: combinedText } ONLY (no replies, no previous)
      const data = await analyze(combinedText);
      const nextBrief = buildEditableBrief(data.brief);

      setAnalysis(data);
      setChanges(Array.isArray(data.changes) ? data.changes : []);
      setBrief(nextBrief);
      setQuestions(data.questions || []);
      setSourceText(combinedText);
      setApproved(false);
      setHasManualEdits(false);
      setBriefUpdatedNotice("");
      setAddToBriefResetKey((n) => n + 1);
      setFlowStage("analysis");
      scrollToSectionAndFocus("analysis-section", "review-heading");
      await autoSaveChatIfSignedIn(data, nextBrief, combinedText);
    } catch (err) {
      setError(err?.message || "Failed to update analysis.");
    } finally {
      setUpdatingAnalysis(false);
    }
  }

  // Step B — Skip questions and continue using Step A's RAW response
  async function handleSkipQuestions() {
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
    await autoSaveChatIfSignedIn(initialAnalysis, nextBrief, textUsed);
  }

  // Re-open clarification questions with current answers preserved
  function handleEditAnswers() {
    setStepBError("");
    setFlowStage("questions");
    scrollToSectionAndFocus("clarification-questions-section", "clarification-questions-heading");
  }

  // Apply updated analysis from "Add more to this brief" (or conflict resolution)
  async function handleApplyAddition({ data, sourceText: nextSourceText, wasApproved }) {
    const nextBrief = buildEditableBrief(data.brief);
    setAnalysis(data);
    setBrief(nextBrief);
    setQuestions(data.questions || []);
    setSourceText(nextSourceText);
    setHasManualEdits(false);
    setApproved(false);
    setBriefUpdatedNotice(wasApproved ? "Brief updated. Review and approve again." : "");
    await autoSaveChatIfSignedIn(data, nextBrief, nextSourceText);
  }

  // Apply updated analysis after resolving a conflict in the Analysis section
  async function handleConflictResolved({ data, sourceText: nextSourceText }) {
    const nextBrief = buildEditableBrief(data.brief);
    const wasApproved = approved;
    setAnalysis(data);
    setBrief(nextBrief);
    setQuestions(data.questions || []);
    setSourceText(nextSourceText);
    setHasManualEdits(false);
    setApproved(false);
    setBriefUpdatedNotice(wasApproved ? "Brief updated. Review and approve again." : "");
    await autoSaveChatIfSignedIn(data, nextBrief, nextSourceText);
  }

  function handleUpdateField(index, newValue) {
    setApproved(false);
    setHasManualEdits(true);
    setBriefUpdatedNotice("");
    setBrief((prev) => {
      if (!prev) return prev;
      const updatedFields = prev.fields.map((f, idx) =>
        idx === index ? { ...f, value: newValue } : f
      );
      return { ...prev, fields: updatedFields };
    });
  }

  async function handleToggleApprove() {
    const next = !approved;
    setApproved(next);
    if (next) {
      setBriefUpdatedNotice("");
    }
    if (user && activeChatId) {
      updateChat(activeChatId, {
        approved: next,
        analysis: { ...analysis, brief, questions },
      })
        .then(refreshChatsIfSignedIn)
        .catch(() => {});
    }
  }

  async function handleLogin(creds) {
    const res = await login(creds);
    setUser(res.user);
    const list = await fetchChats();
    setChats(list);
  }

  async function handleSignup(payload) {
    const res = await signup(payload);
    setUser(res.user);
    setChats([]);
  }

  async function handleLogout() {
    await logout();
    setUser(null);
    setChats([]);
    setActiveChatId(null);
  }

  async function handleUpdateProfile(payload) {
    const updated = await updateProfile(payload);
    setUser(updated);
  }

  async function handleDeleteAccount() {
    await deleteAccount();
    setUser(null);
    setChats([]);
    setActiveChatId(null);
    setDrawerOpen(false);
  }

  async function handleSaveCurrentChat() {
    if (!user || !analysis || !brief) return;
    const textUsed = sourceText || originalTextAtAnalyze || requestText;
    const title = brief.title || textUsed.slice(0, 48);
    if (activeChatId) {
      await updateChat(activeChatId, {
        title,
        reply_text: "",
        analysis: { ...analysis, brief, questions },
        approved,
      });
    } else {
      const saved = await saveChat({
        title,
        request_text: textUsed,
        reply_text: "",
        analysis: { ...analysis, brief, questions },
        approved,
      });
      setActiveChatId(saved.id);
    }
    await refreshChatsIfSignedIn();
  }

  function handleLoadChat(chat) {
    const stored = chat.analysis || {};
    const loadedText = chat.request_text || "";
    setRequestText(loadedText);
    setOriginalTextAtAnalyze(loadedText);
    setSourceText(loadedText);
    const { questions: openQuestions, coversAllOpenTopics: allCovered } =
      buildOpenTopicQuestions(stored);
    setInitialAnalysis(stored);
    setInitialQuestions(openQuestions);
    setCoversAllOpenTopics(allCovered);
    setQuestionAnswers({});
    setAnalysis(stored);
    setChanges(Array.isArray(stored.changes) ? stored.changes : []);
    setBrief(stored.brief || null);
    setQuestions(stored.questions || []);
    setHasManualEdits(false);
    setBriefUpdatedNotice("");
    setAddToBriefResetKey((n) => n + 1);
    setApproved(Boolean(chat.approved));
    setActiveChatId(chat.id);
    setError("");
    setStepBError("");
    setRequestChangedNotice(false);
    setFlowStage(stored.brief ? "analysis" : "idle");
    window.scrollTo({ top: 0, behavior: getScrollBehavior() });
  }

  async function handleDeleteChat(chatId) {
    await deleteChat(chatId);
    if (activeChatId === chatId) setActiveChatId(null);
    await refreshChatsIfSignedIn();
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
    <div className="min-h-screen bg-[#FAFAFC] hero-mesh text-slate-900">
      {/* Sticky header: desktop 3 zones (left logo, centred pill, right Sign in); mobile 2 rows */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 sm:px-6 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-4">
          {/* LEFT: Logo */}
          <a href="#top" className="order-1 flex shrink-0 items-center gap-2.5 lg:justify-self-start">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-950 text-xs font-extrabold text-white shadow-xs">
              BR
            </span>
            <span className="text-sm font-extrabold tracking-tight text-slate-950">
              BriefReady
            </span>
          </a>

          {/* RIGHT: Sign in demo button (does not call /auth or open AccountDrawer) */}
          <div ref={signInContainerRef} className="relative order-2 flex shrink-0 items-center gap-2 lg:order-3 lg:justify-self-end">
            <button
              type="button"
              onClick={() => setSignInNoticeOpen((open) => !open)}
              aria-expanded={signInNoticeOpen}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-800 shadow-2xs transition hover:border-blue-300 hover:bg-blue-50/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 lg:min-h-0"
            >
              <User className="h-4 w-4 text-slate-700" aria-hidden="true" />
              <span>Sign in</span>
            </button>

            {signInNoticeOpen && (
              <div
                role="status"
                className="absolute right-0 top-full z-40 mt-2 w-56 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-lg"
              >
                Sign-in is not part of this demo yet.
              </div>
            )}
          </div>

          {/* CENTRE (desktop) / FULL-WIDTH ROW BELOW (mobile & tablet): Menu pill */}
          <div className="order-3 w-full max-w-full overflow-x-auto lg:order-2 lg:w-auto lg:justify-self-center">
            <nav
              aria-label="Primary navigation"
              className="inline-flex min-w-full items-center gap-1 rounded-full border border-slate-200/90 bg-slate-100/80 p-1 lg:min-w-0"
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
                    className={`relative inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                      isAnalyzeSelected
                        ? "text-white"
                        : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-950"
                    }`}
                  >
                    {isAnalyzeSelected && (
                      <motion.span
                        layoutId="nav-pill"
                        transition={{ type: "spring", stiffness: 360, damping: 28 }}
                        className="absolute inset-0 rounded-full bg-slate-950 shadow-xs"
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
                ...(showWorkspace ? [{ id: "review-heading", label: "Workspace" }] : []),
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
                    className={`relative inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                      isSelected ? "text-white" : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-950"
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="nav-pill"
                        transition={{ type: "spring", stiffness: 360, damping: 28 }}
                        className="absolute inset-0 rounded-full bg-slate-950 shadow-xs"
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

        {/* Steps C, D, E — Analysis (tabs) -> Project brief -> Export -> Client replied later? */}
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
        <FooterAndFaq
          onOpenAuth={() => setDrawerOpen(true)}
          showAuthEntryPoints={SHOW_AUTH_ENTRY_POINTS}
        />
      </main>

      <AccountDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        user={user}
        chats={chats}
        canSaveCurrent={showWorkspace}
        onLogin={handleLogin}
        onSignup={handleSignup}
        onLogout={handleLogout}
        onUpdateProfile={handleUpdateProfile}
        onDeleteAccount={handleDeleteAccount}
        onSaveCurrentChat={handleSaveCurrentChat}
        onLoadChat={handleLoadChat}
        onDeleteChat={handleDeleteChat}
      />
    </div>
  );
}
