import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, EyeOff, Lock, Minus, Plus, ShieldCheck } from "lucide-react";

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
    a: "The backend automatically switches to rules-only mode with a visible amber banner, still detecting deliverables, pages, budgets, deadlines, hedges, negations, vague terms, and clarification questions.",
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

export default function FooterAndFaq() {
  const [openIdx, setOpenIdx] = useState(-1);

  return (
    <div className="no-print pt-4 md:pt-6">
      {/* Security strip: "Your data. Your rules." (00:52 - 00:54) */}
      <section className="mx-auto max-w-4xl px-4 pb-16 sm:px-6 md:pb-20">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0f0f0f]/10 bg-white px-3.5 py-1 text-xs font-semibold text-[#6d727e] shadow-2xs">
            Security and control
          </span>
          <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-[#0a0a0a] sm:text-5xl">
            Your data. <span className="text-[#0876ed]">Your rules.</span>
          </h2>
          <p className="mt-2 text-sm text-[#6d727e]">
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
              className="instantly-shadow flex items-start gap-4 rounded-2xl border border-[#0f0f0f]/8 bg-white p-4 transition-colors hover:border-[#4580f7]/45"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e6f3ff] text-[#0876ed]">
                <Icon className="h-4 w-4" />
              </span>
              <div>
                <div className="text-sm font-extrabold text-[#0a0a0a]">{title}</div>
                <div className="mt-0.5 text-xs leading-relaxed text-[#6d727e]">{desc}</div>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* FAQ Accordion */}
      <section id="faq" className="mx-auto max-w-4xl scroll-mt-[94px] px-4 pb-8 pt-0 sm:px-6 md:pb-10 md:pt-0">
        <div className="text-center">
          <span data-section-pill className="inline-flex items-center gap-1.5 rounded-full border border-[#0f0f0f]/10 bg-white px-3.5 py-1 text-xs font-semibold text-[#6d727e] shadow-2xs">
            Questions
          </span>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0a0a0a] sm:text-5xl">
            The <span className="text-[#0876ed]">short</span> answers.
          </h2>
        </div>

        <div className="mt-8 space-y-2.5">
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div
                key={item.q}
                className="instantly-shadow overflow-hidden rounded-2xl border border-[#0f0f0f]/8 bg-white transition"
              >
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-bold text-[#0a0a0a] hover:bg-[#fbfbfc]"
                >
                  <span>{item.q}</span>
                  {isOpen ? (
                    <Minus className="h-4 w-4 shrink-0 text-[#0876ed]" />
                  ) : (
                    <Plus className="h-4 w-4 shrink-0 text-[#6d727e]" />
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
                      <div className="px-5 py-3.5 text-xs leading-relaxed text-[#6d727e] sm:text-sm">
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

      {/* Clean #fbfbfc Multi-Column Footer (closing CTA section removed) */}
      <footer className="relative overflow-hidden border-t border-[#0f0f0f]/8 bg-[#fbfbfc]">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 text-xs text-[#6d727e] sm:grid-cols-4 sm:px-6">
            <div>
              <div className="flex items-center gap-2 font-extrabold text-[#0a0a0a]">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0281ff] text-white">
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                    <path d="M13 2L4.5 13.5h6L9 22l9.5-11.5h-6L13 2z" />
                  </svg>
                </span>
                <span>BriefReady</span>
              </div>
              <p className="mt-2 leading-relaxed">
                Evidence-backed AI project briefing. Team Two-Factor · CodeWarriors India 2026.
              </p>
            </div>
            <div>
              <div className="font-bold text-[#0a0a0a]">Product</div>
              <ul className="mt-2 space-y-1.5">
                <li><a href="#features" className="hover:text-[#0876ed]">Features</a></li>
                <li><a href="#how-it-works-heading" className="hover:text-[#0876ed]">How it works</a></li>
                <li><a href="#teams" className="hover:text-[#0876ed]">Teams</a></li>
              </ul>
            </div>
            <div>
              <div className="font-bold text-[#0a0a0a]">Reliability</div>
              <ul className="mt-2 space-y-1.5">
                <li>Quote span validator</li>
                <li>Rules-only fallback</li>
                <li>Contradiction tracking</li>
              </ul>
            </div>
            <div>
              <div className="font-bold text-[#0a0a0a]">Privacy</div>
              <ul className="mt-2 space-y-1.5">
                <li>Zero-DB share links</li>
                <li>No request logging</li>
                <li>Human approval gate</li>
              </ul>
            </div>
          </div>

        <div
          aria-hidden="true"
          className="select-none text-center text-[15vw] font-extrabold leading-none tracking-tighter text-[#0876ed]/[0.05]"
        >
          BriefReady
        </div>
      </footer>
    </div>
  );
}
