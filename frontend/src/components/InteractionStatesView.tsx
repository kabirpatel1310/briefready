import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Circle,
  Copy,
  FileText,
  Inbox,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { PrismVisualization } from './PrismVisualization';
import { StatusBadge } from './StatusBadge';

interface InteractionStatesViewProps {
  onGoToComposer: () => void;
  onOpenSample: () => void;
}

const STAGE_COPIES: Record<1 | 2 | 3, string> = {
  1: 'Tokenizing the client message and mapping exact source phrase indices.',
  2: 'Grouping explicit requirements, ambiguous phrasing, and missing scope decisions.',
  3: 'Assembling the editable brief sections and prioritizing client questions.',
};

const PIPELINE = [
  {
    id: 1 as const,
    title: '1. Reading the request',
    desc: 'Tokenizing client wording and preserving exact source quotes.',
  },
  {
    id: 2 as const,
    title: '2. Organizing requirements',
    desc: 'Separating confirmed items from unclear terms and missing gaps.',
  },
  {
    id: 3 as const,
    title: '3. Preparing the brief',
    desc: 'Drafting editable brief sections and prioritized client questions.',
  },
];

export function InteractionStatesView({
  onGoToComposer,
  onOpenSample,
}: InteractionStatesViewProps) {
  const [stage, setStage] = useState<1 | 2 | 3>(2);
  const [retryState, setRetryState] = useState<'idle' | 'retrying' | 'done'>('idle');

  const triggerRetry = () => {
    setRetryState('retrying');
    window.setTimeout(() => {
      setRetryState('done');
      window.setTimeout(() => setRetryState('idle'), 1600);
    }, 650);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      className="max-w-[1360px] w-full mx-auto px-gutter-md md:px-page-margin py-10 flex flex-col gap-12"
    >
      {/* Page Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md border-b border-outline-variant pb-6">
        <div className="flex flex-col gap-2">
          <span className="font-label text-label-sm font-semibold text-primary uppercase">
            System Interaction Spec
          </span>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg font-bold text-on-surface text-balance">
            Pipeline, Feedback &amp; Control States
          </h1>
          <p className="font-body text-body-md text-on-surface-variant max-w-prose text-pretty">
            Every state across the BriefReady request-to-brief flow, built with explicit status
            labels, keyboard focus rings, and verified contrast.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSample}
          className="inline-flex items-center gap-2 self-start md:self-auto px-4 py-2 rounded-[8px] bg-surface-container border border-outline hover:border-primary/60 font-label text-label-lg font-semibold text-on-surface transition-colors cursor-pointer"
        >
          <span>Open Sample Workspace</span>
          <ArrowRight className="w-4 h-4 text-primary" aria-hidden="true" />
        </button>
      </section>

      {/* 01 · PROCESSING STATE */}
      <section aria-labelledby="states-processing" className="flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-sm font-semibold text-primary uppercase">
              01 · Processing State
            </span>
            <h2
              id="states-processing"
              className="font-headline text-headline-md font-semibold text-on-surface"
            >
              Luminous Prism &amp; Stage Sequence
            </h2>
          </div>

          <div
            role="group"
            aria-label="Preview processing stage"
            className="inline-flex items-center gap-1 p-1 rounded-[8px] bg-surface-container border border-outline"
          >
            {([1, 2, 3] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={stage === s}
                onClick={() => setStage(s)}
                className={`px-3 py-1.5 rounded-sm font-label text-label-md font-semibold transition-colors cursor-pointer ${
                  stage === s
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Stage {s}
              </button>
            ))}
          </div>
        </div>

        <div className="glass-panel border border-outline rounded-lg p-5 sm:p-6 md:p-8 relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/70 to-secondary/60" />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
            <div className="lg:col-span-7">
              <PrismVisualization mode="processing" activeStage={stage} />
            </div>

            <div className="lg:col-span-5 flex flex-col gap-gutter-md" aria-live="polite">
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-md font-semibold text-on-surface-variant uppercase">
                  Current Pipeline Stage
                </span>
                <p className="font-body text-body-md text-on-surface">{STAGE_COPIES[stage]}</p>
              </div>

              <ol className="flex flex-col gap-3">
                {PIPELINE.map((item) => {
                  const done = item.id < stage;
                  const active = item.id === stage;
                  return (
                    <li
                      key={item.id}
                      className={`flex items-start gap-3 p-4 rounded-md border ${
                        done
                          ? 'bg-confirmed-container/60 border-primary/40'
                          : active
                            ? 'bg-surface-container-high border-primary card-illuminated-confirmed'
                            : 'bg-surface-container/60 border-outline-variant'
                      }`}
                    >
                      {done ? (
                        <CheckCircle2 className="w-5 h-5 text-primary mt-0.5 shrink-0" />
                      ) : active ? (
                        <RefreshCw className="w-5 h-5 text-primary mt-0.5 shrink-0 animate-spin" />
                      ) : (
                        <Circle className="w-5 h-5 text-on-surface-variant mt-0.5 shrink-0" />
                      )}
                      <div className="flex flex-col gap-0.5 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-title text-title-md font-semibold ${
                              done || active ? 'text-on-surface' : 'text-on-surface-variant'
                            }`}
                          >
                            {item.title}
                          </span>
                          <span
                            className={`font-mono text-[11px] font-bold uppercase ${
                              done || active ? 'text-primary' : 'text-on-surface-variant'
                            }`}
                          >
                            {done ? 'Done' : active ? 'In progress' : 'Queued'}
                          </span>
                        </div>
                        <span className="font-body text-body-sm text-on-surface-variant">
                          {item.desc}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* 02 · WORKSPACE OUTCOME STATES */}
      <section aria-labelledby="states-outcome" className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-1">
          <span className="font-label text-label-sm font-semibold text-primary uppercase">
            02 · Workspace Outcome States
          </span>
          <h2
            id="states-outcome"
            className="font-headline text-headline-md font-semibold text-on-surface"
          >
            Empty, Recoverable Error &amp; Completed States
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg items-stretch">
          {/* Empty */}
          <article className="glass-panel border border-outline rounded-lg p-6 flex flex-col justify-between gap-gutter-lg h-full">
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm font-semibold text-excluded bg-excluded-container px-2.5 py-1 rounded-sm uppercase">
                  Empty State
                </span>
                <Inbox className="w-5 h-5 text-excluded" aria-hidden="true" />
              </div>
              <div className="rounded-md border border-dashed border-outline p-5 bg-surface/60 flex flex-col items-center text-center gap-3">
                <div className="w-11 h-11 rounded-full bg-surface-container-high border border-outline flex items-center justify-center">
                  <FileText className="w-5 h-5 text-on-surface-variant" aria-hidden="true" />
                </div>
                <h3 className="font-headline text-headline-sm font-semibold text-on-surface">
                  No brief generated yet
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Paste a client email, Slack message, or scope note to extract confirmed scope,
                  ambiguities, and follow-up questions.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onGoToComposer}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[8px] bg-surface-container-high border border-outline hover:border-primary/70 font-label text-label-lg font-semibold text-on-surface cursor-pointer"
            >
              <PlusCircle className="w-[18px] h-[18px] text-primary" aria-hidden="true" />
              <span>Paste Client Request</span>
            </button>
          </article>

          {/* Recoverable Error */}
          <article className="glass-panel border border-missing/50 rounded-lg p-6 flex flex-col justify-between gap-gutter-lg h-full relative overflow-hidden">
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-missing/80 to-transparent" />
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm font-semibold text-on-missing-container bg-missing-container border border-missing/40 px-2.5 py-1 rounded-sm uppercase">
                  Error · Recoverable
                </span>
                <AlertCircle className="w-5 h-5 text-missing" aria-hidden="true" />
              </div>
              <div
                role="alert"
                className="rounded-md bg-missing-container/60 border border-missing/40 p-4 flex flex-col gap-2"
              >
                <h3 className="font-title text-title-md font-semibold text-on-surface flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-missing" aria-hidden="true" />
                  <span>Analysis could not complete</span>
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  The backend endpoint could not be reached. Your pasted client message is
                  preserved in this session.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 pt-2 border-t border-outline-variant">
              <button
                type="button"
                onClick={triggerRetry}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[8px] bg-missing-container text-on-missing-container border border-missing/60 hover:border-missing font-label text-label-lg font-semibold cursor-pointer"
              >
                <RefreshCw
                  className={`w-[18px] h-[18px] ${retryState === 'retrying' ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>
                  {retryState === 'retrying'
                    ? 'Retrying...'
                    : retryState === 'done'
                      ? 'Demo Reset'
                      : 'Retry'}
                </span>
              </button>
              <button
                type="button"
                onClick={onGoToComposer}
                className="inline-flex items-center justify-center px-3 py-2 rounded-[8px] bg-surface-container-high border border-outline hover:border-primary/60 font-label text-label-lg font-semibold text-on-surface cursor-pointer"
              >
                Edit Input
              </button>
            </div>
          </article>

          {/* Completed */}
          <article className="glass-panel completed-cyan-glow border border-primary/50 rounded-lg p-6 flex flex-col justify-between gap-gutter-lg h-full relative overflow-hidden">
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary to-secondary/70" />
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm font-semibold text-on-confirmed-container bg-confirmed-container border border-primary/40 px-2.5 py-1 rounded-sm uppercase">
                  Completed · Ready
                </span>
                <ShieldCheck className="w-5 h-5 text-primary" aria-hidden="true" />
              </div>
              <div className="rounded-md bg-confirmed-container/50 border border-primary/35 p-4 flex flex-col gap-2.5">
                <h3 className="font-title text-title-md font-semibold text-on-surface">
                  Brief ready for client review
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Design sample shows 1 confirmed requirement, 2 unclear phrases, and 4 missing
                  decisions needing confirmation.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <StatusBadge status="confirmed" label="1 Confirmed" compact />
                  <StatusBadge status="unclear" label="2 Unclear" compact />
                  <StatusBadge status="missing" label="4 Missing" compact />
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenSample}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[8px] bg-primary text-on-primary hover:opacity-92 font-label text-label-lg font-semibold cursor-pointer"
            >
              <ArrowRight className="w-[18px] h-[18px]" aria-hidden="true" />
              <span>Open Editable Brief</span>
            </button>
          </article>
        </div>
      </section>

      {/* 03 · CONTROL STATES */}
      <section aria-labelledby="states-controls" className="flex flex-col gap-gutter-lg pb-8">
        <div className="flex flex-col gap-1">
          <span className="font-label text-label-sm font-semibold text-primary uppercase">
            03 · Interactive Control States
          </span>
          <h2
            id="states-controls"
            className="font-headline text-headline-md font-semibold text-on-surface"
          >
            Selected Evidence, Focused Input &amp; Button States
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
          <div className="lg:col-span-6 glass-panel border border-outline rounded-lg p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-outline-variant pb-3">
              <span className="font-label text-label-sm font-semibold text-primary uppercase">
                Selected Evidence Trace
              </span>
              <span className="font-mono text-mono-sm text-on-surface-variant">
                Active Selection
              </span>
            </div>

            <div className="rounded-md bg-surface/80 border border-outline p-4">
              <p className="font-body text-body-lg text-on-surface leading-relaxed">
                &ldquo;Build a{' '}
                <span className="px-1.5 py-0.5 rounded-sm bg-unclear-container/70 border-b-2 border-unclear text-on-surface">
                  modern
                </span>{' '}
                <span className="px-1.5 py-0.5 rounded-sm bg-confirmed-container border-b-2 border-primary text-primary font-semibold ring-1 ring-primary/50">
                  website
                </span>{' '}
                <span className="px-1.5 py-0.5 rounded-sm bg-unclear-container/70 border-b-2 border-unclear text-on-surface">
                  quickly
                </span>
                .&rdquo;
              </p>
            </div>

            <div className="flex justify-center -my-2" aria-hidden="true">
              <svg width="24" height="28" viewBox="0 0 24 28" fill="none">
                <line x1="12" y1="0" x2="12" y2="24" stroke="#22E6C1" strokeWidth="1.5" />
                <circle cx="12" cy="24" r="3" fill="#22E6C1" />
              </svg>
            </div>

            <div className="rounded-md bg-surface-container-high border border-primary/70 p-4 card-illuminated-confirmed flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <StatusBadge status="confirmed" compact />
                <span className="font-mono text-mono-sm text-primary">Source: &ldquo;website&rdquo;</span>
              </div>
              <p className="font-title text-title-md font-semibold text-on-surface">
                Website is requested.
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                Names the core deliverable explicitly.
              </p>
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col gap-gutter-lg">
            <div className="glass-panel border border-outline rounded-lg p-6 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="focused-demo-input"
                  className="font-label text-label-sm font-semibold text-primary uppercase"
                >
                  Focused Input State
                </label>
                <span className="font-mono text-mono-sm text-on-surface-variant">
                  31 / 5000 chars
                </span>
              </div>
              <textarea
                id="focused-demo-input"
                rows={2}
                readOnly
                value="Build a modern website quickly."
                className="w-full rounded-md bg-surface/90 border border-primary focused-input-ring px-4 py-3 font-body text-body-md text-on-surface focus:outline-none"
              />
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-body text-on-surface-variant">
                  2px #22E6C1 focus ring with subtle bloom
                </span>
                <span className="font-mono text-primary">WCAG AA</span>
              </div>
            </div>

            <div className="glass-panel border border-outline rounded-lg p-6 flex flex-col gap-4">
              <span className="font-label text-label-sm font-semibold text-primary uppercase border-b border-outline-variant pb-3">
                Button Resting &amp; Hover States
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <span className="font-mono text-[11px] text-on-surface-variant">
                    Primary · Resting
                  </span>
                  <div className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[8px] bg-primary text-on-primary font-label text-label-lg font-semibold">
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    <span>Generate Brief</span>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="font-mono text-[11px] text-primary">Primary · Hover</span>
                  <div className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[8px] bg-primary/90 text-on-primary font-label text-label-lg font-semibold shadow-[0_0_24px_-4px_rgba(34,230,193,0.55)]">
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    <span>Generate Brief</span>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="font-mono text-[11px] text-on-surface-variant">
                    Secondary · Resting
                  </span>
                  <div className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[8px] bg-surface-container-high border border-outline text-on-surface font-label text-label-lg font-semibold">
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    <span>Copy Brief</span>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="font-mono text-[11px] text-primary">Secondary · Hover</span>
                  <div className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[8px] bg-surface-container-high border border-primary/70 text-primary font-label text-label-lg font-semibold">
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    <span>Copy Brief</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </motion.div>
  );
}
