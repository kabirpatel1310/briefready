import { AlertTriangle, ArrowLeft, ArrowRight, RefreshCw } from 'lucide-react';
import type { AnalysisErrorState } from '../types/brief';

interface WorkspaceErrorStateProps {
  error: AnalysisErrorState;
  savedRequest: string;
  onRetry: () => void;
  onEditInput: () => void;
  onOpenSample: () => void;
}

export function WorkspaceErrorState({
  error,
  savedRequest,
  onRetry,
  onEditInput,
  onOpenSample,
}: WorkspaceErrorStateProps) {
  return (
    <section
      aria-labelledby="error-state-title"
      className="max-w-[1360px] w-full mx-auto px-gutter-md md:px-page-margin py-12 md:py-20 flex justify-center"
    >
      <div className="glass-panel border border-missing/50 rounded-lg p-6 sm:p-8 max-w-2xl w-full flex flex-col gap-6 relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-missing/85 to-transparent" />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-label text-label-sm font-semibold text-on-missing-container bg-missing-container border border-missing/40 px-2.5 py-1 rounded-sm uppercase">
            Error · Recoverable
          </span>
          {error.statusCode && (
            <span className="font-mono text-mono-sm text-missing">HTTP {error.statusCode}</span>
          )}
        </div>

        <div
          role="alert"
          className="rounded-md bg-missing-container/55 border border-missing/40 p-5 flex flex-col gap-2"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-missing shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex flex-col gap-1.5">
              <h1
                id="error-state-title"
                className="font-headline text-headline-sm font-semibold text-on-surface"
              >
                {error.title}
              </h1>
              <p className="font-body text-body-md text-on-surface-variant text-pretty">
                {error.message}
              </p>
              {error.detail && (
                <p className="font-mono text-[12px] leading-relaxed text-on-surface-variant/90 bg-surface/70 border border-outline rounded-sm px-3 py-2 mt-1 break-words">
                  {error.detail}
                </p>
              )}
            </div>
          </div>
        </div>

        {savedRequest.trim() && (
          <div className="flex flex-col gap-1.5">
            <span className="font-mono text-[11px] font-bold text-on-surface-variant uppercase">
              Preserved Client Request ({savedRequest.length} chars)
            </span>
            <p className="font-body text-body-sm text-on-surface bg-surface/75 border border-outline rounded-sm p-3 line-clamp-3">
              {savedRequest}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-outline-variant">
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[8px] bg-missing-container text-on-missing-container border border-missing/60 hover:border-missing font-label text-label-lg font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-missing"
          >
            <RefreshCw className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Retry</span>
          </button>

          <button
            type="button"
            onClick={onEditInput}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-[8px] bg-surface-container-high border border-outline hover:border-primary/60 text-on-surface font-label text-label-lg font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Edit Input</span>
          </button>

          <button
            type="button"
            onClick={onOpenSample}
            className="sm:ml-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 font-label text-label-md font-semibold text-primary hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm"
          >
            <span>Preview Design Sample (Static)</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
