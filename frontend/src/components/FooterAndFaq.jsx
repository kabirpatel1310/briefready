import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, EyeOff, Lock, Minus, Plus, ShieldCheck } from "lucide-react";
import BrandLogo from "./BrandLogo";

const FAQS = [
  {
    q: "What is BriefReady?",
    a: "BriefReady turns messy client emails and chat requests into an evidence-backed draft brief, separating confirmed requirements from vague wording, missing decisions, and explicit exclusions.",
  },
  {
    q: "How does BriefReady avoid AI hallucinations?",
    a: "The analysis proposes claims and the backend checks source quotes and classifies hedges and exclusions. Exact quote matching alone does not establish meaning, so review the result before approving.",
  },
  {
    q: "What happens if the LLM API is down or rate-limited?",
    a: "The backend automatically switches to rules-only mode with a visible amber banner, still detecting deliverables, pages, budgets, deadlines, hedges, negations, vague terms, and clarification questions.",
  },
  {
    q: "Are my requests stored or used to train models?",
    a: "Projects, version history (including your request text), and the Decision Ledger persist in this browser's localStorage until you clear them (browser storage is not encrypted cloud storage). Requests sent for analysis may be processed by a server-side LLM provider; server logging and provider retention/training policies are not covered by a zero-retention guarantee. Default #/s/ share links are server-backed, expiring, and revocable; only legacy #/share/ links embed data in the URL hash and cannot be revoked. Avoid confidential client data.",
  },
  {
    q: "Can I use BriefReady without logging in?",
    a: "Yes. This demo does not require sign-in. You can paste requests, review evidence highlights, edit briefs, check reply contradictions, and export Markdown, PDF, or read-only share links without signing in.",
  },
];

export default function FooterAndFaq() {
  const [openIdx, setOpenIdx] = useState(-1);

  return (
    <div className="no-print">
      {/* Security strip: "Your data. Your rules." */}
      <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 md:py-16">
        <motion.div
          initial={{ opacity: 0.92, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.4 }}
          className="text-center"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E1E2ED] bg-white px-3.5 py-1 text-xs font-semibold text-[#434655] shadow-2xs">
            Security and control
          </span>
          <h2 className="text-balance mt-4 text-3xl font-extrabold tracking-tight text-[#191B23] sm:text-5xl">
            Your data. <span className="text-[#2563EB]">Your rules.</span>
          </h2>
          <p className="mt-2 text-sm text-[#6d727e]">
            Control and clarity before scope commitment. Analysis sends your request to the API; nothing is automatically sent to your client.
          </p>
        </motion.div>

        <div className="mt-8 space-y-3">
          {[
            {
              icon: CheckCircle2,
              title: "Draft vs approved labeling",
              desc: "Every export (PDF, HTML, Markdown, JSON) is stamped with its version number and Draft or Approved status, with a visible DRAFT watermark until you approve. Version history stays locally in your browser, and shared links are server-backed, expiring, and revocable.",
            },
            {
              icon: ShieldCheck,
              title: "Evidence validation",
              desc: "The backend checks candidate evidence against request text. Review every item; automated checks cannot guarantee semantic accuracy.",
            },
            {
              icon: EyeOff,
              title: "Local browser history & revocable shares",
              desc: "Projects, version history (including your request text), and the Decision Ledger persist in this browser's localStorage until you clear them. Default #/s/ share links are server-backed, expiring, and revocable; only older legacy #/share/ links embed data in the URL hash and cannot be revoked.",
            },
            {
              icon: Lock,
              title: "No sign-in required",
              desc: "Use the editor without an account. Do not paste confidential client information.",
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
      <section id="faq" className="mx-auto max-w-4xl scroll-mt-[94px] px-4 py-12 sm:px-6 md:py-16">
        <div className="text-center">
          <span
            data-section-pill
            className="inline-flex items-center gap-1.5 rounded-full border border-[#C3C6D7]/70 bg-white px-4 py-1 text-xs font-semibold text-[#2563EB] shadow-2xs"
          >
            Questions
          </span>
          <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-[#191B23] sm:text-5xl">
            The <span className="text-[#2563EB]">short</span> answers.
          </h2>
        </div>

        <div className="mt-9 space-y-3.5">
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            const panelId = `faq-panel-${idx}`;
            return (
              <div
                key={item.q}
                className="stitch-blue-banner rounded-[20px] shadow-[0_10px_28px_rgba(4,57,94,0.14)] transition-shadow hover:shadow-[0_14px_34px_rgba(4,57,94,0.2)]"
              >
                <div
                  aria-hidden="true"
                  className="stitch-orb-a pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-[#60A5FA]/35 blur-2xl"
                />
                <div
                  aria-hidden="true"
                  className="stitch-orb-b pointer-events-none absolute -bottom-12 -left-10 h-32 w-32 rounded-full bg-[#3B82F6]/30 blur-2xl"
                />

                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                  className="relative z-10 flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-white sm:px-6 sm:py-5 sm:text-[15px]"
                >
                  <span className="leading-snug">{item.q}</span>
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
                      isOpen
                        ? "bg-white text-[#2563EB] shadow-sm"
                        : "border border-white/30 bg-white/15 text-white"
                    }`}
                  >
                    {isOpen ? (
                      <Minus className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    )}
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      id={panelId}
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.25 }}
                      className="relative z-10 overflow-hidden"
                    >
                      <div className="px-4 pb-4 sm:px-5 sm:pb-5">
                        <div className="rounded-[14px] bg-white/95 px-5 py-4 text-xs leading-relaxed text-[#434655] shadow-sm sm:text-sm">
                          {item.a}
                        </div>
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
      <footer className="relative overflow-hidden border-t border-[#C3C6D7]/60 bg-[#fbfbfc]">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 text-xs text-[#6d727e] sm:grid-cols-4 sm:px-6">
            <div>
              <BrandLogo size="sm" />
              <p className="mt-2.5 leading-relaxed">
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
                <li>Expiring, revocable share links</li>
                <li>Clearable local history</li>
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
