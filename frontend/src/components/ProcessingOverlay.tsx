import { motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Circle, Dot, X } from 'lucide-react';
import { PrismVisualization } from './PrismVisualization';

export type ProcessingStage = 1 | 2 | 3 | 4;

interface ProcessingOverlayProps {
  stage: ProcessingStage;
  requestPreview: string;
  isSlow?: boolean;
  settledMode?: 'llm' | 'rules_only' | null;
  rulesWarning?: string;
  reduceMotion?: boolean;
  onCancel: () => void;
}

const PIPELINE_STAGES: { id: ProcessingStage; label: string }[] = [
  { id: 1, label: 'Reading the wording' },
  { id: 2, label: 'Checking quotes' },
  { id: 3, label: 'Finding missing decisions' },
  { id: 4, label: 'Building your brief' },
];

export function ProcessingOverlay({
  stage,
  requestPreview,
  isSlow = false,
  settledMode = null,
  rulesWarning,
  reduceMotion = false,
  onCancel,
}: ProcessingOverlayProps) {
  const currentLabel =
    PIPELINE_STAGES.find((s) => s.id === stage)?.label ?? PIPELINE_STAGES[0].label;

  return (
    <motion.section
      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduceMotion ? undefined : { opacity: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.4, ease: [0.16, 1, 0.3, 1] }}
      aria-labelledby="processing-title"
      className="max-w-[1360px] w-full mx-auto px-gutter-md md:px-page-margin py-10 md:py-16 flex flex-col gap-gutter-lg"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
        <div>
          <span className="font-mono text-mono-sm font-bold text-primary uppercase">
            Live Analysis · Session-only
          </span>
          <h1
            id="processing-title"
            className="font-headline text-headline-lg-mobile md:text-headline-lg font-bold text-on-surface mt-1"
          >
            Refracting your client request
          </h1>
          <p className="font-body text-body-sm text-on-surface-variant mt-1 max-w-prose truncate">
            Input: &ldquo;{requestPreview.slice(0, 110)}
            {requestPreview.length > 110 ? '…' : ''}&rdquo;
          </p>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[8px] bg-surface-container-high border border-outline hover:border-primary/60 font-label text-label-md font-semibold text-on-surface transition-colors cursor-pointer self-start sm:self-auto"
        >
          <X className="w-4 h-4" aria-hidden="true" />
          <span>Cancel</span>
        </button>
      </div>

      <div className="glass-panel border border-outline rounded-lg p-5 sm:p-6 md:p-8 relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/80 to-secondary/70" />

        <div className="flex flex-col gap-gutter-lg">
          {/* Central SVG Prism (four status beams, or single amber beam in rules_only) */}
          <PrismVisualization
            mode="processing"
            activeStage={stage}
            settledMode={settledMode}
            reduceMotion={reduceMotion}
          />

          {/* Only the current stage is announced via aria-live="polite" */}
          <div className="flex flex-col items-center text-center gap-2">
            <p
              role="status"
              aria-live="polite"
              data-testid="current-stage-announcement"
              className="font-headline text-headline-sm font-semibold text-on-surface"
            >
              {currentLabel}
            </p>

            {isSlow && !settledMode && (
              <p
                role="status"
                aria-live="polite"
                className="font-body text-body-sm text-unclear inline-flex items-center gap-1.5"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Still working. The AI is slow right now.</span>
              </p>
            )}

            {settledMode === 'rules_only' && (
              <p
                role="status"
                className="font-body text-body-sm text-unclear bg-unclear-container/40 border border-unclear/40 rounded-sm px-3 py-1.5 inline-flex items-center gap-1.5"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {rulesWarning || 'AI analysis unavailable. Showing rule-based fallback results.'}
                </span>
              </p>
            )}
          </div>

          {/* Static visual stage strip (outside aria-live so only current stage is announced) */}
          <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {PIPELINE_STAGES.map((item) => {
              const isDone = item.id < stage;
              const isActive = item.id === stage;

              return (
                <li
                  key={item.id}
                  className={`flex items-center gap-2.5 p-3.5 rounded-md border ${
                    isDone
                      ? 'bg-confirmed-container/50 border-primary/40'
                      : isActive
                        ? 'bg-surface-container-high border-primary card-illuminated-confirmed'
                        : 'bg-surface-container/60 border-outline-variant'
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2
                      className="w-4 h-4 text-primary shrink-0"
                      aria-hidden="true"
                    />
                  ) : isActive ? (
                    <Dot
                      className="w-6 h-6 -m-1 text-primary shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      className="w-4 h-4 text-on-surface-variant shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={`font-label text-label-md font-semibold ${
                      isDone || isActive ? 'text-on-surface' : 'text-on-surface-variant'
                    }`}
                  >
                    {item.label}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </motion.section>
  );
}
