import { useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useScroll, useTransform } from "framer-motion";
import { CheckCircle2, FileSearch, GitCompareArrows, RefreshCw, ShieldCheck } from "lucide-react";

const STEPS = [
  {
    num: "01",
    title: "Tell BriefReady what the client sent",
    desc: "Paste any email or chat thread. Every claim is matched character-for-character back to the original text.",
    badge: "Claims grounded",
    header: "Evidence extraction",
  },
  {
    num: "02",
    title: "Review the brief & ranked questions",
    desc: "Confirmed facts fill the brief; missing decisions stay 'To be confirmed'. Nothing exports until you approve.",
    badge: "Approval required",
    header: "Brief & approval gate",
  },
  {
    num: "03",
    title: "Catch contradictions and export",
    desc: "Paste client replies to compare old vs. new quotes side-by-side, then export Markdown, PDF, or share link.",
    badge: "Zero storage",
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
      className="no-print relative mx-auto max-w-6xl scroll-mt-[94px] px-4 pb-14 pt-0 sm:px-6 md:h-[265vh] md:pb-16 md:pt-0"
    >
      <div className="section-aura flex flex-col justify-start pb-2 pt-0 md:sticky md:top-[94px]">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.55 }}
          className="text-center"
        >
          <span data-section-pill className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-white px-3.5 py-1 text-xs font-semibold text-blue-700 shadow-2xs">
            <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />
            How it works
          </span>
          <h2
            id="how-it-works-heading"
            className="mt-3 scroll-mt-[84px] text-3xl font-extrabold tracking-tight text-slate-950 sm:text-5xl sm:leading-[1.08]"
          >
            From vague message to{" "}
            <span className="inline-flex items-center gap-2 text-blue-600">
              approved brief
              <RefreshCw className="inline-block h-7 w-7 text-blue-600 sm:h-10 sm:w-10" aria-hidden="true" />
            </span>
            <br className="hidden sm:inline" /> on rails.
          </h2>
          {/* Scroll progress track indicator */}
          <div className="mx-auto mt-4 hidden h-1 w-44 overflow-hidden rounded-full bg-slate-200 md:block">
            <motion.div style={{ width: progressWidth }} className="h-full rounded-full bg-blue-600" />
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
                  className={`relative w-full overflow-hidden rounded-2xl border p-4 text-left transition-all duration-300 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                    isActive
                      ? "border-blue-300 bg-white shadow-[0_14px_36px_rgba(37,99,235,0.12)]"
                      : "border-transparent bg-transparent hover:border-slate-200 hover:bg-white/70"
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <span
                      className={`mt-0.5 text-lg font-extrabold tracking-tight transition-colors ${
                        isActive ? "text-blue-600" : "text-slate-300"
                      }`}
                    >
                      {step.num}
                    </span>
                    <div className="flex-1">
                      <div
                        className={`text-sm font-bold sm:text-base ${
                          isActive ? "text-slate-950" : "text-slate-500"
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
                            className="mt-1.5 overflow-hidden text-xs leading-relaxed text-slate-600 sm:text-sm"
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
            <AnimatePresence mode="wait">
              <motion.div
                key={active}
                initial={{ opacity: 0, y: 18, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -18, scale: 0.97 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-[0_22px_55px_rgba(15,23,42,0.09)]"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    {active === 0 ? (
                      <FileSearch className="h-4 w-4 text-blue-600" />
                    ) : active === 1 ? (
                      <ShieldCheck className="h-4 w-4 text-blue-600" />
                    ) : (
                      <GitCompareArrows className="h-4 w-4 text-blue-600" />
                    )}
                    <span>{STEPS[active].header}</span>
                  </div>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                    {STEPS[active].badge}
                  </span>
                </div>

                {active === 0 && (
                  <div className="mt-5 space-y-4">
                    <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-100 bg-slate-50 p-3 text-xs">
                      <div>
                        <div className="text-[11px] font-semibold text-slate-400">Type</div>
                        <div className="mt-0.5 font-bold text-slate-900">Website</div>
                      </div>
                      <div>
                        <div className="text-[11px] font-semibold text-slate-400">Pages</div>
                        <div className="mt-0.5 font-bold text-slate-900">3-page</div>
                      </div>
                      <div>
                        <div className="text-[11px] font-semibold text-slate-400">Budget</div>
                        <div className="mt-0.5 font-bold text-rose-700">To be confirmed</div>
                      </div>
                    </div>

                    {[
                      { name: "Deliverable ('website')", pct: 95, val: "Confirmed" },
                      { name: "Page count ('3-page')", pct: 92, val: "Confirmed" },
                      { name: "Vague style ('modern')", pct: 68, val: "Unclear" },
                    ].map((bar, idx) => (
                      <div key={bar.name} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                          <span>{bar.name}</span>
                          <span className="text-blue-700">{bar.val}</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <motion.div
                            initial={{ width: "0%" }}
                            animate={{ width: `${bar.pct}%` }}
                            transition={{ duration: 0.7, delay: idx * 0.1, ease: [0.22, 1, 0.36, 1] }}
                            className="h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-400"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {active === 1 && (
                  <div className="mt-5 space-y-4">
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                          BR
                        </span>
                        <div>
                          <div className="text-sm font-bold text-slate-900">Website project brief</div>
                          <div className="text-xs text-slate-500">
                            Confirmed: Website, 3-page · Missing: Goal, Budget
                          </div>
                        </div>
                      </div>
                      <p className="mt-3 rounded-xl border border-slate-100 bg-white p-3 text-xs leading-relaxed text-slate-700">
                        &ldquo;Before we start design, what should visitors be able to do once this
                        3-page website is live?&rdquo;
                      </p>
                    </div>

                    <div className="space-y-2.5 text-xs font-semibold text-slate-700">
                      <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2.5">
                        <span>Send questions automatically</span>
                        <input
                          type="checkbox"
                          checked={sendAuto}
                          onChange={(e) => setSendAuto(e.target.checked)}
                          className="sr-only"
                        />
                        <span
                          className={`h-5 w-9 rounded-full p-0.5 transition ${
                            sendAuto ? "bg-blue-600" : "bg-slate-300"
                          }`}
                        >
                          <span
                            className={`block h-4 w-4 rounded-full bg-white transition-transform ${
                              sendAuto ? "translate-x-4" : "translate-x-0"
                            }`}
                          />
                        </span>
                      </label>

                      <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2.5">
                        <span>Wait for my approval before export</span>
                        <input
                          type="checkbox"
                          checked={waitApprove}
                          onChange={(e) => setWaitApprove(e.target.checked)}
                          className="sr-only"
                        />
                        <span
                          className={`h-5 w-9 rounded-full p-0.5 transition ${
                            waitApprove ? "bg-blue-600" : "bg-slate-300"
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
                        badge: "Grounded",
                        cls: "bg-teal-100 text-teal-800",
                      },
                      {
                        day: "Step 2",
                        title: "P1 Goal question sent",
                        sub: "Unblocks pages, features, timeline",
                        badge: "Ranked",
                        cls: "bg-blue-100 text-blue-800",
                      },
                      {
                        day: "Step 3",
                        title: "Reply received: 'Need it by 1 Jan'",
                        sub: "Contradiction flagged with both quotes",
                        badge: "Conflict",
                        cls: "bg-rose-100 text-rose-800",
                      },
                      {
                        day: "Step 4",
                        title: "Resolution chosen & brief exported",
                        sub: "Markdown, print PDF & zero-DB link",
                        badge: "Approved",
                        cls: "bg-teal-100 text-teal-800",
                      },
                    ].map((row, idx) => (
                      <motion.div
                        key={row.day}
                        initial={{ opacity: 0, x: -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.3, delay: idx * 0.08 }}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-12 text-[11px] font-bold text-slate-400">{row.day}</span>
                          <div>
                            <div className="text-xs font-bold text-slate-900">{row.title}</div>
                            <div className="text-[11px] text-slate-500">{row.sub}</div>
                          </div>
                        </div>
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${row.cls}`}>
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
    </section>
  );
}
