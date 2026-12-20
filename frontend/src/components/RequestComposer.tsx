import { motion } from 'framer-motion';
import { ShieldCheck, Sparkles, X } from 'lucide-react';
import { forwardRef } from 'react';
import { EXAMPLE_REQUESTS } from '../data/examples';

const MAX_CHARS = 5000;
const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

interface RequestComposerProps {
  value: string;
  selectedExampleId: string | null;
  validationMessage: string | null;
  isSubmitting: boolean;
  onChange: (value: string) => void;
  onLoadExample: (id: string, text: string) => void;
  onClear: () => void;
  onSubmit: () => void;
}

const DOT_CLASS = {
  confirmed: 'bg-primary',
  unclear: 'bg-unclear',
  excluded: 'bg-excluded',
} as const;

const HOVER_BORDER_CLASS = {
  confirmed: 'hover:border-primary/70',
  unclear: 'hover:border-unclear/70',
  excluded: 'hover:border-excluded/70',
} as const;

export const RequestComposer = forwardRef<HTMLTextAreaElement, RequestComposerProps>(
  function RequestComposer(
    {
      value,
      selectedExampleId,
      validationMessage,
      isSubmitting,
      onChange,
      onLoadExample,
      onClear,
      onSubmit,
    },
    ref,
  ) {
    const remaining = MAX_CHARS - value.length;
    const isOverLimit = value.length > MAX_CHARS;
    const isNearLimit = !isOverLimit && remaining <= 250;
    const activeError = isOverLimit
      ? `Request exceeds the ${MAX_CHARS} character limit.`
      : validationMessage;
    const describedBy = activeError ? 'composer-validation' : 'privacy-notice';

    return (
      <motion.section
        id="composer-section"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.14, ease: EASE_OUT_EXPO }}
        className="max-w-[1360px] w-full mx-auto px-gutter-md md:px-page-margin py-10 md:py-14"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
          className="glass-panel border border-outline rounded-lg p-5 sm:p-6 md:p-8 flex flex-col gap-gutter-lg relative overflow-hidden"
        >
          {/* Thin illuminated top gradient border */}
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-secondary/70 via-primary/80 to-tertiary/70" />

          {/* Header + Live Character Counter */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-sm">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="request-input"
                className="font-headline text-headline-md font-semibold text-on-surface"
              >
                Client request composer
              </label>
              <p className="font-body text-body-sm text-on-surface-variant">
                Paste an email, Slack message, or discovery note to extract evidence-backed scope.
              </p>
            </div>
            <span
              id="char-counter"
              aria-live="polite"
              className={`font-mono text-mono-md tabular-nums self-start sm:self-auto ${
                isOverLimit
                  ? 'text-missing font-semibold'
                  : isNearLimit
                    ? 'text-unclear'
                    : 'text-on-surface-variant'
              }`}
            >
              {value.length} / {MAX_CHARS}
            </span>
          </div>

          {/* Spacious Textarea */}
          <div className="flex flex-col gap-2">
            <textarea
              ref={ref}
              id="request-input"
              rows={5}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder="Paste your client's project request here..."
              aria-describedby={describedBy}
              aria-invalid={Boolean(activeError)}
              className={`w-full rounded-[8px] bg-surface/85 border p-4 md:p-5 font-body text-body-lg text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-2 resize-y min-h-[160px] transition-shadow duration-150 ${
                isOverLimit
                  ? 'border-missing focus:border-missing focus:ring-missing/40'
                  : 'border-outline focus:border-primary focus:ring-primary/40'
              }`}
            />
          </div>

          {/* Example Request Chips + Clear */}
          <div className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <span className="font-label text-label-sm font-semibold text-on-surface-variant uppercase mr-1">
                Examples:
              </span>

              {EXAMPLE_REQUESTS.map((example) => {
                const isSelected = selectedExampleId === example.id;
                return (
                  <button
                    key={example.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onLoadExample(example.id, example.text)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container-high border font-label text-label-md font-semibold transition-[color,border-color,box-shadow] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                      isSelected
                        ? 'border-primary text-primary ring-1 ring-primary/40'
                        : `border-outline text-on-surface ${HOVER_BORDER_CLASS[example.accent]}`
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${DOT_CLASS[example.accent]}`}
                      aria-hidden="true"
                    />
                    <span>{example.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onClear}
              disabled={!value}
              className="inline-flex items-center gap-1 font-label text-label-md font-semibold text-on-surface-variant hover:text-on-surface disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm px-1.5 py-0.5"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>

          {/* Privacy Notice & Prominent Generate Brief CTA */}
          <div className="pt-4 border-t border-outline-variant flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
            <div className="flex items-start md:items-center gap-2 text-on-surface-variant">
              <ShieldCheck
                className="w-[18px] h-[18px] text-primary shrink-0 mt-0.5 md:mt-0"
                aria-hidden="true"
              />
              <p id="privacy-notice" className="font-body text-body-sm text-on-surface-variant">
                Do not paste confidential client data. Text is processed for this session and not
                stored.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
              {activeError && (
                <p
                  id="composer-validation"
                  role="alert"
                  className="font-body text-body-sm text-missing"
                >
                  {activeError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting || isOverLimit}
                aria-describedby={activeError ? 'composer-validation' : undefined}
                className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-[8px] bg-gradient-to-r from-primary to-tertiary text-on-primary font-label text-label-lg font-semibold transition-[opacity,transform,box-shadow] duration-150 hover:opacity-95 hover:shadow-[0_0_28px_-6px_rgba(34,230,193,0.55)] active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface shrink-0"
              >
                <Sparkles className="w-[18px] h-[18px]" aria-hidden="true" />
                <span>{isSubmitting ? 'Analyzing...' : 'Generate Brief'}</span>
              </button>
            </div>
          </div>
        </form>
      </motion.section>
    );
  },
);
