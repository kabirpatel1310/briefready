import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { Lock, ShieldAlert, Sparkles, WifiOff } from "lucide-react";

const LAYERS = [
  {
    num: "01",
    tag: "Extract",
    title: "Quote-validated extraction",
    desc: "Every claim proposed by the LLM is verified against the raw request using exact and fuzzy span snapping. Unsupported claims are dropped automatically.",
    items: [
      { label: "Deliverable: Website", badge: "Confirmed", cls: "bg-teal-100 text-teal-800" },
      { label: "Pages: 3-page", badge: "Confirmed", cls: "bg-teal-100 text-teal-800" },
      { label: "Style: modern", badge: "Unclear", cls: "bg-amber-100 text-amber-900" },
    ],
  },
  {
    num: "02",
    tag: "Clarify",
    title: "Dependency-aware ranking",
    desc: "Instead of dumping random questions, BriefReady prioritizes questions by how downstream scope, budget, and deadline items depend on them.",
    items: [
      { label: "P1: Project goal", badge: "Unblocks scope", cls: "bg-blue-100 text-blue-800" },
      { label: "P2: Core features", badge: "Unblocks scope", cls: "bg-blue-100 text-blue-800" },
      { label: "P3: Page count", badge: "Unblocks effort", cls: "bg-slate-200 text-slate-800" },
    ],
  },
  {
    num: "03",
    tag: "Protect",
    title: "Contradiction & approval guard",
    desc: "Follow-up client replies are diffed against the prior brief so changed dates, page counts, or reversed exclusions surface side-by-side.",
    items: [
      { label: "Deadline: 15 Jan -> 1 Jan", badge: "Contradiction", cls: "bg-rose-100 text-rose-800" },
      { label: "Payments: Excluded -> Checkout", badge: "Contradiction", cls: "bg-rose-100 text-rose-800" },
      { label: "Export gated by human approval", badge: "Protected", cls: "bg-teal-100 text-teal-800" },
    ],
  },
];

function StickyLayerCard({ layer, index, total, progress }) {
  const start = index / total;
  const end = Math.min(1, (index + 1) / total + 0.15);
  const targetScale = 1 - (total - 1 - index) * 0.05;
  const scale = useTransform(progress, [start, 1], [1, targetScale]);
  const opacity = useTransform(progress, [start, end], [1, index === total - 1 ? 1 : 0.72]);

  return (
    <div
      className="sticky"
      style={{
        top: `${94 + index * 20}px`,
        paddingBottom: index < total - 1 ? "22vh" : "0vh",
      }}
    >
      <motion.div
        style={{ scale, opacity }}
        className="grid min-h-[300px] gap-6 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-[0_28px_70px_rgba(15,23,42,0.1)] md:grid-cols-12 sm:p-8"
      >
        <div className="flex flex-col justify-center md:col-span-5">
          <span className="text-xs font-bold text-blue-600">
            {layer.num} / {layer.tag}
          </span>
          <h3 className="mt-2 text-2xl font-extrabold text-slate-950">{layer.title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{layer.desc}</p>
        </div>

        <div className="flex flex-col justify-center space-y-2.5 rounded-2xl border border-slate-100 bg-slate-50/80 p-4 md:col-span-7">
          {layer.items.map((item) => (
            <div
              key={item.label}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-4 py-3 text-xs shadow-2xs transition hover:border-blue-200"
            >
              <span className="font-bold text-slate-900">{item.label}</span>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${item.cls}`}>
                {item.badge}
              </span>
            </div>
          ))}
        </div>
      </motion.div>
    </div>
  );
}

export default function AutomationStack() {
  const stackRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: stackRef,
    offset: ["start start", "end end"],
  });

  return (
    <section className="no-print mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 md:pb-20 md:pt-10">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.55 }}
        className="text-center"
      >
        <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-white px-3.5 py-1 text-xs font-semibold text-blue-700 shadow-2xs">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Deterministic core
        </span>
        <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-5xl sm:leading-[1.08]">
          The logic that verifies and
          <br className="hidden sm:inline" />{" "}
          <span className="text-blue-600">protects</span> your scope.
        </h2>
      </motion.div>

      {/* Sticky physical stacking deck */}
      <div ref={stackRef} className="mt-12">
        {LAYERS.map((layer, idx) => (
          <StickyLayerCard
            key={layer.num}
            layer={layer}
            index={idx}
            total={LAYERS.length}
            progress={scrollYProgress}
          />
        ))}
      </div>

      {/* 3 Built-in Reliability cards */}
      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {[
          {
            icon: WifiOff,
            title: "Rules-only fallback",
            desc: "If the LLM is offline or rate-limited, deterministic regex & hedge rules keep the workflow running with a clear banner.",
          },
          {
            icon: ShieldAlert,
            title: "Prompt injection shield",
            desc: "Requests are isolated in tags, quotes must exist in raw text, and the brief builder never calls any LLM.",
          },
          {
            icon: Lock,
            title: "Client-side share links",
            desc: "Shareable read-only brief links compress JSON into the URL hash with zero server storage.",
          },
        ].map(({ icon: Icon, title, desc }, idx) => (
          <motion.div
            key={title}
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.45, delay: idx * 0.1 }}
            whileHover={{ y: -4 }}
            className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs transition-shadow hover:shadow-md"
          >
            <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
              <Icon className="h-4 w-4 text-blue-600" />
              <span>{title}</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{desc}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
