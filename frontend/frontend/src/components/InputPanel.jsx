import { useRef, useState } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Sparkles,
  Wand2,
} from "lucide-react";

const MAX_CHARS = 5000;

export default function InputPanel({
  requestText,
  onChangeText,
  examples,
  loading,
  onAnalyze,
  hasResult,
}) {
  const [inlineError, setInlineError] = useState("");
  const heroRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const leftCardY = useTransform(scrollYProgress, [0, 1], [0, -55]);
  const leftCardX = useTransform(scrollYProgress, [0, 1], [0, -24]);
  const rightCardY = useTransform(scrollYProgress, [0, 1], [0, -45]);
  const rightCardX = useTransform(scrollYProgress, [0, 1], [0, 24]);

  const charCount = requestText.length;
  const atLimit = charCount >= MAX_CHARS;
  const isEmpty = !requestText.trim();

  function handleSubmit(e) {
    e.preventDefault();
    if (isEmpty) {
      setInlineError("Please paste a client request or choose one of the examples below.");
      return;
    }
    setInlineError("");
    onAnalyze();
  }

  function handleExampleClick(text) {
    setInlineError("");
    onChangeText(text);
  }

  return (
    <section ref={heroRef} className="no-print relative overflow-hidden pb-10 pt-8 sm:pt-14">
      {/* Sleek parallax side cards matching video 00:01-00:02 */}
      {!hasResult && (
        <>
          <motion.div
            aria-hidden="true"
            style={{ y: leftCardY, x: leftCardX }}
            initial={{ opacity: 0, x: -32, y: 12 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={{ duration: 0.65, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute left-5 top-28 hidden w-44 rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-[0_14px_34px_rgba(15,23,42,0.07)] backdrop-blur-sm xl:block"
          >
            <div className="animate-float-slow">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wide text-slate-400">
                <span>Quote match</span>
                <span className="rounded-full bg-teal-50 px-1.5 py-0.5 text-[10px] font-bold text-teal-700">
                  Exact
                </span>
              </div>
              <div className="mt-1 text-2xl font-extrabold tracking-tight text-slate-950">95</div>
              <div className="text-[11px] text-slate-500">Span in source</div>
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
                3-page website
              </div>
            </div>
          </motion.div>

          <motion.div
            aria-hidden="true"
            style={{ y: rightCardY, x: rightCardX }}
            initial={{ opacity: 0, x: 32, y: 12 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={{ duration: 0.65, delay: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute right-5 top-32 hidden w-48 rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-[0_14px_34px_rgba(15,23,42,0.07)] backdrop-blur-sm xl:block"
          >
            <div className="animate-float-delayed">
              <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                Ranked questions
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="text-2xl font-extrabold tracking-tight text-slate-950">24</span>
                <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                  Brief ready
                </span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Goal unblocks 4 topics</div>
            </div>
          </motion.div>
        </>
      )}

      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <div className="text-center">
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex items-center gap-2 rounded-full border border-blue-200/80 bg-white/95 px-4 py-1.5 text-xs font-semibold text-slate-700 shadow-xs"
          >
            <span className="h-2 w-2 rounded-full bg-blue-600 animate-pulse" aria-hidden="true" />
            <span>AI-powered brief clarity for freelancers</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto mt-5 max-w-3xl text-4xl font-extrabold tracking-tight text-slate-950 sm:text-6xl sm:leading-[1.06]"
          >
            The brief tool that{" "}
            <span className="inline-flex items-center gap-2">
              finds facts
              <BarChart3
                className="inline-block h-8 w-8 text-blue-600 sm:h-11 sm:w-11"
                aria-hidden="true"
              />
            </span>{" "}
            and <span className="text-blue-600">closes the gaps.</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base"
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
                <svg
                  aria-hidden="true"
                  className="pointer-events-none -ml-14 mr-1 hidden h-10 w-12 text-slate-400 sm:block"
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
                <a
                  href="#client-request-input"
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById("client-request-input")?.focus();
                  }}
                  className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-6 py-3 text-sm font-semibold text-white shadow-[0_12px_28px_rgba(15,23,42,0.22)] transition duration-200 hover:-translate-y-0.5 hover:bg-slate-800"
                >
                  <span>Analyze a request</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>

              <a
                href="#how-it-works-heading"
                className="inline-flex items-center rounded-full border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-800 shadow-2xs transition duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50"
              >
                See how it works
              </a>
            </motion.div>
          )}
        </div>

        {/* Elevated request composer */}
        <motion.form
          onSubmit={handleSubmit}
          initial={{ opacity: 0, y: 20, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.6, delay: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="mt-8 rounded-3xl border border-slate-200/90 bg-white/95 p-4 shadow-[0_20px_55px_rgba(15,23,42,0.08)] backdrop-blur-sm sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <label
              htmlFor="client-request-input"
              className="text-sm font-bold text-slate-900"
            >
              Paste client message or project request
            </label>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                <Wand2 className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                Try sample:
              </span>
              {examples.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => handleExampleClick(ex.text)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 transition duration-200 hover:-translate-y-0.5 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  {ex.title}
                </button>
              ))}
            </div>
          </div>

          <textarea
            id="client-request-input"
            rows={4}
            maxLength={MAX_CHARS}
            value={requestText}
            onChange={(e) => {
              if (inlineError) setInlineError("");
              onChangeText(e.target.value);
            }}
            placeholder="Paste a client email, WhatsApp message, or brief (e.g. 'Build a modern 3-page website quickly. Maybe add a checkout. No blog.')"
            className="w-full resize-y rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10 sm:text-base"
          />

          {inlineError && (
            <p role="alert" className="mt-2 text-xs font-semibold text-rose-600">
              {inlineError}
            </p>
          )}

          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="flex items-center gap-1.5 text-xs text-slate-500">
                <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span>
                  Do not paste confidential client data. Text is processed for this session and not
                  stored.
                </span>
              </p>
              <div
                className={`text-xs font-semibold ${
                  atLimit ? "text-rose-600" : charCount > 4500 ? "text-amber-700" : "text-slate-400"
                }`}
              >
                {charCount.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || isEmpty}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-slate-950 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-slate-800 disabled:translate-y-0 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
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

        {/* 3-pillar trust strip */}
        {!hasResult && !loading && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.42 }}
            className="mt-8 grid gap-4 border-t border-slate-200/70 pt-6 text-xs text-slate-600 sm:grid-cols-3"
          >
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
              <div>
                <span className="font-bold text-slate-900">Your data stays yours.</span>{" "}
                Never logged, never used to train public AI.
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
              <div>
                <span className="font-bold text-slate-900">Encrypted &amp; grounded.</span>{" "}
                Every confirmed item carries an exact source quote.
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
              <div>
                <span className="font-bold text-slate-900">One workspace</span>{" "}
                for evidence, brief edits, ranked questions, and export.
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </section>
  );
}
