import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, FileText, GitBranch, Search, ShieldCheck, Sparkles } from "lucide-react";

const TYPE_PROMPTS = [
  { q: "Which questions unblock budget?", a: "2 questions: Goal (P1) and Pages (P3) unlock cost & effort." },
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

  const circumference = 2 * Math.PI * 34;
  const dashOffset = circumference * (scoreHigh ? 0.2 : 0.6);

  return (
    <section id="features" className="no-print mx-auto max-w-6xl scroll-mt-[94px] overflow-hidden px-4 py-12 sm:px-6 md:py-16">
      <motion.div
        initial={{ opacity: 0.9, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: "some" }}
        transition={{ duration: 0.4 }}
        className="text-center"
      >
        <span data-section-pill className="inline-flex items-center gap-1.5 rounded-full border border-[#E1E2ED] bg-white px-3.5 py-1 text-xs font-semibold text-[#434655] shadow-2xs">
          <span className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" />
          One tool. Every scoping check.
        </span>
        <h2 className="text-balance mt-4 text-3xl font-extrabold tracking-tight text-[#191B23] sm:text-5xl sm:leading-[1.08]">
          Everything between &ldquo;what do
          <br className="hidden sm:inline" /> you want?&rdquo; and{" "}
          <span className="text-[#0876ed]">&ldquo;brief approved.&rdquo;</span>
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-sm text-[#6d727e] sm:text-base">
          Evidence highlights first, then deterministic scoping. Every check a freelancer needs, in
          one place.
        </p>
      </motion.div>

      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {/* Card 1 */}
        <motion.div
          initial={{ opacity: 0.92, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="instantly-shadow rounded-3xl border border-[#E1E2ED] bg-white p-5 motion-safe:transition motion-safe:duration-200 motion-safe:hover:-translate-y-1 hover:shadow-xl"
        >
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#191B23]">
            <FileText className="h-4 w-4 text-[#2563EB]" />
            <span>Status Breakdown</span>
          </div>
          <p className="mt-1 text-xs text-[#434655]">
            See what is confirmed, hedged, missing, or excluded at a glance.
          </p>
          <div className="mt-4 flex flex-wrap gap-1.5 rounded-2xl border border-[#E2E8F0] bg-[#F7F9FC] p-3">
            <span style={{ backgroundColor: "var(--cat-confirmed)", color: "var(--cat-confirmed-ink)" }} className="inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold">Confirmed</span>
            <span style={{ backgroundColor: "var(--cat-unclear)", color: "var(--cat-unclear-ink)" }} className="inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold">Unclear</span>
            <span style={{ backgroundColor: "var(--cat-missing)", color: "var(--cat-missing-ink)" }} className="inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold">Missing</span>
            <span style={{ backgroundColor: "var(--cat-excluded)", color: "var(--cat-excluded-ink)" }} className="inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold">Excluded</span>
          </div>
        </motion.div>

        {/* Card 2 */}
        <motion.div
          initial={{ opacity: 0.92, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.4, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
          className="instantly-shadow rounded-3xl border border-[#E1E2ED] bg-white p-5 motion-safe:transition motion-safe:duration-200 motion-safe:hover:-translate-y-1 hover:shadow-xl"
        >
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#0a0a0a]">
            <Sparkles className="h-4 w-4 text-[#0876ed]" />
            <span>Completeness Score</span>
          </div>
          <p className="mt-1 text-xs text-[#6d727e]">
            Know how settled the request is before sending a quote.
          </p>
          <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-[#0f0f0f]/6 bg-[#fbfbfc] py-2.5">
            <div className="relative flex h-24 w-24 items-center justify-center">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 80 80">
                <circle cx="40" cy="40" r="34" fill="none" stroke="#E2E8F0" strokeWidth="6" />
                <motion.circle
                  cx="40"
                  cy="40"
                  r="34"
                  fill="none"
                  stroke="#0876ed"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  animate={{ strokeDashoffset: dashOffset }}
                  transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                />
              </svg>
              <div className="absolute text-center">
                <div className="text-sm font-extrabold text-[#0a0a0a]">
                  {scoreHigh ? "High" : "Low"}
                </div>
                <div className="text-[10px] font-semibold text-[#6d727e]">clarity</div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Card 3 */}
        <motion.div
          initial={{ opacity: 0.92, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.4, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="instantly-shadow rounded-3xl border border-[#E1E2ED] bg-white p-5 motion-safe:transition motion-safe:duration-200 motion-safe:hover:-translate-y-1 hover:shadow-xl"
        >
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#191B23]">
            <Search className="h-4 w-4 text-[#2563EB]" />
            <span>Evidence Spans</span>
          </div>
          <p className="mt-1 text-xs text-[#434655]">
            Every claim maps to character offsets in the client message.
          </p>
          <div className="mt-4 space-y-2 rounded-2xl border border-[#E2E8F0] bg-[#F7F9FC] p-3 text-xs">
            <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 shadow-2xs">
              <span className="font-semibold text-[#191B23]">&ldquo;website&rdquo;</span>
              <span style={{ backgroundColor: "var(--cat-confirmed)", color: "var(--cat-confirmed-ink)" }} className="inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold">
                15..22
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 shadow-2xs">
              <span className="font-semibold text-[#191B23]">&ldquo;modern&rdquo;</span>
              <span style={{ backgroundColor: "var(--cat-unclear)", color: "var(--cat-unclear-ink)" }} className="inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold">
                8..14
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 shadow-2xs">
              <span className="font-semibold text-[#191B23]">Budget</span>
              <span style={{ backgroundColor: "var(--cat-missing)", color: "var(--cat-missing-ink)" }} className="inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold">
                Missing
              </span>
            </div>
          </div>
        </motion.div>

        {/* Card 4 */}
        <motion.div
          initial={{ opacity: 0.92, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.4, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
          className="instantly-shadow rounded-3xl border border-[#E1E2ED] bg-white p-5 motion-safe:transition motion-safe:duration-200 motion-safe:hover:-translate-y-1 hover:shadow-xl"
        >
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#191B23]">
            <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
            <span>Hedge &amp; Vague Guard</span>
          </div>
          <p className="mt-1 text-xs text-[#434655]">
            Words like &ldquo;maybe&rdquo;, &ldquo;modern&rdquo;, and &ldquo;ASAP&rdquo; never become confirmed scope.
          </p>
          <div className="mt-4 flex flex-wrap gap-1.5 rounded-2xl border border-[#E2E8F0] bg-[#F7F9FC] p-3">
            {["modern", "quickly", "maybe checkout", "flexible"].map((chip) => (
              <span
                key={chip}
                style={{ backgroundColor: "var(--cat-unclear)", color: "var(--cat-unclear-ink)" }}
                className="inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold"
              >
                {chip}
              </span>
            ))}
          </div>
        </motion.div>

        {/* Card 5 */}
        <motion.div
          initial={{ opacity: 0.92, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.4, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="instantly-shadow rounded-3xl border border-[#E1E2ED] bg-white p-5 motion-safe:transition motion-safe:duration-200 motion-safe:hover:-translate-y-1 hover:shadow-xl"
        >
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#0a0a0a]">
            <GitBranch className="h-4 w-4 text-[#0876ed]" />
            <span>Dependency Questions</span>
          </div>
          <p className="mt-1 text-xs text-[#6d727e]">
            Questions ordered by how many downstream topics they unblock.
          </p>
          <div className="mt-4 rounded-2xl border border-[#0f0f0f]/6 bg-[#fbfbfc] p-3 text-xs">
            <AnimatePresence mode="wait">
              <motion.div
                key={promptIdx}
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.25 }}
                className="space-y-2"
              >
                <div className="rounded-lg border border-[#0f0f0f]/8 bg-white px-2.5 py-1.5 font-semibold text-[#0a0a0a]">
                  {TYPE_PROMPTS[promptIdx].q}
                </div>
                <div className="rounded-lg bg-[#e6f3ff] px-2.5 py-1.5 text-[11px] font-medium text-[#04397e]">
                  {TYPE_PROMPTS[promptIdx].a}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>

        {/* Card 6 */}
        <motion.div
          initial={{ opacity: 0.92, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.4, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="instantly-shadow rounded-3xl border border-[#E1E2ED] bg-white p-5 motion-safe:transition motion-safe:duration-200 motion-safe:hover:-translate-y-1 hover:shadow-xl"
        >
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#0a0a0a]">
            <CheckCircle2 className="h-4 w-4 text-[#0876ed]" />
            <span>Deterministic Brief</span>
          </div>
          <p className="mt-1 text-xs text-[#6d727e]">
            Unconfirmed items always stay &ldquo;To be confirmed&rdquo; until you approve.
          </p>
          <div className="mt-4 rounded-2xl border border-[#0f0f0f]/6 bg-[#fbfbfc] p-3 text-xs">
            <AnimatePresence mode="wait">
              <motion.p
                key={draftMode}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="min-h-[38px] text-[11px] font-medium text-[#0a0a0a]"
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
                      ? "bg-[#0876ed] text-white"
                      : "border border-[#0f0f0f]/10 bg-white text-[#6d727e] hover:bg-slate-100"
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
