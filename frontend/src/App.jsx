import { useEffect, useMemo, useState } from "react";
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
import ReplyLoop from "./components/ReplyLoop";
import ReviewPanel from "./components/ReviewPanel";
import ShareView from "./components/ShareView";
import mockData from "./mock/exampleResponse.json";

export default function App() {
  const [hash, setHash] = useState(() => window.location.hash || "");
  const [requestText, setRequestText] = useState("");
  const [examples, setExamples] = useState(mockData.examples);
  const [loading, setLoading] = useState(false);
  const [replyLoading, setReplyLoading] = useState(false);
  const [error, setError] = useState("");
  const [analysis, setAnalysis] = useState(null);
  const [brief, setBrief] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [approved, setApproved] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [changes, setChanges] = useState([]);
  const [resolutions, setResolutions] = useState({});

  // Auth & saved brief history state
  const [user, setUser] = useState(null);
  const [chats, setChats] = useState([]);
  const [activeChatId, setActiveChatId] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeNav, setActiveNav] = useState("how-it-works-heading");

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

  const resolvedTopics = useMemo(() => {
    const set = new Set();
    for (const ch of changes) {
      if (ch.type === "update" || ch.type === "new_info") {
        set.add(ch.topic);
      }
    }
    for (const res of Object.values(resolutions)) {
      if (res?.topic) set.add(res.topic);
    }
    return set;
  }, [changes, resolutions]);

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

  async function runAnalyzeForText(textToRun) {
    if (!textToRun.trim()) return;
    setLoading(true);
    setError("");
    try {
      const data = await analyze(textToRun);
      const nextBrief = {
        ...data.brief,
        checklist: (data.brief?.checklist || []).map((c) => ({ ...c, checked: true })),
      };
      setAnalysis(data);
      setBrief(nextBrief);
      setQuestions(data.questions || []);
      setApproved(false);
      setChanges([]);
      setResolutions({});
      setReplyText("");
      setActiveChatId(null);

      // Auto-save to logged-in user's chat history
      if (user) {
        try {
          const title = nextBrief.title || textToRun.slice(0, 48);
          const saved = await saveChat({
            title,
            request_text: textToRun,
            reply_text: "",
            analysis: { ...data, brief: nextBrief, questions: data.questions || [] },
            approved: false,
          });
          setActiveChatId(saved.id);
          await refreshChatsIfSignedIn();
        } catch {
          // non-blocking
        }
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
    window.scrollTo({ top: 0, behavior: "smooth" });
    await runAnalyzeForText(sampleText);
  }

  async function handleRunReply() {
    if (!replyText.trim() || !analysis) return;
    setReplyLoading(true);
    setError("");
    try {
      const data = await analyze(requestText, [replyText], analysis);
      setChanges(data.changes || []);
      setResolutions({});
      if (user && activeChatId) {
        updateChat(activeChatId, {
          reply_text: replyText,
          analysis: { ...analysis, brief, questions, changes: data.changes || [] },
        })
          .then(refreshChatsIfSignedIn)
          .catch(() => {});
      }
    } catch (err) {
      setError(err?.message || "Failed to process client reply.");
    } finally {
      setReplyLoading(false);
    }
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

  function handleUpdateQuestion(index, text) {
    setApproved(false);
    setQuestions((prev) => prev.map((q, idx) => (idx === index ? { ...q, text } : q)));
  }

  function handleDeleteQuestion(index) {
    setApproved(false);
    setQuestions((prev) => prev.filter((_, idx) => idx !== index));
  }

  function handleMoveQuestion(index, delta) {
    setApproved(false);
    setQuestions((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy.map((q, i) => ({ ...q, priority: i + 1 }));
    });
  }

  function handleAddQuestion(text) {
    setApproved(false);
    setQuestions((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        topic: "features",
        text,
        priority: prev.length + 1,
        why: "Added during review",
        blocks: [],
        scope_impact: "",
      },
    ]);
  }

  function handleResolveChange(key, topic, choice, value) {
    setApproved(false);
    setResolutions((prev) => ({
      ...prev,
      [key]: { topic, choice, value },
    }));
    setBrief((prev) => {
      if (!prev) return prev;
      const targetStatus =
        choice === "Keep old" && String(value).toLowerCase().includes("no ")
          ? "excluded"
          : "confirmed";
      let matched = false;
      const updatedFields = prev.fields.map((f) => {
        if (f.name.toLowerCase().replace(/\s+/g, "_") === topic) {
          matched = true;
          return { ...f, value, status: targetStatus };
        }
        return f;
      });
      if (!matched) {
        const displayName = topic
          .replace(/_/g, " ")
          .replace(/\b\w/g, (ch) => ch.toUpperCase());
        updatedFields.push({
          name: displayName,
          value,
          status: targetStatus,
          quote: null,
        });
      }
      return { ...prev, fields: updatedFields };
    });
  }

  async function handleToggleApprove() {
    const next = !approved;
    setApproved(next);
    if (user && activeChatId) {
      updateChat(activeChatId, {
        approved: next,
        analysis: { ...analysis, brief, questions, changes },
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
    const title = brief.title || requestText.slice(0, 48);
    if (activeChatId) {
      await updateChat(activeChatId, {
        title,
        reply_text: replyText,
        analysis: { ...analysis, brief, questions, changes },
        approved,
      });
    } else {
      const saved = await saveChat({
        title,
        request_text: requestText,
        reply_text: replyText,
        analysis: { ...analysis, brief, questions, changes },
        approved,
      });
      setActiveChatId(saved.id);
    }
    await refreshChatsIfSignedIn();
  }

  function handleLoadChat(chat) {
    const stored = chat.analysis || {};
    setRequestText(chat.request_text || "");
    setReplyText(chat.reply_text || "");
    setAnalysis(stored);
    setBrief(stored.brief || null);
    setQuestions(stored.questions || []);
    setChanges(stored.changes || []);
    setResolutions({});
    setApproved(Boolean(chat.approved));
    setActiveChatId(chat.id);
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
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

  return (
    <div className="min-h-screen bg-[#FAFAFC] hero-mesh text-slate-900">
      {/* Floating glassmorphic navbar matching the reference video */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <a href="#top" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-950 text-xs font-extrabold text-white shadow-xs">
              BR
            </span>
            <span className="text-sm font-extrabold tracking-tight text-slate-950">
              BriefReady
            </span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 rounded-full border border-slate-200/90 bg-slate-100/80 p-1 md:flex"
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
                    isSelected ? "text-white" : "text-slate-600 hover:text-slate-950"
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

          <div className="flex items-center gap-2">
            {analysis && user && (
              <button
                type="button"
                onClick={handleSaveCurrentChat}
                className="hidden items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 sm:inline-flex"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                <span>{activeChatId ? "Saved" : "Save brief"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setRequestText("");
                setAnalysis(null);
                setBrief(null);
                setQuestions([]);
                setApproved(false);
                setChanges([]);
                setResolutions({});
                setReplyText("");
                setActiveChatId(null);
                setError("");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="rounded-full bg-slate-950 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              New brief
            </button>

            {/* Small Profile / History Icon Button */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={user ? `Open profile for ${user.name}` : "Log in or view saved chats"}
              title={user ? `${user.name} (${chats.length} saved chats)` : "Log in / Profile / History"}
              className="relative flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-800 shadow-2xs transition hover:border-blue-300 hover:bg-blue-50/60 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              {user ? (
                <>
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-[10px] font-extrabold text-white">
                    {user.name.slice(0, 2).toUpperCase()}
                  </span>
                  <History className="h-3.5 w-3.5 text-slate-500" />
                  <span className="text-[11px] text-slate-700">{chats.length}</span>
                </>
              ) : (
                <>
                  <User className="h-4 w-4 text-slate-700" />
                  <span className="hidden sm:inline">Log in</span>
                </>
              )}
            </button>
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

              <QuestionList
                questions={questions}
                approved={approved}
                resolvedTopics={resolvedTopics}
                onUpdateQuestion={handleUpdateQuestion}
                onDeleteQuestion={handleDeleteQuestion}
                onMoveQuestion={handleMoveQuestion}
                onAddQuestion={handleAddQuestion}
              />

              <ReplyLoop
                replyText={replyText}
                onChangeReplyText={setReplyText}
                onRunReply={handleRunReply}
                loading={replyLoading}
                changes={changes}
                resolutions={resolutions}
                onResolveChange={handleResolveChange}
              />

              <ExportBar brief={brief} questions={questions} approved={approved} />
            </div>
          </div>
        )}

        {/* Video-inspired interactive showcase sections */}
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
          onOpenAuth={() => setDrawerOpen(true)}
        />
      </main>

      <AccountDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        user={user}
        chats={chats}
        canSaveCurrent={Boolean(analysis && brief)}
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
