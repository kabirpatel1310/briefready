import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, FileText, GitBranch, Search, ShieldCheck, Sparkles } from "lucide-react";

const TYPE_PROMPTS = [
  { q: "Which questions unblock budget?", a: "Goal (P1) and Pages (P3) unlock cost & effort." },
  { q: "Why is Goal ranked P1?", a: "Goal decides pages, features, audience, and acceptance criteria." },
];

const DRAFT_VARIANTS = {
  Standard: "Confirmed: 3-page website. Pages: 3-page. Budget: To be confirmed before build.",
  Shorter: "Scope: 3-page website. Open: Goal & Budget (To be confirmed).",
  Formal: "Deliverable: Three-page web presence. Pending client confirmation: Primary Goal and Approved Budget.",
};

export default function FeatureBento() {
  const [scoreHigh, setScoreHigh] = useState(true);
  const [promptIdx, setPromptIdx] = useState(0);
  const [draftMode, setDraftMode] = useState("Standard");

  useEffect(() => {
    const id = setInterval(() => {
      setScoreHigh((v) => !v);
      setPromptIdx((i) => (i + 1) % TYPE_PROMPTS.length);
    }, 3400);
    return () => clearInterval(id);
  }, []);

  const scoreValue = scoreHigh ? 82 : 41;
  const circumference = 2 * Math.PI * 34;
  const dashOffset = circumference * (1 - scoreValue / 100);

  return (
    <section id="features" className="no-print mx-auto max-w-6xl scroll-mt-[94px] overflow-hidden px-4 pb-14 pt-0 sm:px-6 md:pb-16 md:pt-0">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.55 }}
        className="text-center"
      >
        <span data-section-pill className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1 text-xs font-semibold text-slate-600 shadow-2xs">
          <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
          One tool. Every scoping check.
        </span>
        <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-5xl sm:leading-[1.08]">
          Everything between &ldquo;what do
          <br className="hidden sm:inline" /> you want?&rdquo; and{" "}
          <span className="text-blue-600">&ldquo;brief approved.&rdquo;</span>
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-500 sm:text-base">
          Evidence highlights first, then deterministic scoping. Every check a freelancer needs, in
          one place.
        </p>
      </motion.div>

      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {/* Card 1: slides from LEFT */}
        <motion.div
          initial={{ opacity: 0, x: -55 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          whileHover={{ y: -5 }}
          className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm transition-shadow hover:shadow-xl"
        >
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-950">
            <FileText className="h-4 w-4 text-blue-600" />
            <span>Status Breakdown</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            See what is confirmed, hedged, missing, or excluded at a glance.
          </p>
          <div className="mt-4 grid grid-cols-4 gap-1.5 rounded-2xl border border-slate-100 bg-slate-50 p-2.5 text-center text-[10px] font-bold">
            <div className="rounded-lg bg-teal-50 p-2 text-teal-800">Confirmed</div>
            <div className="rounded-lg bg-amber-50 p-2 text-amber-900">Unclear</div>
            <div className="rounded-lg bg-rose-50 p-2 text-rose-800">Missing</div>
            <div className="rounded-lg bg-slate-200 p-2 text-slate-700">Excluded</div>
          </div>
        </motion.div>

        {/* Card 2: slides from TOP */}
        <motion.div
          initial={{ opacity: 0, y: -36 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.55, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          whileHover={{ y: -5 }}
          className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm transition-shadow hover:shadow-xl"
        >
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-950">
            <Sparkles className="h-4 w-4 text-blue-600" />
            <span>Completeness Score</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Know how settled the request is before sending a quote.
          </p>
          <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-slate-100 bg-slate-50/60 py-2.5">
            <div className="relative flex h-24 w-24 items-center justify-center">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 80 80">
                <circle cx="40" cy="40" r="34" fill="none" stroke="#E2E8F0" strokeWidth="6" />
                <motion.circle
                  cx="40"
                  cy="40"
                  r="34"
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  animate={{ strokeDashoffset: dashOffset }}
                  transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                />
              </svg>
              <div className="absolute text-center">
                <div className="text-sm font-extrabold text-slate-950">
                  {scoreHigh ? "High" : "Low"}
                </div>
                <div className="text-[10px] font-semibold text-slate-400">clarity</div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Card 3: slides from RIGHT */}
        <motion.div
          initial={{ opacity: 0, x: 55 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.55, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
          whileHover={{ y: -5 }}
          className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm transition-shadow hover:shadow-xl"
        >
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-950">
            <Search className="h-4 w-4 text-blue-600" />
            <span>Evidence Spans</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Every claim maps to character offsets in the client message.
          </p>
          <div className="mt-4 space-y-2 rounded-2xl border border-slate-100 bg-slate-50 p-3 text-xs">
            <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 shadow-2xs">
              <span className="font-semibold text-teal-800">&ldquo;website&rdquo;</span>
              <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-800">
                15..22
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 shadow-2xs">
              <span className="font-semibold text-amber-800">&ldquo;modern&rdquo;</span>
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                8..14
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 shadow-2xs">
              <span className="font-semibold text-rose-800">Budget</span>
              <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-800">
                Missing
              </span>
            </div>
          </div>
        </motion.div>

        {/* Card 4: slides from LEFT */}
        <motion.div
          initial={{ opacity: 0, x: -55 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.55, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          whileHover={{ y: -5 }}
          className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm transition-shadow hover:shadow-xl"
        >
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-950">
            <ShieldCheck className="h-4 w-4 text-blue-600" />
            <span>Hedge &amp; Vague Guard</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Words like &ldquo;maybe&rdquo;, &ldquo;modern&rdquo;, and &ldquo;ASAP&rdquo; never become confirmed scope.
          </p>
          <div className="mt-4 flex flex-wrap gap-1.5 rounded-2xl border border-slate-100 bg-slate-50 p-3">
            {["modern", "quickly", "maybe checkout", "flexible"].map((chip) => (
              <span
                key={chip}
                className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900"
              >
                {chip}
              </span>
            ))}
          </div>
        </motion.div>

        {/* Card 5: slides from BOTTOM */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.55, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
          whileHover={{ y: -5 }}
          className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm transition-shadow hover:shadow-xl"
        >
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-950">
            <GitBranch className="h-4 w-4 text-blue-600" />
            <span>Dependency Questions</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Questions ordered by how many downstream topics they unblock.
          </p>
          <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50 p-3 text-xs">
            <AnimatePresence mode="wait">
              <motion.div
                key={promptIdx}
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.25 }}
                className="space-y-2"
              >
                <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-800">
                  {TYPE_PROMPTS[promptIdx].q}
                </div>
                <div className="rounded-lg bg-blue-50 px-2.5 py-1.5 text-[11px] font-medium text-blue-900">
                  {TYPE_PROMPTS[promptIdx].a}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>

        {/* Card 6: slides from RIGHT */}
        <motion.div
          initial={{ opacity: 0, x: 55 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.55, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
          whileHover={{ y: -5 }}
          className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm transition-shadow hover:shadow-xl"
        >
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-950">
            <CheckCircle2 className="h-4 w-4 text-blue-600" />
            <span>Deterministic Brief</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Unconfirmed items always stay &ldquo;To be confirmed&rdquo; until you approve.
          </p>
          <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50 p-3 text-xs">
            <AnimatePresence mode="wait">
              <motion.p
                key={draftMode}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="min-h-[38px] text-[11px] font-medium text-slate-700"
              >
                {DRAFT_VARIANTS[draftMode]}
              </motion.p>
            </AnimatePresence>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {Object.keys(DRAFT_VARIANTS).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDraftMode(mode)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                    draftMode === mode
                      ? "bg-blue-600 text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
