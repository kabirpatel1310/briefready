import { ArrowRight, FileText, PlusCircle } from 'lucide-react';

interface WorkspaceEmptyStateProps {
  onGoToComposer: () => void;
  onOpenSample: () => void;
}

export function WorkspaceEmptyState({
  onGoToComposer,
  onOpenSample,
}: WorkspaceEmptyStateProps) {
  return (
    <section
      aria-labelledby="empty-workspace-title"
      className="max-w-[1360px] w-full mx-auto px-gutter-md md:px-page-margin py-16 md:py-24 flex justify-center"
    >
      <div className="glass-panel border border-outline rounded-lg p-8 md:p-10 max-w-xl w-full flex flex-col items-center text-center gap-6 relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/60 to-secondary/50" />

        <span className="font-label text-label-sm font-semibold text-excluded bg-excluded-container border border-excluded/35 px-2.5 py-1 rounded-sm uppercase">
          Empty State
        </span>

        <div className="w-14 h-14 rounded-full bg-surface-container-high border border-outline flex items-center justify-center">
          <FileText className="w-7 h-7 text-on-surface-variant" aria-hidden="true" />
        </div>

        <div className="flex flex-col gap-2">
          <h1
            id="empty-workspace-title"
            className="font-headline text-headline-md font-semibold text-on-surface"
          >
            No brief generated yet
          </h1>
          <p className="font-body text-body-md text-on-surface-variant text-pretty">
            Paste a client email, Slack message, or scope note to extract confirmed scope,
            ambiguities, and follow-up questions.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full pt-2 border-t border-outline-variant">
          <button
            type="button"
            onClick={onGoToComposer}
            className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[8px] bg-primary text-on-primary font-label text-label-lg font-semibold hover:opacity-92 transition-opacity cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <PlusCircle className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Paste Client Request</span>
          </button>

          <button
            type="button"
            onClick={onOpenSample}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-[8px] bg-surface-container-high border border-outline hover:border-primary/70 text-on-surface font-label text-label-lg font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span>Design Sample</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
