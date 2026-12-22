import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useScroll, useSpring, useTransform } from "framer-motion";
import { ArrowRight, Check, MoveHorizontal } from "lucide-react";

const PERSONAS = [
  {
    key: "freelancers",
    label: "Solo freelancers",
    enterX: -48,
    tagline: "Stop scoping off memory and vague chat threads.",
    bullets: ["Exact evidence highlights", "Instant missing-info list", "Ranked P1–P6 questions"],
    foot: "Best for independent web & app devs",
  },
  {
    key: "studios",
    label: "Web & App studios",
    enterX: -20,
    tagline: "Standardize intake before estimation and sprint planning.",
    bullets: ["Consistent project brief", "Contradiction tracking", "Saved brief history"],
    foot: "Best for growing product studios",
  },
  {
    key: "designers",
    label: "Designers",
    enterX: 20,
    tagline: "Pin down 'modern', 'clean', and deliverables before Figma.",
    bullets: ["Vague style term alerts", "Deliverables checklist", "Client-ready PDF export"],
    foot: "Best for UI/UX & brand designers",
  },
  {
    key: "agencies",
    label: "Agencies",
    enterX: 48,
    tagline: "Keep account managers and engineers aligned on exclusions.",
    bullets: ["Explicit out-of-scope list", "Approval gate before share", "Read-only client links"],
    foot: "Best for agencies handling multiple clients",
  },
];

const COMPARISON_ROWS = [
  { topic: "Finding scope", withApp: "Quote-backed list in 3s", withoutApp: "Hours of manual reading" },
  { topic: "Hedged wording", withApp: "'Maybe' marked Unclear", withoutApp: "Treated as confirmed scope" },
  { topic: "Client follow-up", withApp: "Prioritized questions", withoutApp: "Scattered messages" },
  { topic: "Reply tracking", withApp: "Side-by-side conflicts", withoutApp: "Buried in WhatsApp threads" },
  { topic: "Brief handoff", withApp: "Markdown, PDF & share link", withoutApp: "Manual copy-paste docs" },
];

export default function PersonaAndComparison() {
  const [activePersona, setActivePersona] = useState(0);
  const [sliderPos, setSliderPos] = useState(55);
  const [dragging, setDragging] = useState(false);
  const [replyResolved, setReplyResolved] = useState(false);
  const [activeStep, setActiveStep] = useState(0);

  const splitRef = useRef(null);
  const timelineRef = useRef(null);
  const sliderBoxRef = useRef(null);

  const { scrollYProgress: splitProgress } = useScroll({
    target: splitRef,
    offset: ["start end", "center center"],
  });
  const cardRightX = useTransform(splitProgress, [0, 1], [70, 0]);
  const cardLeftX = useTransform(splitProgress, [0, 1], [-55, 0]);

  useMotionValueEvent(splitProgress, "change", (v) => {
    setReplyResolved(v >= 0.55);
  });

  const { scrollYProgress: timelineProgress } = useScroll({
    target: timelineRef,
    offset: ["start 95%", "end -15%"],
  });
  const smoothTimeline = useSpring(timelineProgress, {
    stiffness: 20,
    damping: 18,
    mass: 2.0,
  });
  const lineWidth = useTransform(smoothTimeline, [0.08, 0.94], ["0%", "100%"]);

  useMotionValueEvent(smoothTimeline, "change", (v) => {
    if (v < 0.28) setActiveStep(0);
    else if (v < 0.54) setActiveStep(1);
    else if (v < 0.8) setActiveStep(2);
    else setActiveStep(3);
  });

  function updateSliderFromClientX(clientX) {
    const el = sliderBoxRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSliderPos(Math.round(Math.min(100, Math.max(0, pct))));
  }

  // Global pointer tracking while dragging so user can move smoothly all the way to 0% or 100%
  useEffect(() => {
    if (!dragging) return;
    const onMove = (e) => updateSliderFromClientX(e.clientX);
    const onUp = () => setDragging(false);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [dragging]);

  return (
    <section id="teams" className="no-print scroll-mt-[94px] overflow-hidden space-y-20 px-4 pb-14 pt-0 sm:px-6 md:pb-16 md:pt-0">
      {/* 2-Column split with cards gliding from left & right */}
      <div ref={splitRef} className="mx-auto max-w-6xl space-y-12">
        <div className="text-center">
          <span data-section-pill className="inline-flex items-center gap-1.5 rounded-full border border-[#0f0f0f]/10 bg-white px-3.5 py-1 text-xs font-semibold text-[#6d727e] shadow-2xs">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0876ed]" />
            Only on BriefReady
          </span>
          <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-[#0a0a0a] sm:text-5xl">
            Describe the request.
            <br />
            <span className="text-[#0876ed]">Wake up to clarity.</span>
          </h2>
        </div>

        <div className="grid items-center gap-8 md:grid-cols-12">
          <motion.div style={{ x: cardLeftX }} className="space-y-4 md:col-span-5">
            <ul className="space-y-2.5 text-sm text-[#0a0a0a]">
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0876ed]" />
                <span>Every confirmed item carries a verbatim source quote</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0876ed]" />
                <span>Hedges stay Unclear; exclusions stay Excluded</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0876ed]" />
                <span>Client replies diff automatically against earlier promises</span>
              </li>
            </ul>
            <a
              href="#client-request-input"
              onClick={(e) => {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: "smooth" });
                setTimeout(() => document.getElementById("client-request-input")?.focus(), 400);
              }}
              className="instantly-liquid-btn inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold shadow-sm"
            >
              <span className="button-fill" aria-hidden="true" />
              <span className="btn-label inline-flex items-center gap-2">
                <span>Try BriefReady now</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </a>
          </motion.div>

          <motion.div style={{ x: cardRightX }} className="space-y-4 md:col-span-7">
            <div className="instantly-shadow rounded-2xl border border-[#0f0f0f]/8 bg-white p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#0a0a0a]">Claims verified</span>
                <span className="rounded-full bg-[#e6f3ff] px-2.5 py-0.5 font-bold text-[#0876ed]">
                  Confirmed
                </span>
              </div>
              <div className="mt-3 space-y-2 text-xs">
                {[
                  { label: "3-page website", score: "Confirmed" },
                  { label: "Contact form", score: "Confirmed" },
                  { label: "Budget ₹20,000", score: "Confirmed" },
                ].map((r) => (
                  <div
                    key={r.label}
                    className="flex items-center justify-between rounded-xl bg-[#fbfbfc] px-3 py-2"
                  >
                    <span className="font-semibold text-[#0a0a0a]">{r.label}</span>
                    <span className="font-extrabold text-[#0876ed]">{r.score}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="instantly-shadow rounded-2xl border border-[#0f0f0f]/8 bg-white p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#0a0a0a]">Reply received</span>
                <span className="rounded-full bg-[#e6f3ff] px-2.5 py-0.5 text-[11px] font-bold text-[#0876ed]">
                  Contradiction check
                </span>
              </div>
              <div className="mt-2.5 min-h-[42px]">
                <AnimatePresence mode="wait">
                  {!replyResolved ? (
                    <motion.div
                      key="typing"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="flex items-center gap-1.5 py-2"
                    >
                      <span className="h-2 w-2 rounded-full bg-[#0876ed] animate-bounce" />
                      <span className="h-2 w-2 rounded-full bg-[#4580f7] animate-bounce [animation-delay:120ms]" />
                      <span className="h-2 w-2 rounded-full bg-slate-300 animate-bounce [animation-delay:240ms]" />
                      <span className="ml-2 text-xs text-[#6d727e]">Checking client reply...</span>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="resolved"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                    >
                      <div className="text-sm font-bold text-[#0a0a0a]">
                        &ldquo;Actually we need it by 1 Jan.&rdquo;
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-rose-700">
                        Conflict flagged: 15 Jan vs 1 Jan. Ready for your resolution.
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* 4-step animated timeline */}
      <div ref={timelineRef} className="mx-auto max-w-5xl text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0f0f0f]/10 bg-white px-3.5 py-1 text-xs font-semibold text-[#6d727e] shadow-2xs">
          <span className="h-1.5 w-1.5 rounded-full bg-[#0876ed]" />
          The part that saves scope
        </span>
        <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-[#0a0a0a] sm:text-5xl">
          Follow up with precision,{" "}
          <span className="text-[#0876ed]">every time.</span>
        </h2>

        <div className="relative mt-10 grid gap-6 text-left sm:grid-cols-4">
          <div
            aria-hidden="true"
            className="absolute left-8 right-8 top-4 hidden h-0.5 bg-slate-200 sm:block"
          >
            <motion.div
              style={{ width: lineWidth }}
              className="h-full bg-gradient-to-r from-[#0876ed] to-[#32c5f9]"
            />
          </div>
          {[
            { step: "Step 1", title: "Paste request", desc: "Raw email or WhatsApp text" },
            { step: "Step 2", title: "Inspect evidence", desc: "Quotes highlighted in context" },
            { step: "Step 3", title: "Reply received", desc: "Contradictions flagged instantly" },
            { step: "Step 4", title: "Brief approved", desc: "Export & share in one click" },
          ].map((item, idx) => {
            const isCurrent = idx === activeStep;
            const isDone = idx < activeStep;
            return (
              <div
                key={item.step}
                className="relative flex flex-col items-start sm:items-center sm:text-center"
              >
                <motion.div
                  animate={{ scale: isCurrent ? 1.14 : 1 }}
                  transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                  className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-bold transition-colors duration-700 ${
                    isCurrent
                      ? "border-[#0876ed] bg-[#0876ed] text-white shadow-[0_0_0_6px_rgba(8,118,237,0.2)]"
                      : isDone
                        ? "border-[#0876ed] bg-[#e6f3ff] text-[#0876ed]"
                        : "border-slate-300 bg-white text-[#6d727e]"
                  }`}
                >
                  {idx + 1}
                </motion.div>
                <div className="mt-3 text-[11px] font-bold uppercase tracking-wide text-[#6d727e]/80">
                  {item.step}
                </div>
                <div
                  className={`mt-0.5 text-sm font-extrabold transition-colors duration-700 ${
                    isCurrent ? "text-[#0876ed]" : "text-[#0a0a0a]"
                  }`}
                >
                  {item.title}
                </div>
                <div className="mt-0.5 text-xs text-[#6d727e]">{item.desc}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Persona Selector — Solo freelancers pre-selected by default until user clicks */}
      <div className="mx-auto max-w-6xl">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0f0f0f]/10 bg-white px-3.5 py-1 text-xs font-semibold text-[#6d727e] shadow-2xs">
            Built for the people who deliver
          </span>
          <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-[#0a0a0a] sm:text-5xl">
            One brief tool.{" "}
            <span className="text-[#0876ed]">Every freelance team.</span>
          </h2>

          <div className="mt-6 inline-flex flex-wrap justify-center gap-1.5 rounded-full border border-[#0f0f0f]/10 bg-white p-1.5 shadow-2xs">
            {PERSONAS.map((p, idx) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setActivePersona(idx)}
                className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                  activePersona === idx
                    ? "bg-slate-950 text-white shadow-sm"
                    : "text-[#6d727e] hover:text-[#0a0a0a]"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-10 grid gap-4 md:grid-cols-4">
          {PERSONAS.map((p, idx) => {
            const isSelected = idx === activePersona;
            return (
              <motion.button
                key={p.key}
                type="button"
                onClick={() => setActivePersona(idx)}
                initial={{ opacity: 0, x: p.enterX }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                animate={{
                  scale: isSelected ? 1.05 : 0.97,
                  y: isSelected ? -8 : 0,
                }}
                transition={{ type: "spring", stiffness: 220, damping: 22 }}
                className={`flex flex-col justify-between rounded-3xl p-5 text-left transition-colors ${
                  isSelected
                    ? "bg-gradient-to-br from-[#0876ed] via-[#1179fc] to-[#2a88e2] text-white shadow-[0_28px_65px_rgba(8,118,237,0.36)]"
                    : "instantly-shadow border border-[#0f0f0f]/8 bg-white text-[#0a0a0a] opacity-80 hover:opacity-100"
                }`}
              >
                <div>
                  <div className="text-lg font-extrabold">{p.label}</div>
                  <p className={`mt-1 text-xs leading-relaxed ${isSelected ? "text-white/85" : "text-[#6d727e]"}`}>
                    {p.tagline}
                  </p>
                  <ul className="mt-4 space-y-2 text-xs">
                    {p.bullets.map((b) => (
                      <li
                        key={b}
                        className={`flex items-center gap-2 rounded-xl px-2.5 py-2 font-semibold ${
                          isSelected ? "bg-white/15 text-white" : "bg-[#fbfbfc] text-[#0a0a0a]"
                        }`}
                      >
                        <Check className={`h-3.5 w-3.5 shrink-0 ${isSelected ? "text-white" : "text-[#0876ed]"}`} />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className={`mt-4 border-t pt-3 text-[11px] font-medium ${isSelected ? "border-white/20 text-white/80" : "border-[#0f0f0f]/8 text-[#6d727e]"}`}>
                  {p.foot}
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Crystal-Clear Non-Merging Before / After Wipe Slider (0% to 100%) */}
      <div className="mx-auto max-w-5xl">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0f0f0f]/10 bg-white px-3.5 py-1 text-xs font-semibold text-[#6d727e] shadow-2xs">
            Before and after
          </span>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0a0a0a] sm:text-5xl">
            Less guessing.{" "}
            <span className="text-[#0876ed]">More shipping.</span>
          </h2>

          <div className="mt-5 inline-flex items-center gap-1 rounded-full border border-[#0f0f0f]/10 bg-white p-1 text-xs font-bold shadow-2xs">
            <button
              type="button"
              onClick={() => setSliderPos(100)}
              className={`rounded-full px-3.5 py-1 transition ${
                sliderPos >= 80 ? "bg-[#0876ed] text-white" : "text-[#6d727e] hover:text-[#0a0a0a]"
              }`}
            >
              With BriefReady
            </button>
            <button
              type="button"
              onClick={() => setSliderPos(55)}
              className={`rounded-full px-3.5 py-1 transition ${
                sliderPos > 20 && sliderPos < 80
                  ? "bg-slate-950 text-white"
                  : "text-[#6d727e] hover:text-[#0a0a0a]"
              }`}
            >
              Split compare
            </button>
            <button
              type="button"
              onClick={() => setSliderPos(0)}
              className={`rounded-full px-3.5 py-1 transition ${
                sliderPos <= 20 ? "bg-slate-700 text-white" : "text-[#6d727e] hover:text-[#0a0a0a]"
              }`}
            >
              Without BriefReady
            </button>
          </div>
        </div>

        {/* Desktop interactive wipe card (0% -> 100%) */}
        <div
          ref={sliderBoxRef}
          onPointerDown={(e) => {
            setDragging(true);
            updateSliderFromClientX(e.clientX);
          }}
          className="instantly-shadow relative mt-6 hidden cursor-ew-resize select-none overflow-hidden rounded-3xl border border-[#0f0f0f]/10 bg-white touch-none md:block"
        >
          {/* RIGHT LAYER: Without BriefReady (strictly visible from sliderPos% to 100%) */}
          <div
            className="bg-slate-100 p-7"
            style={{ clipPath: `inset(0 0 0 ${sliderPos}%)` }}
          >
            <div className="flex h-10 items-center justify-between border-b border-slate-200 pb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Manual workflow
              </span>
              <span className="rounded-full bg-slate-200 px-3 py-0.5 text-xs font-extrabold text-slate-700">
                Without BriefReady (Before)
              </span>
            </div>
            <div className="divide-y divide-slate-200/80">
              {COMPARISON_ROWS.map((r) => (
                <div
                  key={`before-${r.topic}`}
                  className="grid h-14 grid-cols-12 items-center gap-4 text-sm"
                >
                  <span className="col-span-4 font-semibold text-slate-500">{r.topic}</span>
                  <span className="col-span-8 text-right font-semibold text-slate-500">
                    {r.withoutApp}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* LEFT LAYER: With BriefReady (strictly visible from 0% to sliderPos%) */}
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white via-[#e6f3ff]/45 to-white p-7"
            style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
          >
            <div className="flex h-10 items-center justify-between border-b border-[#4580f7]/20 pb-3">
              <span className="rounded-full bg-[#0876ed] px-3 py-0.5 text-xs font-extrabold text-white">
                With BriefReady (After)
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#0876ed]">
                Evidence-backed
              </span>
            </div>
            <div className="divide-y divide-[#4580f7]/15">
              {COMPARISON_ROWS.map((r) => (
                <div
                  key={`after-${r.topic}`}
                  className="grid h-14 grid-cols-12 items-center gap-4 text-sm"
                >
                  <span className="col-span-3 font-bold text-[#0a0a0a]">{r.topic}</span>
                  <span className="col-span-5 font-bold text-[#0876ed]">{r.withApp}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Vertical Drag Divider */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 top-0 z-10 w-0.5 bg-[#0876ed] shadow-[0_0_20px_rgba(8,118,237,0.85)]"
            style={{ left: `${sliderPos}%` }}
          >
            <div className="absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#0876ed] text-white shadow-xl ring-4 ring-white">
              <MoveHorizontal className="h-4 w-4" />
            </div>
          </div>
        </div>

        {/* Mobile clean stacked fallback */}
        <div className="mt-6 grid gap-3 md:hidden">
          {COMPARISON_ROWS.map((r) => (
            <div
              key={`mob-${r.topic}`}
              className="rounded-2xl border border-[#0f0f0f]/10 bg-white p-4 text-xs shadow-2xs"
            >
              <div className="font-bold text-[#0a0a0a]">{r.topic}</div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="font-bold text-[#0876ed]">With: {r.withApp}</span>
                <span className="text-[#6d727e]">Without: {r.withoutApp}</span>
              </div>
            </div>
          ))}
        </div>

        <p className="mt-2.5 hidden text-center text-xs text-[#6d727e] md:block">
          Drag the blue handle freely from left to right (0%–100%) or use the buttons above.
        </p>
      </div>
    </section>
  );
}
