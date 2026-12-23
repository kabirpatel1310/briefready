import { useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useScroll, useTransform } from "framer-motion";
import { CheckCircle2, FileSearch, GitCompareArrows, RefreshCw, ShieldCheck } from "lucide-react";

const STEPS = [
  {
    num: "01",
    title: "Tell BriefReady what the client sent",
    desc: "Paste any email or chat thread. Every claim is matched character-for-character back to the original text.",
    badge: "Claims verified",
    header: "Evidence extraction",
  },
  {
    num: "02",
    title: "Review the brief & questions",
    desc: "Confirmed facts fill the brief; missing decisions stay 'To be confirmed'. Nothing exports until you approve.",
    badge: "Approval required",
    header: "Brief & approval gate",
  },
  {
    num: "03",
    title: "Catch contradictions and export",
    desc: "Paste client replies to compare old vs. new quotes side-by-side, then export Markdown, PDF, or share link.",
    badge: "Review before export",
    header: "Reply & contradiction log",
  },
];

export default function HowItWorks() {
  const trackRef = useRef(null);
  const [scrollStep, setScrollStep] = useState(0);
  const [manualStep, setManualStep] = useState(null);
  const [sendAuto, setSendAuto] = useState(false);
  const [waitApprove, setWaitApprove] = useState(true);

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ["start start", "end end"],
  });

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    setManualStep((prev) => (prev === null ? prev : null));
    const nextStep = latest < 0.34 ? 0 : latest < 0.68 ? 1 : 2;
    setScrollStep((prev) => (prev === nextStep ? prev : nextStep));
  });

  const progressWidth = useTransform(scrollYProgress, [0, 1], ["0%", "100%"]);
  const active = manualStep !== null ? manualStep : scrollStep;

  return (
    <section
      ref={trackRef}
      aria-labelledby="how-it-works-heading"
      style={{ overflowAnchor: "none" }}
      className="no-print relative mx-auto max-w-6xl scroll-mt-[94px] px-4 py-12 sm:px-6 md:h-[175vh] md:py-16"
    >
      <div className="section-aura flex flex-col justify-start pb-2 pt-0 md:sticky md:top-[94px]">
        <motion.div
          initial={{ opacity: 0.92, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.4 }}
          className="text-center"
        >
          <span data-section-pill className="inline-flex items-center gap-1.5 rounded-full border border-[#4580f7]/30 bg-white px-3.5 py-1 text-xs font-semibold text-[#0876ed] shadow-2xs">
            <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />
            How it works
          </span>
          <h2
            id="how-it-works-heading"
            className="mt-3 text-3xl font-extrabold tracking-tight text-[#0a0a0a] sm:text-5xl sm:leading-[1.08]"
          >
            From vague message to{" "}
            <span className="inline-flex items-center gap-2 text-[#0876ed]">
              approved brief
              <RefreshCw className="inline-block h-7 w-7 text-[#0876ed] sm:h-10 sm:w-10" aria-hidden="true" />
            </span>
            <br className="hidden sm:inline" /> on rails.
          </h2>
          {/* Scroll progress track indicator */}
          <div className="mx-auto mt-4 hidden h-1 w-44 overflow-hidden rounded-full bg-slate-200 md:block">
            <motion.div style={{ width: progressWidth }} className="h-full rounded-full bg-[#0876ed]" />
          </div>
        </motion.div>

        <div className="mt-8 grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            {STEPS.map((step, idx) => {
              const isActive = idx === active;
              return (
                <button
                  key={step.num}
                  type="button"
                  onClick={() => setManualStep(idx)}
                  className={`relative w-full overflow-hidden rounded-2xl border p-4 text-left transition-all duration-300 focus-visible:outline-2 focus-visible:outline-[#0876ed] ${
                    isActive
                      ? "border-[#4580f7]/50 bg-white shadow-[0_14px_36px_rgba(8,118,237,0.14)]"
                      : "border-transparent bg-transparent hover:border-[#0f0f0f]/10 hover:bg-white/75"
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <span
                      className={`mt-0.5 text-lg font-extrabold tracking-tight transition-colors ${
                        isActive ? "text-[#0876ed]" : "text-[#6d727e]/45"
                      }`}
                    >
                      {step.num}
                    </span>
                    <div className="flex-1">
                      <div
                        className={`text-sm font-bold sm:text-base ${
                          isActive ? "text-[#0a0a0a]" : "text-[#6d727e]"
                        }`}
                      >
                        {step.title}
                      </div>
                      <AnimatePresence initial={false}>
                        {isActive && (
                          <motion.p
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.25 }}
                            className="mt-1.5 overflow-hidden text-xs leading-relaxed text-[#6d727e] sm:text-sm"
                          >
                            {step.desc}
                          </motion.p>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7">
            <div className="instantly-teal-panel rounded-[24px] p-4 shadow-[0_24px_60px_rgba(13,75,94,0.2)] sm:p-5">
              <AnimatePresence mode="sync" initial={false}>
                <motion.div
                  key={active}
                  initial={{ opacity: 0.85, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="rounded-2xl border border-white/60 bg-white p-6 shadow-[0_18px_42px_rgba(4,57,126,0.16)]"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#0a0a0a]">
                      {active === 0 ? (
                        <FileSearch className="h-4 w-4 text-[#0876ed]" />
                      ) : active === 1 ? (
                        <ShieldCheck className="h-4 w-4 text-[#0876ed]" />
                      ) : (
                        <GitCompareArrows className="h-4 w-4 text-[#0876ed]" />
                      )}
                      <span>{STEPS[active].header}</span>
                    </div>
                    <span className="rounded-full bg-[#e6f3ff] px-3 py-1 text-xs font-bold text-[#0876ed]">
                      {STEPS[active].badge}
                    </span>
                  </div>

                  {active === 0 && (
                    <div className="mt-5 space-y-4">
                      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[#0f0f0f]/8 bg-[#fbfbfc] p-3 text-xs">
                        <div>
                          <div className="text-[11px] font-semibold text-[#6d727e]">Type</div>
                          <div className="mt-0.5 font-bold text-[#0a0a0a]">Website</div>
                        </div>
                        <div>
                          <div className="text-[11px] font-semibold text-[#6d727e]">Pages</div>
                          <div className="mt-0.5 font-bold text-[#0a0a0a]">3-page</div>
                        </div>
                        <div>
                          <div className="text-[11px] font-semibold text-[#6d727e]">Budget</div>
                          <div className="mt-0.5 font-bold text-rose-700">To be confirmed</div>
                        </div>
                      </div>

                      {[
                        { name: "Deliverable ('website')", pct: 100, val: "Confirmed" },
                        { name: "Page count ('3-page')", pct: 100, val: "Confirmed" },
                        { name: "Vague style ('modern')", pct: 55, val: "Unclear" },
                      ].map((bar, idx) => (
                        <div key={bar.name} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs font-semibold text-[#0a0a0a]">
                            <span>{bar.name}</span>
                            <span className="text-[#0876ed]">{bar.val}</span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <motion.div
                              initial={{ width: "0%" }}
                              animate={{ width: `${bar.pct}%` }}
                              transition={{ duration: 0.7, delay: idx * 0.1, ease: [0.22, 1, 0.36, 1] }}
                              className="h-full rounded-full bg-gradient-to-r from-[#0876ed] to-[#32c5f9]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {active === 1 && (
                    <div className="mt-5 space-y-4">
                      <div className="rounded-2xl border border-[#0f0f0f]/8 bg-[#fbfbfc] p-4">
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0876ed] text-xs font-bold text-white">
                            BR
                          </span>
                          <div>
                            <div className="text-sm font-bold text-[#0a0a0a]">Website project brief</div>
                            <div className="text-xs text-[#6d727e]">
                              Confirmed: Website, 3-page · Missing: Goal, Budget
                            </div>
                          </div>
                        </div>
                        <p className="mt-3 rounded-xl border border-[#0f0f0f]/8 bg-white p-3 text-xs leading-relaxed text-[#0a0a0a]">
                          &ldquo;Before we start design, what should visitors be able to do once this
                          3-page website is live?&rdquo;
                        </p>
                      </div>

                      <div className="space-y-2.5 text-xs font-semibold text-[#0a0a0a]">
                        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#0f0f0f]/8 bg-[#fbfbfc] px-3.5 py-2.5">
                          <span>Send questions automatically</span>
                          <input
                            type="checkbox"
                            checked={sendAuto}
                            onChange={(e) => setSendAuto(e.target.checked)}
                            className="sr-only"
                          />
                          <span
                            className={`h-5 w-9 rounded-full p-0.5 transition ${
                              sendAuto ? "bg-[#0876ed]" : "bg-slate-300"
                            }`}
                          >
                            <span
                              className={`block h-4 w-4 rounded-full bg-white transition-transform ${
                                sendAuto ? "translate-x-4" : "translate-x-0"
                              }`}
                            />
                          </span>
                        </label>

                        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#0f0f0f]/8 bg-[#fbfbfc] px-3.5 py-2.5">
                          <span>Wait for my approval before export</span>
                          <input
                            type="checkbox"
                            checked={waitApprove}
                            onChange={(e) => setWaitApprove(e.target.checked)}
                            className="sr-only"
                          />
                          <span
                            className={`h-5 w-9 rounded-full p-0.5 transition ${
                              waitApprove ? "bg-[#0876ed]" : "bg-slate-300"
                            }`}
                          >
                            <span
                              className={`block h-4 w-4 rounded-full bg-white transition-transform ${
                                waitApprove ? "translate-x-4" : "translate-x-0"
                              }`}
                            />
                          </span>
                        </label>

                        <div className="flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-teal-800">
                          <CheckCircle2 className="h-4 w-4 text-teal-600" />
                          <span>Approved by you — export &amp; share unlocked</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {active === 2 && (
                    <div className="mt-5 space-y-2.5">
                      {[
                        {
                          day: "Step 1",
                          title: "Initial request analyzed",
                          sub: "Launch on 15 Jan confirmed",
                          badge: "Confirmed",
                          cls: "bg-[var(--cat-confirmed)] text-[var(--cat-confirmed-ink)]",
                        },
                        {
                          day: "Step 2",
                          title: "P1 Goal question sent",
                          sub: "Clarifies pages, features, timeline",
                          badge: "Ranked",
                          cls: "bg-[#EEEFFF] text-[#191B23]",
                        },
                        {
                          day: "Step 3",
                          title: "Reply received: 'Need it by 1 Jan'",
                          sub: "Contradiction flagged with both quotes",
                          badge: "Conflict",
                          cls: "bg-[var(--cat-missing)] text-[var(--cat-missing-ink)]",
                        },
                        {
                          day: "Step 4",
                          title: "Resolution chosen & brief exported",
                          sub: "Markdown, print PDF & zero-DB link",
                          badge: "Approved",
                          cls: "bg-[var(--cat-confirmed)] text-[var(--cat-confirmed-ink)]",
                        },
                      ].map((row, idx) => (
                        <motion.div
                          key={row.day}
                          initial={{ opacity: 0, x: -12 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ duration: 0.3, delay: idx * 0.08 }}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] px-3.5 py-2.5"
                        >
                          <div className="flex items-center gap-3">
                            <span className="w-12 text-[11px] font-bold text-[#434655]">{row.day}</span>
                            <div>
                              <div className="text-xs font-bold text-[#191B23]">{row.title}</div>
                              <div className="text-[11px] text-[#434655]">{row.sub}</div>
                            </div>
                          </div>
                          <span className={`inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-[11px] font-semibold ${row.cls}`}>
                            {row.badge}
                          </span>
                        </motion.div>
                      ))}
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
