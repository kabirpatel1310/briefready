import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { Ban, CheckCircle2, HelpCircle, MinusCircle } from "lucide-react";

const PILL_STYLES = {
  confirmed: { backgroundColor: "var(--cat-confirmed)", color: "var(--cat-confirmed-ink)" },
  unclear: { backgroundColor: "var(--cat-unclear)", color: "var(--cat-unclear-ink)" },
  missing: { backgroundColor: "var(--cat-missing)", color: "var(--cat-missing-ink)" },
  excluded: { backgroundColor: "var(--cat-excluded)", color: "var(--cat-excluded-ink)" },
};

const COLUMNS = [
  {
    key: "confirmed",
    title: "Confirmed",
    count: 3,
    dot: "bg-[var(--cat-confirmed)]",
    cards: [
      { title: "3-page website", sub: "Quote: '3-page website'", badge: "Confirmed" },
      { title: "Contact form", sub: "Quote: 'contact form'", badge: "Confirmed" },
      { title: "Budget ₹20,000", sub: "Quote: '₹20,000'", badge: "Confirmed" },
    ],
  },
  {
    key: "unclear",
    title: "Unclear",
    count: 2,
    dot: "bg-[var(--cat-unclear)]",
    cards: [
      { title: "Modern look", sub: "Vague style term", badge: "Unclear" },
      { title: "Maybe checkout", sub: "Hedged with 'Maybe'", badge: "Unclear" },
    ],
  },
  {
    key: "missing",
    title: "Missing",
    count: 2,
    dot: "bg-[var(--cat-missing)]",
    cards: [
      { title: "Primary goal", sub: "To be confirmed", badge: "Missing" },
      { title: "Launch deadline", sub: "To be confirmed", badge: "Missing" },
    ],
  },
  {
    key: "excluded",
    title: "Excluded",
    count: 1,
    dot: "bg-[var(--cat-excluded)]",
    cards: [{ title: "Online payments", sub: "Quote: 'No online payments'", badge: "Excluded" }],
  },
];

const MARQUEE_ROW_1 = [
  { icon: CheckCircle2, key: "confirmed", tag: "Confirmed", text: "Quote matched: '3-page website'" },
  { icon: HelpCircle, key: "unclear", tag: "Unclear", text: "Hedge downgraded: 'maybe add a checkout'" },
  { icon: Ban, key: "excluded", tag: "Excluded", text: "Excluded: 'No online payments'" },
  { icon: MinusCircle, key: "missing", tag: "Missing", text: "Missing: Primary goal (P1)" },
  { icon: CheckCircle2, key: "confirmed", tag: "Confirmed", text: "Quote matched: 'contact form'" },
];

const MARQUEE_ROW_2 = [
  { icon: HelpCircle, key: "unclear", tag: "Unclear", text: "Style flagged: 'modern'" },
  { icon: CheckCircle2, key: "confirmed", tag: "Ranked", text: "P1 Goal asked first" },
  { icon: Ban, key: "missing", tag: "Conflict", text: "Contradiction: 15 Jan vs 1 Jan" },
  { icon: CheckCircle2, key: "confirmed", tag: "Confirmed", text: "Budget matched: '₹20,000'" },
  { icon: HelpCircle, key: "unclear", tag: "Unclear", text: "Timeline flagged: 'quickly'" },
];

export default function PipelineShowcase({ onQuickTry }) {
  const containerRef = useRef(null);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start end", "center center"],
  });

  const rotateX = useTransform(scrollYProgress, [0, 1], [6, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [0.97, 1]);

  return (
    <section
      ref={containerRef}
      style={{ perspective: "1200px" }}
      className="no-print mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-16"
    >
      <motion.div
        style={{ rotateX, scale }}
        className="instantly-teal-panel relative overflow-hidden rounded-[24px] p-5 shadow-[0_24px_65px_rgba(13,75,94,0.22)] sm:p-7"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/20 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-extrabold text-white">Evidence Board</span>
            <span className="inline-flex h-6 items-center rounded-full bg-white/15 px-2.5 text-[11px] font-semibold text-white/95">
              Sample preview
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              onQuickTry(
                "Build a 3-page website with a contact form. Modern look, maybe add a checkout. Budget ₹20,000. No online payments yet."
              )
            }
            className="cursor-pointer rounded-full border border-white/30 bg-white px-4 py-1.5 text-xs font-semibold text-[#0B0D12] shadow-xs transition hover:bg-[#EFF6FF]"
          >
            Run this sample
          </button>
        </div>

        {/* Crisp white live quote-highlight preview filling the upper middle naturally */}
        <div className="mt-4 rounded-2xl border border-white/40 bg-white p-4 shadow-sm sm:px-5 sm:py-3.5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#434655]">
            <span className="uppercase tracking-wider">Sample client message</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                style={PILL_STYLES.confirmed}
                className="inline-flex h-5 items-center rounded-full px-2 text-[10px] font-semibold"
              >
                Confirmed
              </span>
              <span
                style={PILL_STYLES.unclear}
                className="inline-flex h-5 items-center rounded-full px-2 text-[10px] font-semibold"
              >
                Unclear
              </span>
              <span
                style={PILL_STYLES.excluded}
                className="inline-flex h-5 items-center rounded-full px-2 text-[10px] font-semibold"
              >
                Excluded
              </span>
            </div>
          </div>
          <p className="text-sm leading-relaxed text-[#191B23]">
            &ldquo;Build a{" "}
            <span className="rounded bg-[#15803D]/15 px-1.5 py-0.5 font-semibold text-[#111827] border-b-2 border-[var(--cat-confirmed)]">
              3-page website
            </span>
            {" "}with a{" "}
            <span className="rounded bg-[#15803D]/15 px-1.5 py-0.5 font-semibold text-[#111827] border-b-2 border-[var(--cat-confirmed)]">
              contact form
            </span>
            . Modern look,{" "}
            <span className="rounded bg-[#FACC15]/30 px-1.5 py-0.5 font-semibold text-[#111827] border-b-2 border-[var(--cat-unclear)]">
              maybe add a checkout
            </span>
            . Budget ₹20,000.{" "}
            <span className="rounded bg-[#0A0A0A]/12 px-1.5 py-0.5 font-semibold text-[#111827] border-b-2 border-[var(--cat-excluded)] line-through decoration-[var(--cat-excluded)]">
              No online payments yet
            </span>
            .&rdquo;
          </p>
        </div>

        {/* 4 Category Columns — visible by default so fast scrolling never shows blank space */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {COLUMNS.map((col) => (
            <div
              key={col.title}
              className="rounded-2xl border border-white/40 bg-white/95 p-3 shadow-sm"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-bold text-[#191B23]">
                  <span className={`h-2 w-2 rounded-full ${col.dot}`} />
                  {col.title}
                </span>
                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#F7F9FC] px-2 text-[11px] font-bold text-[#434655] tabular-nums">
                  {col.count}
                </span>
              </div>

              <div className="space-y-2">
                {col.cards.map((card) => (
                  <div
                    key={card.title}
                    className="rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-2xs motion-safe:transition-transform motion-safe:duration-200 motion-safe:hover:-translate-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#191B23]">{card.title}</span>
                      <span
                        style={PILL_STYLES[col.key]}
                        className="inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-[11px] font-semibold"
                      >
                        {card.badge}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#434655]">{card.sub}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Continuous horizontal sliding small-card marquees */}
        <div className="marquee-wrapper mt-4 space-y-2.5 overflow-hidden border-t border-white/20 pt-4">
          <div className="overflow-hidden">
            <div className="animate-marquee-left gap-2.5">
              {[...MARQUEE_ROW_1, ...MARQUEE_ROW_1].map((item, i) => {
                const Icon = item.icon;
                return (
                  <div
                    key={`r1-${i}`}
                    className="flex shrink-0 items-center gap-2 rounded-xl border border-white/60 bg-white/95 px-3 py-2 text-xs shadow-xs"
                  >
                    <Icon
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: item.key === "unclear" ? "#B45309" : `var(--cat-${item.key})` }}
                      aria-hidden="true"
                    />
                    <span className="font-semibold text-[#191B23]">{item.text}</span>
                    <span
                      style={PILL_STYLES[item.key]}
                      className="inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold"
                    >
                      {item.tag}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="overflow-hidden">
            <div className="animate-marquee-right gap-2.5">
              {[...MARQUEE_ROW_2, ...MARQUEE_ROW_2].map((item, i) => {
                const Icon = item.icon;
                return (
                  <div
                    key={`r2-${i}`}
                    className="flex shrink-0 items-center gap-2 rounded-xl border border-white/60 bg-white px-3 py-2 text-xs shadow-xs"
                  >
                    <Icon
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: item.key === "unclear" ? "#B45309" : `var(--cat-${item.key})` }}
                      aria-hidden="true"
                    />
                    <span className="font-semibold text-[#191B23]">{item.text}</span>
                    <span
                      style={PILL_STYLES[item.key]}
                      className="inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold"
                    >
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
