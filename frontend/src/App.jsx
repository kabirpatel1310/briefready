import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { User } from "lucide-react";
import { analyze, getExamples } from "./api";
import AutomationStack from "./components/AutomationStack";
import BriefEditor from "./components/BriefEditor";
import ErrorBanner from "./components/ErrorBanner";
import ExportBar from "./components/ExportBar";
import FeatureBento from "./components/FeatureBento";
import FooterAndFaq from "./components/FooterAndFaq";
import HowItWorks from "./components/HowItWorks";
import InputPanel from "./components/InputPanel";
import PainPoints from "./components/PainPoints";
import PersonaAndComparison from "./components/PersonaAndComparison";
import PipelineShowcase from "./components/PipelineShowcase";
import QuestionList from "./components/QuestionList";
import ReviewPanel from "./components/ReviewPanel";
import ShareView from "./components/ShareView";
import mockData from "./mock/exampleResponse.json";

export default function App() {
  const [hash, setHash] = useState(() => window.location.hash || "");
  const [requestText, setRequestText] = useState("");
  const [examples, setExamples] = useState(mockData.examples);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [analysis, setAnalysis] = useState(null);
  const [brief, setBrief] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [approved, setApproved] = useState(false);
  const [activeNav, setActiveNav] = useState("how-it-works-heading");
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
    return () => {
      active = false;
    };
  }, []);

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

  async function runAnalyzeForText(textToRun) {
    setLoading(true);
    setError("");
    try {
      const data = await analyze(textToRun);
      const nextBrief = data?.brief
        ? {
            ...data.brief,
            checklist: (data.brief.checklist || []).map((c) => ({ ...c, checked: true })),
          }
        : null;
      setAnalysis(data);
      setBrief(nextBrief);
      setQuestions(Array.isArray(data?.questions) ? data.questions : []);
      setApproved(false);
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
    window.scrollTo({ top: 0, behavior: "smooth" });
    await runAnalyzeForText(sampleText);
  }

  function handleUpdateField(index, newValue) {
    setApproved(false);
    setBrief((prev) => {
      if (!prev) return prev;
      const updatedFields = prev.fields.map((f, idx) =>
        idx === index ? { ...f, value: newValue } : f
      );
      return { ...prev, fields: updatedFields };
    });
  }

  function handleToggleChecklist(index) {
    setApproved(false);
    setBrief((prev) => {
      if (!prev) return prev;
      const updated = prev.checklist.map((item, idx) =>
        idx === index ? { ...item, checked: !(item.checked ?? true) } : item
      );
      return { ...prev, checklist: updated };
    });
  }

  function handleToggleApprove() {
    setApproved((prev) => !prev);
  }

  function handleShowSignInNotice() {
    setSignInNoticeOpen(true);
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

  return (
    <div className="min-h-screen bg-[#fbfbfc] text-[#0a0a0a]">
      {/* Floating glassmorphic navbar styled with Instantly.ai palette */}
      <header className="no-print sticky top-0 z-30 border-b border-[#0f0f0f]/8 bg-[#fbfbfc]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <a href="#top" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0281ff] text-xs font-extrabold text-white shadow-[0_6px_18px_rgba(2,129,255,0.28)]">
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                <path d="M13 2L4.5 13.5h6L9 22l9.5-11.5h-6L13 2z" />
              </svg>
            </span>
            <span className="text-sm font-extrabold tracking-tight text-[#0a0a0a]">
              BriefReady
            </span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 rounded-full border border-[#0f0f0f]/10 bg-white/90 p-1 shadow-[0_4px_16px_rgba(10,10,10,0.03)] md:flex"
          >
            {[
              { id: "features", label: "Features" },
              { id: "how-it-works-heading", label: "How it works" },
              { id: "teams", label: "Teams" },
              { id: "faq", label: "FAQ" },
              ...(analysis ? [{ id: "review-heading", label: "Workspace" }] : []),
            ].map((navItem) => {
              const isSelected = activeNav === navItem.id;
              return (
                <a
                  key={navItem.id}
                  href={`#${navItem.id}`}
                  onClick={() => setActiveNav(navItem.id)}
                  className={`relative rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                    isSelected ? "text-white" : "text-[#6d727e] hover:text-[#0a0a0a]"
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

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRequestText("");
                setAnalysis(null);
                setBrief(null);
                setQuestions([]);
                setApproved(false);
                setError("");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="instantly-liquid-btn rounded-full px-4 py-1.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-[#0876ed]"
            >
              <span className="button-fill" aria-hidden="true" />
              <span className="btn-label">New brief</span>
            </button>

            <div ref={signInContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setSignInNoticeOpen((open) => !open)}
                aria-expanded={signInNoticeOpen}
                className="relative flex h-9 items-center gap-1.5 rounded-full border border-[#0f0f0f]/12 bg-white px-2.5 text-xs font-bold text-[#0a0a0a] shadow-2xs transition hover:border-[#4580f7]/45 hover:bg-[#4580f7]/5 focus-visible:outline-2 focus-visible:outline-[#0876ed]"
              >
                <User className="h-4 w-4 text-[#0a0a0a]" aria-hidden="true" />
                <span className="hidden sm:inline">Log in</span>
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
          </div>
        </div>
      </header>

      <main id="top" className="pb-6">
        <div className="mx-auto max-w-4xl px-4 pt-4 sm:px-6">
          <ErrorBanner
            message={error}
            onRetry={requestText.trim() ? handleAnalyze : undefined}
            onDismiss={() => setError("")}
          />
        </div>

        <InputPanel
          requestText={requestText}
          onChangeText={setRequestText}
          examples={examples}
          loading={loading}
          onAnalyze={handleAnalyze}
          hasResult={Boolean(analysis)}
        />

        {/* Active Live Workspace when analysis is run */}
        {analysis && brief && (
          <div className="space-y-6 pb-10">
            <ReviewPanel requestText={requestText} analysis={analysis} />

            <div className="mx-auto max-w-6xl space-y-6 px-4 sm:px-6">
              <BriefEditor
                brief={brief}
                approved={approved}
                onToggleApprove={handleToggleApprove}
                onUpdateField={handleUpdateField}
                onToggleChecklist={handleToggleChecklist}
                formatBriefText={formatBriefText}
              />

              <QuestionList questions={questions} />

              <ExportBar brief={brief} questions={questions} approved={approved} />
            </div>
          </div>
        )}

        {/* Interactive showcase sections */}
        {!analysis && <PipelineShowcase onQuickTry={handleQuickTry} />}
        <PainPoints />
        <HowItWorks />
        <FeatureBento />
        <AutomationStack />
        <PersonaAndComparison />
        <FooterAndFaq
          onFocusInput={() => {
            window.scrollTo({ top: 0, behavior: "smooth" });
            setTimeout(() => document.getElementById("client-request-input")?.focus(), 350);
          }}
          onOpenAuth={handleShowSignInNotice}
        />
      </main>
    </div>
  );
}
