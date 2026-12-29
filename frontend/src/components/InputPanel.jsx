import { Suspense, lazy, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  FlaskConical,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
  Wand2,
} from "lucide-react";
import AnimatedBlueBg from "./AnimatedBlueBg.jsx";
import IntakeTranscriptPanel from "./IntakeTranscriptPanel.jsx";
import TemplatePickerPanel from "./TemplatePickerPanel.jsx";
import VoiceInputControl from "./VoiceInputControl.jsx";
import DocumentUploadControl from "./DocumentUploadControl.jsx";
const GuidedDemoModal = lazy(() => import("./GuidedDemoModal.jsx"));
import { scrollToComposer, smoothScrollToElement } from "../utils/scroll";

import { countCharacters, MAX_COMBINED_CHARS as MAX_CHARS } from "../utils/clarifications";

export default function InputPanel({
  requestText,
  onChangeText,
  examples,
  loading,
  onAnalyze,
  hasResult,
  noticeMessage = "",
  analysis = null,
  openQuestions = [],
  intentFeedback = null,
  onDismissIntentFeedback,
}) {
  const [inlineError, setInlineError] = useState("");
  const [demoOpen, setDemoOpen] = useState(false);

  const charCount = countCharacters(requestText);
  const overLimit = charCount > MAX_CHARS;
  const atLimit = charCount >= MAX_CHARS;
  const isEmpty = !requestText.trim();

  function handleSubmit(e) {
    e.preventDefault();
    if (loading) return;
    if (isEmpty) {
      setInlineError("Please paste a client request or choose one of the examples below.");
      return;
    }
    if (overLimit) {
      setInlineError(
        `Request is too long (${charCount.toLocaleString()} / ${MAX_CHARS.toLocaleString()} characters). Shorten it to ${MAX_CHARS.toLocaleString()} characters or fewer.`
      );
      return;
    }
    setInlineError("");
    onAnalyze();
  }

  function handleExampleClick(text) {
    setInlineError("");
    onChangeText(text);
  }

  function handleTextareaKeyDown(e) {
    if (e.key !== "Enter") return;
    if (e.shiftKey) return;
    if (e.nativeEvent?.isComposing) return;
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(pointer: coarse)").matches
    ) {
      return;
    }
    e.preventDefault();
    if (loading || isEmpty) return;
    if (overLimit) {
      setInlineError(
        `Request is too long (${charCount.toLocaleString()} / ${MAX_CHARS.toLocaleString()} characters). Shorten it to ${MAX_CHARS.toLocaleString()} characters or fewer.`
      );
      return;
    }
    onAnalyze();
  }

  return (
    <section id="hero-section" className="no-print relative mx-auto max-w-[1380px] px-3 pb-10 pt-4 sm:px-6 sm:pt-6">
      <div
        id="hero-box"
        className="instantly-hero-gradient relative scroll-mt-[70.4px] overflow-hidden rounded-[24px] px-4 pb-10 pt-10 shadow-[0_24px_65px_rgba(8,118,237,0.2)] sm:px-8 sm:pt-14"
      >
        <AnimatedBlueBg />

        <div className="relative z-10 mx-auto max-w-4xl">
          <div className="text-center">
            <motion.div
              id="hero-pill"
              initial={{ opacity: 0, y: -8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/15 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur-xs"
            >
              <span className="h-2 w-2 rounded-full bg-white animate-pulse" aria-hidden="true" />
              <span>AI-powered brief clarity for freelancers</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800 }}
              className="mx-auto mt-5 max-w-3xl text-4xl font-extrabold tracking-tight text-[#FFFFFF] sm:text-6xl sm:leading-[1.06]"
            >
              The brief tool that{" "}
              finds facts
              <BarChart3
                className="inline text-[#0A0A0A]"
                style={{
                  width: "0.78em",
                  height: "0.78em",
                  verticalAlign: "-0.08em",
                  marginLeft: "0.18em",
                  marginRight: "0.18em",
                }}
                strokeWidth={2.5}
                aria-hidden="true"
              />
              and <span className="text-[#0A0A0A]">closes the gaps.</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-[#FFFFFF] sm:text-base"
            >
              BriefReady separates quote-backed facts from vague wording, catches exclusions, and
              ranks the client questions that unblock scope. You stay in control before anything is
              approved.
            </motion.p>

            {!hasResult && (
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="mt-6 flex flex-wrap items-center justify-center gap-3"
              >
                <div className="relative inline-flex items-center">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none mr-1 hidden flex-col items-end sm:flex"
                  >
                    <span className="-mb-1 mr-3 -rotate-6 whitespace-nowrap text-[11px] font-semibold italic tracking-tight text-white/95 drop-shadow-[0_1px_2px_rgba(4,24,56,0.35)]">
                      No sign-in needed
                    </span>
                    <svg
                      className="h-9 w-12 text-white/80"
                      viewBox="0 0 60 44"
                      fill="none"
                    >
                      <path
                        d="M6 12C14 30 34 36 52 28"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeDasharray="3 3"
                        strokeLinecap="round"
                      />
                      <path
                        d="M46 23L53 28L47 34"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                  <a
                    href="#request-composer"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToComposer();
                    }}
                    className="instantly-liquid-btn inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold shadow-[0_14px_30px_rgba(0,0,0,0.22)]"
                  >
                    <span className="button-fill" aria-hidden="true" />
                    <span className="btn-label inline-flex items-center gap-2">
                      <span>Analyze a request</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </a>
                </div>

                <a
                  href="#how-it-works-heading"
                  onClick={(e) => {
                    const target = document.getElementById("how-it-works-heading");
                    if (!target) return;
                    e.preventDefault();
                    window.history.replaceState(null, "", "#how-it-works-heading");
                    smoothScrollToElement(target.closest("section") || target);
                  }}
                  className="inline-flex min-h-[48px] items-center gap-2.5 rounded-full bg-white py-2 pl-2 pr-5 text-[15px] font-semibold tracking-normal text-[#0B0D12] shadow-[0_12px_28px_rgba(4,24,56,0.22)] motion-safe:transition motion-safe:duration-200 motion-safe:hover:-translate-y-0.5 hover:shadow-[0_16px_34px_rgba(4,24,56,0.28)] focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#2563EB]/12 text-[#2563EB]"
                  >
                    <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                  </span>
                  <span>See how it works</span>
                </a>

                <button
                  type="button"
                  onClick={() => setDemoOpen(true)}
                  className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full border border-white/40 bg-white/15 px-5 py-2 text-sm font-semibold text-white backdrop-blur-xs transition hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white"
                >
                  <FlaskConical className="h-4 w-4" aria-hidden="true" />
                  <span>Try guided demo</span>
                </button>
              </motion.div>
            )}
          </div>

          {/* Elevated crisp white request composer inside the cobalt hero */}
          <motion.form
            id="request-composer"
            onSubmit={handleSubmit}
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="mt-8 scroll-mt-[94px] rounded-[18px] border border-white/70 bg-white p-4 shadow-[0_24px_60px_rgba(4,57,126,0.22)] sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <label
                htmlFor="client-request-input"
                className="text-sm font-bold text-[#0a0a0a]"
              >
                Paste client message or project request
              </label>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-[#6d727e]">
                  <Wand2 className="h-3.5 w-3.5 text-[#0876ed]" aria-hidden="true" />
                  Try sample:
                </span>
                {examples.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => handleExampleClick(ex.text)}
                    className="rounded-full border border-[#0f0f0f]/10 bg-white px-3 py-1 text-xs font-semibold text-[#0a0a0a] shadow-[0_2px_6px_rgba(15,15,15,0.03)] transition duration-200 hover:-translate-y-0.5 hover:border-[#4580f7]/45 hover:bg-[#4580f7]/8 hover:text-[#0876ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
                  >
                    {ex.title}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              id="client-request-input"
              rows={4}
              value={requestText}
              onChange={(e) => {
                if (inlineError) setInlineError("");
                onChangeText(e.target.value);
              }}
              onKeyDown={handleTextareaKeyDown}
              placeholder="Paste a client email, WhatsApp message, or brief (e.g. 'Build a modern 3-page website quickly. Maybe add a checkout. No blog.')"
              className="w-full resize-y rounded-2xl border border-[#0f0f0f]/10 bg-[#fbfbfc] p-4 text-sm leading-relaxed text-[#0a0a0a] placeholder:text-[#6d727e]/75 transition focus:border-[#4580f7] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#4580f7]/15 sm:text-base"
            />

            <p className="mt-1.5 hidden text-[11px] font-medium text-[#6d727e] [@media(pointer:fine)]:block">
              Enter to analyse, Shift+Enter for a new line.
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <DocumentUploadControl
                hasExistingText={Boolean(requestText.trim())}
                currentCharCount={charCount}
                maxComposerChars={MAX_CHARS}
                onApplyText={(text, mode) => {
                  if (inlineError) setInlineError("");
                  if (mode === "replace" || !requestText.trim()) {
                    onChangeText(text);
                  } else {
                    onChangeText(`${requestText.trimEnd()}\n\n${text}`);
                  }
                }}
              />
              <VoiceInputControl
                hasExistingText={Boolean(requestText.trim())}
                onApplyText={(text, mode) => {
                  if (inlineError) setInlineError("");
                  if (mode === "replace" || !requestText.trim()) {
                    onChangeText(text);
                  } else {
                    onChangeText(`${requestText.trimEnd()}\n${text}`);
                  }
                }}
              />
            </div>
            <IntakeTranscriptPanel
              onUseText={(text) => {
                if (inlineError) setInlineError("");
                onChangeText(text);
              }}
            />

            <TemplatePickerPanel
              analysis={analysis}
              openQuestions={openQuestions}
              onInsertText={(snippet, mode) => {
                if (inlineError) setInlineError("");
                if (mode === "replace" || !requestText.trim()) {
                  onChangeText(snippet);
                } else {
                  onChangeText(`${requestText.trimEnd()}\n${snippet}`);
                }
              }}
            />

            {intentFeedback && (
              <div
                role="status"
                aria-live="polite"
                className="mt-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-left text-xs text-amber-950"
              >
                <p className="font-bold text-amber-950">
                  {intentFeedback.computed_answer != null
                    ? `Quick answer: ${intentFeedback.computed_answer}`
                    : "Not a project requirement yet"}
                </p>
                <p className="mt-1 whitespace-pre-line leading-relaxed text-amber-900">
                  {intentFeedback.assistant_message || intentFeedback.reason}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {intentFeedback.suggested_prompt && (
                    <button
                      type="button"
                      onClick={() => {
                        onChangeText(intentFeedback.suggested_prompt);
                        onDismissIntentFeedback?.();
                      }}
                      className="cursor-pointer rounded-full bg-[#0876ed] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0663c7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
                    >
                      Try example
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onDismissIntentFeedback?.();
                      document.getElementById("client-request-input")?.focus();
                    }}
                    className="cursor-pointer rounded-full border border-amber-400 bg-white px-3.5 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
                  >
                    Edit input
                  </button>
                </div>
              </div>
            )}

            {(inlineError || overLimit) && (
              <p role="alert" className="mt-2 text-xs font-semibold text-rose-600">
                {inlineError ||
                  `Request is too long (${charCount.toLocaleString()} / ${MAX_CHARS.toLocaleString()} characters). Shorten it to ${MAX_CHARS.toLocaleString()} characters or fewer.`}
              </p>
            )}

            {noticeMessage && !inlineError && (
              <p
                role="status"
                className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900"
              >
                {noticeMessage}
              </p>
            )}

            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="flex items-center gap-1.5 text-xs text-[#6d727e]">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-[#6d727e]" aria-hidden="true" />
                  <span>
                    Use non-confidential text. Requests go to the API and may be processed by its provider.
                  </span>
                </p>
                <div
                  className={`text-xs font-semibold ${
                    atLimit ? "text-rose-600" : charCount > 4500 ? "text-amber-700" : "text-[#6d727e]/80"
                  }`}
                >
                  {charCount.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || isEmpty || overLimit}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#4580f7] px-6 py-2.5 text-sm font-semibold text-white shadow-[0_8px_22px_rgba(69,128,247,0.34)] transition duration-200 hover:-translate-y-0.5 hover:bg-[#0876ed] disabled:translate-y-0 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
              >
                {loading ? (
                  <>
                    <span
                      className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
                      aria-hidden="true"
                    />
                    <span>Analyzing...</span>
                  </>
                ) : (
                  <>
                    <span>Analyze request</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </div>

            <div aria-live="polite" className="sr-only">
              {loading ? "Analyzing client request..." : ""}
            </div>

            {loading && (
              <div className="mt-5 space-y-3 border-t border-slate-100 pt-5" aria-hidden="true">
                <div className="h-4 w-1/3 animate-pulse rounded bg-slate-200" />
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
                  <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
                </div>
              </div>
            )}
          </motion.form>

          {/* 3-pillar trust strip on subtle translucent bar */}
          {!hasResult && !loading && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.42 }}
              className="mt-7 grid gap-4 border-t border-white/25 pt-5 text-xs text-white/90 sm:grid-cols-3"
            >
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-white" aria-hidden="true" />
                <div>
                  <span className="font-bold text-white">Local-first workspace.</span>{" "}
                  Projects and history stay in your browser; sharing is server-backed and revocable.
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-white" aria-hidden="true" />
                <div>
                  <span className="font-bold text-white">Quote-verified.</span>{" "}
                  Every confirmed item carries an exact source quote.
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-white" aria-hidden="true" />
                <div>
                  <span className="font-bold text-white">One workspace</span>{" "}
                  for evidence, brief edits, clarification questions, and export.
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </div>
      {demoOpen && (
        <Suspense fallback={null}>
          <GuidedDemoModal open={demoOpen} onClose={() => setDemoOpen(false)} />
        </Suspense>
      )}
    </section>
  );
}
