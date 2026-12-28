import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  GitBranch,
  HelpCircle,
  ShieldAlert,
  X,
} from "lucide-react";

/**
 * Fully isolated synthetic walkthrough modal.
 * Never reads or writes real projects, localStorage, Decision Ledger, or backend shares.
 */
const DEMO_STEPS = [
  {
    id: "raw",
    label: "1. Raw message",
    icon: FlaskConical,
    title: "Start from a messy client note",
    body: "Imagine a client sends this quick WhatsApp message. BriefReady keeps the original text verbatim so every claim can be traced back to a quote.",
    quote:
      "Build a 3-page website for my bakery. Online orders maybe later. No blog. Launch sometime next month?",
  },
  {
    id: "extract",
    label: "2. Facts vs gaps",
    icon: CheckCircle2,
    title: "Separate confirmed facts, exclusions, and uncertainty",
    body: "Instead of guessing, each statement is labeled honestly:",
    items: [
      { badge: "Confirmed", tone: "emerald", text: "3-page website — quote: \"3-page website\"" },
      { badge: "Excluded", tone: "rose", text: "Blog — quote: \"No blog.\"" },
      { badge: "Unclear", tone: "amber", text: "Online orders — quote: \"Online orders maybe later.\"" },
      { badge: "Unclear", tone: "amber", text: "Launch date — quote: \"Launch sometime next month?\"" },
    ],
  },
  {
    id: "deps",
    label: "3. Dependencies",
    icon: GitBranch,
    title: "See what blocks what before committing",
    body: "Before you approve scope, BriefReady surfaces dependencies and ranked questions so you resolve the highest-impact gaps first.",
    items: [
      { badge: "Question P1", tone: "blue", text: "Are online orders included in v1 or deferred to phase 2?" },
      { badge: "Dependency", tone: "slate", text: "Online orders → Payment setup & order notifications" },
      { badge: "Readiness", tone: "amber", text: "Needs clarification before final approval" },
    ],
  },
  {
    id: "version",
    label: "4. Version & share",
    icon: ShieldAlert,
    title: "Approve v1, edit as draft v2, and share safely",
    body: "Approving locks v1 as Approved. Any later edit creates a new Draft version so history stays auditable. When sharing, you choose which fields are visible via a revocable server-backed link.",
    items: [
      { badge: "v1 · Approved", tone: "emerald", text: "Snapshot locked with quote provenance" },
      { badge: "v2 · Draft", tone: "amber", text: "Changes show a diff before re-approval" },
      { badge: "Share", tone: "blue", text: "Hidden fields are redacted server-side; links can be revoked" },
    ],
  },
];

const BADGE_CLASSES = {
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-800",
  amber: "border-amber-200 bg-amber-50 text-amber-800",
  rose: "border-rose-200 bg-rose-50 text-rose-800",
  blue: "border-blue-200 bg-blue-50 text-blue-800",
  slate: "border-slate-200 bg-slate-100 text-slate-700",
};

export default function GuidedDemoModal({ open, onClose }) {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
    function onKeyDown(e) {
      if (e.key === "Escape") onClose?.();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const step = DEMO_STEPS[stepIndex];
  const Icon = step.icon || HelpCircle;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === DEMO_STEPS.length - 1;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guided-demo-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="relative w-full max-w-2xl rounded-[24px] border border-[#E2E8F0] bg-white p-6 shadow-[0_24px_70px_rgba(15,23,42,0.28)] sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold text-[#1D4ED8]">
              <FlaskConical className="h-3 w-3" aria-hidden="true" />
              Synthetic demo · Not saved
            </span>
            <h2 id="guided-demo-title" className="mt-2 text-lg font-extrabold text-[#0F172A] sm:text-xl">
              {step.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guided demo"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] transition hover:bg-slate-100 hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Demo steps">
          {DEMO_STEPS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={idx === stepIndex}
              onClick={() => setStepIndex(idx)}
              className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed] ${
                idx === stepIndex
                  ? "bg-[#0F172A] text-white"
                  : "bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="mt-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
          <div className="flex items-start gap-2.5">
            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#0876ed]" aria-hidden="true" />
            <p className="text-xs leading-relaxed text-[#334155] sm:text-sm">{step.body}</p>
          </div>

          {step.quote && (
            <blockquote className="mt-3 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-xs italic leading-relaxed text-[#0F172A] sm:text-sm">
              &ldquo;{step.quote}&rdquo;
            </blockquote>
          )}

          {step.items && (
            <ul className="mt-3 space-y-2">
              {step.items.map((item) => (
                <li
                  key={`${item.badge}-${item.text}`}
                  className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A]"
                >
                  <span
                    className={`inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                      BADGE_CLASSES[item.tone] || BADGE_CLASSES.slate
                    }`}
                  >
                    {item.badge}
                  </span>
                  <span>{item.text}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <p className="mt-3 text-[11px] text-[#64748B]">
          This walkthrough uses synthetic example data only. It does not touch your projects, browser storage, Decision Ledger, or share links.
        </p>

        <div className="mt-5 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={isFirst}
            onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#334155] transition hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back</span>
          </button>

          {isLast ? (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#0876ed] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#0663c7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
            >
              <span>Done — start my brief</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStepIndex((i) => Math.min(DEMO_STEPS.length - 1, i + 1))}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#0876ed] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#0663c7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
            >
              <span>Next step</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
