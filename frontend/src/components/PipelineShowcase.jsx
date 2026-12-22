import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { Ban, CheckCircle2, HelpCircle, MinusCircle } from "lucide-react";

const COLUMNS = [
  {
    title: "Confirmed",
    count: 3,
    dot: "bg-teal-500",
    enterX: -48,
    enterY: 0,
    cards: [
      { title: "3-page website", sub: "Quote: '3-page website'", score: "Confirmed" },
      { title: "Contact form", sub: "Quote: 'contact form'", score: "Confirmed" },
      { title: "Budget ₹20,000", sub: "Quote: '₹20,000'", score: "Confirmed" },
    ],
  },
  {
    title: "Unclear",
    count: 2,
    dot: "bg-amber-500",
    enterX: 0,
    enterY: 36,
    cards: [
      { title: "Modern look", sub: "Vague style term", score: "Unclear" },
      { title: "Maybe checkout", sub: "Hedged with 'Maybe'", score: "Unclear" },
    ],
  },
  {
    title: "Missing",
    count: 2,
    dot: "bg-rose-500",
    enterX: 0,
    enterY: -32,
    cards: [
      { title: "Primary goal", sub: "To be confirmed", score: "Missing" },
      { title: "Launch deadline", sub: "To be confirmed", score: "Missing" },
    ],
  },
  {
    title: "Excluded",
    count: 1,
    dot: "bg-slate-500",
    enterX: 48,
    enterY: 0,
    cards: [{ title: "Online payments", sub: "Quote: 'No online payments'", score: "NO" }],
  },
];

const MARQUEE_ROW_1 = [
  { icon: CheckCircle2, color: "text-teal-600", tag: "Confirmed", text: "Quote matched: '3-page website'" },
  { icon: HelpCircle, color: "text-amber-600", tag: "Unclear", text: "Hedge downgraded: 'Maybe checkout'" },
  { icon: Ban, color: "text-slate-600", tag: "Excluded", text: "Excluded: 'No online payments'" },
  { icon: MinusCircle, color: "text-rose-600", tag: "Missing", text: "Missing: Primary goal (P1)" },
  { icon: CheckCircle2, color: "text-teal-600", tag: "Confirmed", text: "Quote matched: 'contact form'" },
];

const MARQUEE_ROW_2 = [
  { icon: HelpCircle, color: "text-amber-600", tag: "Vague", text: "Style flagged: 'modern'" },
  { icon: CheckCircle2, color: "text-teal-600", tag: "Ranked", text: "P1 Goal asked first" },
  { icon: Ban, color: "text-rose-600", tag: "Conflict", text: "Contradiction: 15 Jan vs 1 Jan" },
  { icon: CheckCircle2, color: "text-teal-600", tag: "Confirmed", text: "Budget matched: '₹20,000'" },
  { icon: HelpCircle, color: "text-amber-600", tag: "Unclear", text: "Timeline flagged: 'quickly'" },
];

export default function PipelineShowcase({ onQuickTry }) {
  const containerRef = useRef(null);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start end", "center center"],
  });

  const rotateX = useTransform(scrollYProgress, [0, 1], [10, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [0.94, 1]);

  return (
    <section
      ref={containerRef}
      style={{ perspective: "1200px" }}
      className="no-print mx-auto max-w-6xl px-4 py-10 sm:px-6"
    >
      <motion.div
        style={{ rotateX, scale }}
        className="instantly-teal-panel relative overflow-hidden rounded-[24px] p-5 shadow-[0_28px_75px_rgba(13,75,94,0.22)] sm:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/20 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-extrabold text-white">Evidence Board</span>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-medium text-white/90">
              Live schema preview
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              onQuickTry(
                "Build a 3-page website. Modern look, maybe add a checkout. Budget ₹20,000. No online payments yet."
              )
            }
            className="rounded-full border border-white/30 bg-white px-3.5 py-1 text-xs font-semibold text-[#0876ed] shadow-xs transition hover:bg-[#e6f3ff]"
          >
            Run this sample
          </button>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {COLUMNS.map((col, colIdx) => (
            <motion.div
              key={col.title}
              initial={{ opacity: 0, x: col.enterX, y: col.enterY }}
              whileInView={{ opacity: 1, x: 0, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.55, delay: colIdx * 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="rounded-2xl border border-white/40 bg-white/95 p-3 shadow-sm"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-bold text-[#0a0a0a]">
                  <span className={`h-2 w-2 rounded-full ${col.dot}`} />
                  {col.title}
                </span>
                <span className="rounded-full bg-[#fbfbfc] px-2 py-0.5 text-[11px] font-bold text-[#6d727e]">
                  {col.count}
                </span>
              </div>

              <div className="space-y-2">
                {col.cards.map((card, cardIdx) => (
                  <motion.div
                    key={card.title}
                    initial={{ opacity: 0, x: colIdx % 2 === 0 ? -18 : 18 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.4, delay: colIdx * 0.08 + cardIdx * 0.07 }}
                    whileHover={{ y: -3, boxShadow: "0 12px 24px rgba(8,118,237,0.12)" }}
                    className="rounded-xl border border-[#0f0f0f]/8 bg-white p-3 shadow-2xs transition-colors hover:border-[#4580f7]/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0a0a0a]">{card.title}</span>
                      <span className="text-xs font-extrabold text-[#0876ed]">{card.score}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#6d727e]">{card.sub}</p>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          ))}
        </div>

        {/* Continuous horizontal sliding small-card marquees (left-to-right & right-to-left) */}
        <div className="marquee-wrapper mt-5 space-y-2.5 overflow-hidden border-t border-white/20 pt-4">
          {/* Row 1: Right-to-Left */}
          <div className="overflow-hidden">
            <div className="animate-marquee-left gap-2.5">
              {[...MARQUEE_ROW_1, ...MARQUEE_ROW_1].map((item, i) => {
                const Icon = item.icon;
                return (
                  <div
                    key={`r1-${i}`}
                    className="flex shrink-0 items-center gap-2 rounded-xl border border-white/60 bg-white/95 px-3 py-2 text-xs shadow-xs"
                  >
                    <Icon className={`h-3.5 w-3.5 shrink-0 ${item.color}`} />
                    <span className="font-semibold text-[#0a0a0a]">{item.text}</span>
                    <span className="rounded-full bg-[#fbfbfc] px-2 py-0.5 text-[10px] font-bold text-[#6d727e]">
                      {item.tag}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Row 2: Left-to-Right */}
          <div className="overflow-hidden">
            <div className="animate-marquee-right gap-2.5">
              {[...MARQUEE_ROW_2, ...MARQUEE_ROW_2].map((item, i) => {
                const Icon = item.icon;
                return (
                  <div
                    key={`r2-${i}`}
                    className="flex shrink-0 items-center gap-2 rounded-xl border border-white/60 bg-white px-3 py-2 text-xs shadow-xs"
                  >
                    <Icon className={`h-3.5 w-3.5 shrink-0 ${item.color}`} />
                    <span className="font-semibold text-[#0a0a0a]">{item.text}</span>
                    <span className="rounded-full bg-[#4580f7]/12 px-2 py-0.5 text-[10px] font-bold text-[#0876ed]">
                      {item.tag}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
