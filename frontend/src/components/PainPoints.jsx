import { motion } from "framer-motion";

const PAIN_CARDS = [
  {
    num: "01",
    enterX: -60,
    enterY: 16,
    title: "Vague requests hide missing scope",
    desc: "Clients say 'modern website quickly' and assume pages, content, and budget are obvious.",
    rows: [
      { label: "Goal & pages", tag: "Missing", cls: "text-rose-700 bg-rose-50" },
      { label: "Modern & quickly", tag: "Unclear", cls: "text-amber-800 bg-amber-50" },
    ],
    foot: "BriefReady flags every missing decision before you quote.",
  },
  {
    num: "02",
    enterX: 0,
    enterY: 50,
    title: "Maybe turns into free extra work",
    desc: "'Maybe add checkout' or 'no blog' gets misread as confirmed features halfway through build.",
    rows: [
      { label: "Maybe add checkout", tag: "Unclear", cls: "text-amber-800 bg-amber-50" },
      { label: "No online payments", tag: "Excluded", cls: "text-slate-700 bg-slate-100" },
    ],
    foot: "Code overrides hedges and negations deterministically.",
  },
  {
    num: "03",
    enterX: 60,
    enterY: 16,
    title: "Replies overwrite earlier promises",
    desc: "Client replies shift the deadline from 15 Jan to 1 Jan or expand 3 pages to 5 pages quietly.",
    rows: [
      { label: "Deadline: 15 Jan -> 1 Jan", tag: "Conflict", cls: "text-rose-700 bg-rose-50" },
      { label: "Pages: 3 -> 5 pages", tag: "Flagged", cls: "text-blue-700 bg-blue-50" },
    ],
    foot: "Side-by-side resolution keeps both quotes visible.",
  },
];

export default function PainPoints() {
  return (
    <section className="no-print overflow-hidden mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 md:pb-20 md:pt-10">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.55 }}
        className="text-center"
      >
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1 text-xs font-semibold text-slate-600 shadow-2xs">
          <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
          Sound familiar?
        </span>
        <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-5xl sm:leading-[1.1]">
          <span className="text-slate-400">Scoping is 30 percent</span>
          <br />
          building. The rest is clarifying.
        </h2>
      </motion.div>

      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {PAIN_CARDS.map((card, idx) => (
          <motion.div
            key={card.num}
            initial={{ opacity: 0, x: card.enterX, y: card.enterY }}
            whileInView={{ opacity: 1, x: 0, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.6, delay: idx * 0.1, ease: [0.22, 1, 0.36, 1] }}
            whileHover={{ y: -6, boxShadow: "0 20px 44px rgba(37,99,235,0.1)" }}
            className="group rounded-3xl border border-slate-200/90 bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.04)] transition-colors hover:border-blue-200"
          >
            <div className="text-xs font-extrabold tracking-wider text-slate-300 transition-colors group-hover:text-blue-600">
              {card.num}
            </div>
            <h3 className="mt-2 text-lg font-extrabold text-slate-950">{card.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{card.desc}</p>

            <div className="mt-5 space-y-2 rounded-2xl border border-slate-100 bg-slate-50/80 p-3">
              {card.rows.map((r) => (
                <div
                  key={r.label}
                  className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-xs shadow-2xs"
                >
                  <span className="font-semibold text-slate-800">{r.label}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${r.cls}`}>
                    {r.tag}
                  </span>
                </div>
              ))}
            </div>

            <p className="mt-4 text-xs font-semibold text-slate-600">{card.foot}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
