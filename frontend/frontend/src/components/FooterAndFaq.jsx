import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, CheckCircle2, EyeOff, Lock, Minus, Plus, ShieldCheck } from "lucide-react";

const FAQS = [
  {
    q: "What is BriefReady?",
    a: "BriefReady turns messy client emails and chat requests into an evidence-backed draft brief, separating confirmed requirements from vague wording, missing decisions, and explicit exclusions.",
  },
  {
    q: "How does BriefReady avoid AI hallucinations?",
    a: "The LLM only proposes candidate claims. Python code verifies every quote against the exact source text, forces hedge words ('maybe', 'might') to Unclear, forces negations ('no payments') to Excluded, and builds the brief deterministically.",
  },
  {
    q: "What happens if the LLM API is down or rate-limited?",
    a: "The backend automatically switches to rules-only mode with a visible amber banner, still detecting deliverables, pages, budgets, deadlines, hedges, negations, vague terms, and ranked questions.",
  },
  {
    q: "Are my requests stored or used to train models?",
    a: "Anonymous analysis via /analyze is stateless and never logged or saved. If you create an account, only the brief sessions you choose to save in your history are stored under your account, and you can delete individual chats or your entire account anytime.",
  },
  {
    q: "Can I use BriefReady without logging in?",
    a: "Yes. You can paste requests, review evidence highlights, edit briefs, check reply contradictions, and export Markdown, PDF, or share links without signing in. Logging in unlocks saved brief history across sessions.",
  },
];

export default function FooterAndFaq({ onFocusInput, onOpenAuth }) {
  const [openIdx, setOpenIdx] = useState(0);

  return (
    <div className="no-print space-y-20 pt-8">
      {/* Security strip: "Your data. Your rules." (00:52 - 00:54) */}
      <section className="mx-auto max-w-4xl px-4 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1 text-xs font-semibold text-slate-600 shadow-2xs">
            Security and control
          </span>
          <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-5xl">
            Your data. <span className="text-blue-600">Your rules.</span>
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Control and clarity before scope commitment. Nothing sends without your approval.
          </p>
        </motion.div>

        <div className="mt-8 space-y-3">
          {[
            {
              icon: CheckCircle2,
              title: "Approval before anything exports",
              desc: "Copy, Markdown export, PDF print, and share links stay locked until you explicitly click Approve brief.",
            },
            {
              icon: ShieldCheck,
              title: "Prompt-injection isolated in code",
              desc: "Untrusted text is wrapped in tags and validated deterministically so injected commands cannot invent scope.",
            },
            {
              icon: EyeOff,
              title: "Never logged or sold",
              desc: "Server-side keys stay in environment variables, request text is never logged, and share links store data inside the URL hash.",
            },
            {
              icon: Lock,
              title: "Password-protected profile & chat history",
              desc: "Optional account login enforces strong passwords (6+ chars with upper, lower, digit, special) and instant account deletion.",
            },
          ].map(({ icon: Icon, title, desc }, idx) => (
            <motion.div
              key={title}
              initial={{ opacity: 0, x: -16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: idx * 0.08 }}
              whileHover={{ x: 4 }}
              className="flex items-start gap-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs transition-colors hover:border-blue-200"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <Icon className="h-4 w-4" />
              </span>
              <div>
                <div className="text-sm font-extrabold text-slate-950">{title}</div>
                <div className="mt-0.5 text-xs leading-relaxed text-slate-500">{desc}</div>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Dark-Bezel Tablet Frame Showcase (matching 00:55 - 00:57 in video) */}
      <section className="mx-auto max-w-5xl px-4 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6 }}
          className="grid items-center gap-8 md:grid-cols-12"
        >
          <div className="space-y-3 md:col-span-5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
              Saved brief workspace
            </span>
            <h2 className="text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
              Pick up where you <span className="text-blue-600">left off.</span>
            </h2>
            <p className="text-sm leading-relaxed text-slate-600">
              Sign in via the top profile icon to save analyzed client threads, reopen past drafts,
              edit your profile, or remove your account anytime.
            </p>
            <ul className="space-y-1.5 pt-2 text-xs font-semibold text-slate-700">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-blue-600" />
                Strong 6+ char password with upper, lower, digit &amp; special
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-blue-600" />
                Existing chats &amp; brief history saved per account
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-blue-600" />
                Modify profile or delete account in one click
              </li>
            </ul>
            <button
              type="button"
              onClick={onOpenAuth}
              className="mt-3 inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-800"
            >
              <span>Open account &amp; history</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Realistic iPad / Tablet bezel matching 00:55 */}
          <div className="md:col-span-7">
            <div className="rounded-[28px] bg-slate-950 p-3 shadow-[0_28px_70px_rgba(15,23,42,0.22)]">
              <div className="rounded-[20px] bg-white p-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3 text-[11px] font-semibold text-slate-400">
                  <span>9:41 AM</span>
                  <span className="font-bold text-slate-800">BriefReady Profile</span>
                  <span>100%</span>
                </div>
                <div className="mt-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-base font-extrabold text-slate-950">Saved Brief History</div>
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700">
                      Synced
                    </span>
                  </div>
                  {[
                    { name: "3-page website", state: "Approved", cls: "bg-teal-100 text-teal-800" },
                    { name: "Expense tracker mobile app", state: "Draft", cls: "bg-amber-100 text-amber-900" },
                  ].map((row) => (
                    <div
                      key={row.name}
                      className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-bold text-slate-900">{row.name}</span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${row.cls}`}>
                        {row.state}
                      </span>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="w-full rounded-xl bg-slate-950 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                  >
                    Sign in / Manage account
                  </button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* FAQ Accordion */}
      <section id="faq" className="mx-auto max-w-4xl px-4 sm:px-6">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1 text-xs font-semibold text-slate-600 shadow-2xs">
            Questions
          </span>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-5xl">
            The <span className="text-blue-600">short</span> answers.
          </h2>
        </div>

        <div className="mt-8 space-y-2.5">
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div
                key={item.q}
                className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs transition"
              >
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-bold text-slate-900 hover:bg-slate-50/70"
                >
                  <span>{item.q}</span>
                  {isOpen ? (
                    <Minus className="h-4 w-4 shrink-0 text-blue-600" />
                  ) : (
                    <Plus className="h-4 w-4 shrink-0 text-slate-400" />
                  )}
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.25 }}
                      className="overflow-hidden border-t border-slate-100"
                    >
                      <div className="px-5 py-3.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                        {item.a}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>

      {/* Final CTA + Big watermark footer (01:02 - 01:08) */}
      <footer className="relative overflow-hidden border-t border-slate-200/70 bg-gradient-to-b from-transparent via-blue-50/40 to-white pt-16">
        <div className="relative mx-auto max-w-4xl px-4 text-center sm:px-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-8 h-32 w-72 -translate-x-1/2 rounded-full bg-blue-300/35 blur-3xl"
          />
          <motion.h2
            initial={{ opacity: 0.4, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.6 }}
            className="relative text-4xl font-extrabold tracking-tight text-slate-950 sm:text-6xl sm:leading-[1.05]"
          >
            <span className="text-slate-400">Your next brief</span>
            <br />
            should not start{" "}
            <motion.span
              initial={{ color: "#334155" }}
              whileInView={{ color: "#2563EB" }}
              viewport={{ once: true, amount: 0.6 }}
              transition={{ duration: 0.7, delay: 0.15 }}
            >
              vague.
            </motion.span>
          </motion.h2>
          <p className="relative mx-auto mt-3 max-w-md text-xs text-slate-500 sm:text-sm">
            Paste a request, inspect the exact quotes, and approve a clean client brief in seconds.
          </p>
          <div className="relative mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onFocusInput}
              className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-6 py-2.5 text-xs font-semibold text-white shadow-md transition hover:-translate-y-0.5 hover:bg-slate-800"
            >
              <span>Analyze a request</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenAuth}
              className="rounded-full border border-slate-200 bg-white px-6 py-2.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
            >
              Sign in &amp; save history
            </button>
          </div>
        </div>

        <div className="mx-auto mt-14 grid max-w-6xl gap-6 border-t border-slate-200/70 px-4 py-8 text-xs text-slate-500 sm:grid-cols-4 sm:px-6">
          <div>
            <div className="font-extrabold text-slate-950">BriefReady</div>
            <p className="mt-1.5 leading-relaxed">
              Evidence-backed AI project briefing. Team Two-Factor · CodeWarriors India 2026.
            </p>
          </div>
          <div>
            <div className="font-bold text-slate-900">Product</div>
            <ul className="mt-1.5 space-y-1">
              <li><a href="#features" className="hover:text-slate-900">Features</a></li>
              <li><a href="#how-it-works-heading" className="hover:text-slate-900">How it works</a></li>
              <li><a href="#teams" className="hover:text-slate-900">Teams</a></li>
            </ul>
          </div>
          <div>
            <div className="font-bold text-slate-900">Reliability</div>
            <ul className="mt-1.5 space-y-1">
              <li>Quote span validator</li>
              <li>Rules-only fallback</li>
              <li>Contradiction tracking</li>
            </ul>
          </div>
          <div>
            <div className="font-bold text-slate-900">Privacy</div>
            <ul className="mt-1.5 space-y-1">
              <li>Zero-DB share links</li>
              <li>No request logging</li>
              <li>Human approval gate</li>
            </ul>
          </div>
        </div>

        <div
          aria-hidden="true"
          className="select-none text-center text-[15vw] font-extrabold leading-none tracking-tighter text-slate-900/[0.04]"
        >
          BriefReady
        </div>
      </footer>
    </div>
  );
}
