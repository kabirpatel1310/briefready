import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useScroll, useSpring, useTransform } from "framer-motion";
import {
  ArrowLeftRight,
  ArrowRight,
  BadgeCheck,
  Check,
  HelpCircle,
  ListChecks,
  Share,
} from "lucide-react";
import { getScrollBehavior } from "../utils/scroll";
import logoUrl from "../assets/briefready.svg";

const PERSONAS = [
  {
    key: "freelancers",
    label: "Solo freelancers",
    tagline: "Stop scoping off memory and vague chat threads.",
    bullets: ["Exact evidence highlights", "Instant missing-info list", "Ranked P1–P10 questions"],
    foot: "Best for independent web & app devs",
  },
  {
    key: "studios",
    label: "Web & App studios",
    tagline: "Standardize intake before estimation and sprint planning.",
    bullets: ["Consistent project brief", "Contradiction tracking", "Missing decisions flagged"],
    foot: "Best for growing product studios",
  },
  {
    key: "designers",
    label: "Designers",
    tagline: "Pin down 'modern', 'clean', and deliverables before Figma.",
    bullets: ["Vague style term alerts", "Missing decisions flagged", "Markdown and PDF export"],
    foot: "Best for UI/UX & brand designers",
  },
  {
    key: "agencies",
    label: "Agencies",
    tagline: "Keep account managers and engineers aligned on exclusions.",
    bullets: ["Explicit out-of-scope list", "Approval gate before share", "Read-only client links"],
    foot: "Best for agencies handling multiple clients",
  },
];

const COMPARISON_ROWS = [
  {
    topic: "Finding scope",
    withApp: "Quote-backed list in 3s",
    withoutApp: "Hours of manual reading",
    Icon: BadgeCheck,
    iconColor: "text-[#60A5FA]",
  },
  {
    topic: "Hedged wording",
    withApp: "'Maybe' marked Unclear",
    withoutApp: "Treated as confirmed scope",
    Icon: HelpCircle,
    iconColor: "text-[#FCD34D]",
  },
  {
    topic: "Client follow-up",
    withApp: "Prioritized questions",
    withoutApp: "Scattered messages",
    Icon: ListChecks,
    iconColor: "text-[#60A5FA]",
  },
  {
    topic: "Reply tracking",
    withApp: "Side-by-side conflicts",
    withoutApp: "Buried in WhatsApp threads",
    Icon: ArrowLeftRight,
    iconColor: "text-[#60A5FA]",
  },
  {
    topic: "Brief handoff",
    withApp: "Markdown, PDF & share link",
    withoutApp: "Manual copy-paste docs",
    Icon: Share,
    iconColor: "text-[#6EE7B7]",
  },
];

export default function PersonaAndComparison() {
  const [activePersona, setActivePersona] = useState(0);
  const [sliderPos, setSliderPos] = useState(50);
  const [dragging, setDragging] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  const [replyResolved, setReplyResolved] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const animTimerRef = useRef(null);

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

  function setSplitMode(targetPct) {
    if (animTimerRef.current) clearTimeout(animTimerRef.current);
    setIsAnimating(true);
    setSliderPos(targetPct);
    animTimerRef.current = setTimeout(() => {
      setIsAnimating(false);
    }, 340);
  }

  function handleSliderKeyDown(e) {
    const step = e.shiftKey ? 10 : 5;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setIsAnimating(false);
      setSliderPos((prev) => Math.max(0, prev - step));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setIsAnimating(false);
      setSliderPos((prev) => Math.min(100, prev + step));
    } else if (e.key === "Home") {
      e.preventDefault();
      setSplitMode(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setSplitMode(100);
    }
  }

  useEffect(() => {
    return () => {
      if (animTimerRef.current) clearTimeout(animTimerRef.current);
    };
  }, []);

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
    <section id="teams" className="no-print scroll-mt-[94px] overflow-hidden space-y-14 px-4 py-12 sm:px-6 md:space-y-16 md:py-16">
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
                window.scrollTo({ top: 0, behavior: getScrollBehavior() });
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
                <span className="font-bold text-[#191B23]">Claims verified</span>
                <span
                  style={{ backgroundColor: "var(--cat-confirmed)", color: "var(--cat-confirmed-ink)" }}
                  className="inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold"
                >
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
                    className="flex items-center justify-between rounded-xl bg-[#F7F9FC] px-3 py-2"
                  >
                    <span className="font-semibold text-[#191B23]">{r.label}</span>
                    <span
                      style={{ backgroundColor: "var(--cat-confirmed)", color: "var(--cat-confirmed-ink)" }}
                      className="inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold"
                    >
                      {r.score}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="instantly-shadow rounded-2xl border border-[#E1E2ED] bg-white p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#191B23]">Reply received</span>
                <span
                  style={{ backgroundColor: "var(--cat-missing)", color: "var(--cat-missing-ink)" }}
                  className="inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold"
                >
                  Conflict check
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

      {/* Teams Persona Selector — exact U26 match to target screenshot */}
      <div className="teams-section -mx-4 bg-[#F7F9FC] px-4 py-12 sm:-mx-6 sm:px-6">
        <div className="mx-auto max-w-[1088px]">
          <div className="text-center">
            <span className="inline-flex items-center rounded-full border border-[#E1E2ED] bg-white px-4 py-1 text-[14px] font-normal text-[#191B23]">
              Built for the people who deliver
            </span>
            <h2 className="teams-heading mx-auto mt-5 max-w-[540px] text-[36px] leading-[1.1] tracking-[-0.02em] text-[#191B23] sm:text-[56px]">
              One brief tool.{" "}
              <span className="text-[#2563EB]">Every freelance team.</span>
            </h2>

            <div
              role="tablist"
              aria-label="Freelance team personas"
              className="mt-7 inline-flex w-auto flex-wrap justify-center gap-0.5 rounded-full border border-[#E1E2ED] bg-white p-[4px]"
            >
              {PERSONAS.map((p, idx) => {
                const isSelected = activePersona === idx;
                return (
                  <button
                    key={p.key}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActivePersona(idx)}
                    className={`cursor-pointer rounded-full px-4 py-2 text-[15px] font-medium leading-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] ${
                      isSelected
                        ? "bg-[#111318] text-white"
                        : "text-[#434655] hover:text-[#191B23]"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 items-stretch gap-6 md:grid-cols-2 lg:grid-cols-4">
            {PERSONAS.map((p, idx) => {
              const isSelected = idx === activePersona;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setActivePersona(idx)}
                  style={
                    isSelected
                      ? {
                          transform: "translateY(-4px)",
                          boxShadow: "0 12px 24px -12px rgba(15, 23, 42, 0.25)",
                        }
                      : {
                          boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)",
                        }
                  }
                  className={`flex h-full cursor-pointer flex-col justify-between rounded-[24px] p-6 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] ${
                    isSelected
                      ? "royal-select-card text-white"
                      : "border border-[#E1E2ED] bg-white text-[#191B23]"
                  }`}
                >
                  <div>
                    <div
                      className={`text-[24px] font-semibold leading-tight tracking-[-0.01em] ${
                        isSelected ? "text-white" : "text-[#191B23]"
                      }`}
                    >
                      {p.label}
                    </div>
                    <p
                      className={`mt-2 text-[15px] font-normal leading-[1.5] ${
                        isSelected ? "text-white" : "text-[#434655]"
                      }`}
                    >
                      {p.tagline}
                    </p>
                    <ul className="mt-6 flex flex-col gap-3">
                      {p.bullets.map((b) => (
                        <li
                          key={b}
                          style={
                            isSelected
                              ? {
                                  backgroundColor: "rgba(255, 255, 255, 0.14)",
                                  border: "1px solid rgba(255, 255, 255, 0.28)",
                                }
                              : undefined
                          }
                          className={`flex min-h-[40px] items-center gap-2 rounded-full px-3 py-2 text-[12.5px] font-medium leading-tight ${
                            isSelected
                              ? "text-white"
                              : "bg-[#EEEFFF] text-[#191B23]"
                          }`}
                        >
                          <Check
                            className={`h-3.5 w-3.5 shrink-0 ${
                              isSelected ? "text-white" : "text-[#2563EB]"
                            }`}
                            aria-hidden="true"
                          />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div
                    style={
                      isSelected
                        ? { borderTop: "1px solid rgba(255, 255, 255, 0.25)" }
                        : { borderTop: "1px solid #E1E2ED" }
                    }
                    className={`mt-6 text-balance pt-6 text-[14px] font-normal leading-[1.5] ${
                      isSelected ? "text-white" : "text-[#434655]"
                    }`}
                  >
                    {p.foot}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Interactive Before / After Wipe Slider (0% to 100%) — Stitch redesign */}
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="inline-flex items-center rounded-full border border-[#C3C6D7]/70 bg-white px-4 py-1 text-xs font-semibold text-[#434655] shadow-2xs">
            Before and after
          </span>
          <h2 className="text-3xl font-extrabold tracking-tight text-[#191B23] sm:text-5xl">
            Less guessing.{" "}
            <span className="text-[#2563EB]">More shipping.</span>
          </h2>

          <div
            role="tablist"
            aria-label="Comparison view mode"
            className="mt-1 inline-flex flex-wrap items-center justify-center gap-1 rounded-full border border-[#C3C6D7]/70 bg-white p-1.5 text-xs font-semibold shadow-sm"
          >
            <button
              type="button"
              role="tab"
              aria-selected={sliderPos >= 80}
              onClick={() => setSplitMode(100)}
              className={`cursor-pointer rounded-full px-4 py-1.5 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] ${
                sliderPos >= 80
                  ? "bg-[#0B0D12] text-white shadow-xs"
                  : "text-[#434655] hover:text-[#191B23]"
              }`}
            >
              With BriefReady
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sliderPos > 20 && sliderPos < 80}
              onClick={() => setSplitMode(50)}
              className={`cursor-pointer rounded-full px-4 py-1.5 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] ${
                sliderPos > 20 && sliderPos < 80
                  ? "bg-[#0B0D12] text-white shadow-xs"
                  : "text-[#434655] hover:text-[#191B23]"
              }`}
            >
              Split compare
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sliderPos <= 20}
              onClick={() => setSplitMode(0)}
              className={`cursor-pointer rounded-full px-4 py-1.5 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] ${
                sliderPos <= 20
                  ? "bg-[#0B0D12] text-white shadow-xs"
                  : "text-[#434655] hover:text-[#191B23]"
              }`}
            >
              Without BriefReady
            </button>
          </div>
        </div>

        {/* Interactive wipe card (desktop, tablet & touch mobile — 0% to 100%) */}
        <div
          ref={sliderBoxRef}
          style={{ "--split": `${sliderPos}%` }}
          onPointerDown={(e) => {
            setIsAnimating(false);
            setDragging(true);
            updateSliderFromClientX(e.clientX);
          }}
          className="relative mt-7 cursor-ew-resize select-none overflow-hidden rounded-[24px] border border-[#C3C6D7]/60 bg-[#EDEDF9] shadow-[0_18px_48px_rgba(4,57,94,0.12)] touch-none"
        >
          {/* UNDERLAY (RIGHT): Without BriefReady (Before) */}
          <div className="flex w-full flex-col gap-3 bg-[#EDEDF9] p-4 sm:gap-4 sm:p-8">
            <div className="flex items-center justify-between gap-2 pb-1">
              <span
                aria-hidden="true"
                className="pointer-events-none inline-flex items-center rounded-full px-3 py-1 text-[11px] font-semibold opacity-0 sm:text-xs"
              >
                With BriefReady (After)
              </span>
              <span className="inline-flex items-center rounded-full border border-[#C3C6D7]/70 bg-[#E7E7F3] px-3 py-1 text-[11px] font-semibold text-[#434655] sm:px-3.5 sm:text-xs">
                Without BriefReady (Before)
              </span>
            </div>

            <div className="flex flex-col">
              {COMPARISON_ROWS.map((r, idx) => (
                <div
                  key={`before-${r.topic}`}
                  className={`grid grid-cols-12 items-center gap-2 py-3.5 text-xs sm:gap-4 sm:py-4 sm:text-sm ${
                    idx < COMPARISON_ROWS.length - 1
                      ? "border-b border-[#C3C6D7]/55"
                      : ""
                  }`}
                >
                  <div className="col-span-6 flex items-center gap-2 pr-2 sm:col-span-7 sm:gap-4 sm:pr-4">
                    <span className="w-24 shrink-0 font-bold text-[#434655]/75 sm:w-32">
                      {r.topic}
                    </span>
                    <span
                      aria-hidden="true"
                      className="pointer-events-none hidden opacity-0 md:inline"
                    >
                      {r.withApp}
                    </span>
                  </div>
                  <span className="col-span-6 text-right font-medium text-[#434655] sm:col-span-5">
                    {r.withoutApp}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* OVERLAY (LEFT): With BriefReady (After) — Deep Ocean-to-Cobalt Gradient */}
          <div
            className={`compare-after-layer stitch-blue-banner pointer-events-none absolute inset-0 flex flex-col gap-3 p-4 text-white sm:gap-4 sm:p-8 ${
              isAnimating ? "is-animating" : ""
            }`}
          >
            <div
              aria-hidden="true"
              className="stitch-orb-a pointer-events-none absolute -left-12 -top-12 h-64 w-64 rounded-full bg-[#60A5FA]/40 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="stitch-orb-b pointer-events-none absolute -bottom-14 right-1/3 h-72 w-72 rounded-full bg-[#3B82F6]/35 blur-3xl"
            />

            <div className="relative z-10 flex items-center justify-between gap-2 pb-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#2563EB] shadow-sm sm:gap-2 sm:px-3.5 sm:text-xs">
                <img
                  src={logoUrl}
                  alt=""
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 object-contain"
                />
                <span>With BriefReady (After)</span>
              </span>
              <span
                aria-hidden="true"
                className="pointer-events-none inline-flex items-center rounded-full px-3 py-1 text-[11px] font-semibold opacity-0 sm:text-xs"
              >
                Without BriefReady (Before)
              </span>
            </div>

            <div className="relative z-10 flex flex-col">
              {COMPARISON_ROWS.map((r, idx) => {
                const RowIcon = r.Icon;
                return (
                  <div
                    key={`after-${r.topic}`}
                    className={`grid grid-cols-12 items-center gap-2 py-3.5 text-xs sm:gap-4 sm:py-4 sm:text-sm ${
                      idx < COMPARISON_ROWS.length - 1
                        ? "border-b border-white/20"
                        : ""
                    }`}
                  >
                    <div className="col-span-12 flex items-center gap-2 pr-2 sm:col-span-7 sm:gap-4 sm:pr-4">
                      <span className="w-24 shrink-0 font-bold text-white sm:w-32">
                        {r.topic}
                      </span>
                      <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-white">
                        <RowIcon
                          className={`h-4 w-4 shrink-0 ${r.iconColor}`}
                          aria-hidden="true"
                        />
                        <span className="truncate sm:whitespace-normal">{r.withApp}</span>
                      </span>
                    </div>
                    <span
                      aria-hidden="true"
                      className="pointer-events-none hidden opacity-0 sm:col-span-5 sm:inline"
                    >
                      {r.withoutApp}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Draggable Vertical Divider & Handle */}
          <div
            role="slider"
            tabIndex={0}
            aria-label="Comparison split position"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={sliderPos}
            onKeyDown={handleSliderKeyDown}
            style={{ left: "var(--split, 50%)" }}
            className={`compare-divider group absolute inset-y-0 z-20 flex w-8 -translate-x-1/2 cursor-ew-resize items-center justify-center focus-visible:outline-none ${
              isAnimating ? "is-animating" : ""
            }`}
          >
            <span
              aria-hidden="true"
              className="absolute inset-y-0 w-0.5 bg-[#2563EB] shadow-sm"
            />
            <span className="relative inline-flex items-center justify-center">
              <span
                aria-hidden="true"
                className="compare-handle-ring pointer-events-none absolute h-12 w-12 rounded-full bg-[#2563EB]/40"
              />
              <span className="relative inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#2563EB] text-white shadow-lg ring-4 ring-white transition-transform duration-150 group-hover:scale-110 group-focus-visible:ring-[#0B0D12]">
                <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </span>
          </div>
        </div>

        <p className="mt-3.5 text-center text-xs text-[#434655] sm:text-[13px]">
          Drag the blue handle freely from left to right (0%&ndash;100%) or use the buttons above.
        </p>
      </div>
    </section>
  );
}
