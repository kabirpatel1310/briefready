import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  MinusCircle,
} from 'lucide-react';
import { humanizeTopic } from '../api/briefreadyApi';
import { SHARE_WARNING_TEXT } from '../utils/shareLink';
import { StatusBadge } from './StatusBadge';
import type { ProjectBriefData } from '../types/brief';

interface ShareViewProps {
  brief: ProjectBriefData;
}

export function ShareView({ brief }: ShareViewProps) {
  const confirmedFields = brief.fields.filter((f) => f.status === 'confirmed');
  const openFields = brief.fields.filter((f) => f.status !== 'confirmed');

  return (
    <div className="max-w-[960px] w-full mx-auto px-gutter-md md:px-page-margin py-8 md:py-12 flex flex-col gap-gutter-lg">
      <div className="print-hidden flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-surface-container-high border border-outline font-label text-label-sm font-semibold text-on-surface uppercase">
          <Eye className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
          <span>Shared Brief · Read-only</span>
        </span>
        <a
          href="#/"
          className="inline-flex items-center gap-1.5 font-label text-label-md font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to BriefReady</span>
        </a>
      </div>

      <p className="print-hidden rounded-md bg-unclear-container/30 border border-unclear/40 px-4 py-3 flex items-start gap-2 font-body text-body-sm text-on-surface">
        <AlertTriangle className="w-4 h-4 text-unclear shrink-0 mt-0.5" aria-hidden="true" />
        <span>{SHARE_WARNING_TEXT}</span>
      </p>

      <article className="glass-panel border border-outline rounded-lg p-6 md:p-8 flex flex-col gap-gutter-xl">
        <header className="border-b border-outline-variant pb-5 flex flex-col gap-2">
          <span className="font-mono text-mono-sm font-bold text-primary uppercase">
            Approved Project Brief
          </span>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg font-bold text-on-surface">
            {brief.title || 'Project Brief'}
          </h1>
        </header>

        {/* Confirmed Scope */}
        <section className="flex flex-col gap-3">
          <h2 className="font-headline text-headline-sm font-semibold text-on-surface">
            Confirmed Scope
          </h2>
          {confirmedFields.length > 0 ? (
            <div className="flex flex-col gap-3">
              {confirmedFields.map((field, idx) => (
                <div
                  key={`${field.name}-${idx}`}
                  className="bg-confirmed-container/35 border border-confirmed/35 rounded-md p-4 flex flex-col gap-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-label text-label-md font-semibold text-on-surface">
                      {field.name}
                    </span>
                    <StatusBadge status="confirmed" compact />
                  </div>
                  <p className="font-body text-body-md text-on-surface">{field.value}</p>
                  {field.quote && (
                    <p className="font-mono text-mono-sm text-on-surface-variant">
                      Quote: &ldquo;{field.quote}&rdquo;
                    </p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="font-body text-body-sm text-on-surface-variant">To be confirmed</p>
          )}
        </section>

        {/* Explicit Exclusions */}
        <section className="flex flex-col gap-3">
          <h2 className="font-headline text-headline-sm font-semibold text-on-surface">
            Explicit Exclusions
          </h2>
          {brief.exclusions.length > 0 ? (
            <ul className="space-y-2">
              {brief.exclusions.map((excl, idx) => (
                <li
                  key={`${excl.topic}-${idx}`}
                  className="bg-excluded-container/45 border border-outline rounded-md p-4 flex flex-col gap-1"
                >
                  <div className="flex items-center gap-2">
                    <MinusCircle className="w-4 h-4 text-excluded shrink-0" aria-hidden="true" />
                    <span className="font-body text-body-md text-on-surface">{excl.text}</span>
                  </div>
                  {excl.quote && (
                    <p className="font-mono text-mono-sm text-on-surface-variant">
                      Quote: &ldquo;{excl.quote}&rdquo;
                    </p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="font-body text-body-sm text-on-surface-variant">
              None stated in original request.
            </p>
          )}
        </section>

        {/* Deliverables Checklist */}
        <section className="flex flex-col gap-3">
          <h2 className="font-headline text-headline-sm font-semibold text-on-surface">
            Deliverables Checklist
          </h2>
          {brief.checklist.length > 0 ? (
            <ul className="space-y-2">
              {brief.checklist.map((item, idx) => (
                <li
                  key={`${item.item}-${idx}`}
                  className="flex items-center gap-2.5 bg-surface/65 border border-outline rounded-sm px-4 py-2.5"
                >
                  <CheckCircle2 className="w-4 h-4 text-confirmed shrink-0" aria-hidden="true" />
                  <span className="font-body text-body-md text-on-surface">{item.item}</span>
                  <span className="ml-auto font-label text-[11px] font-semibold uppercase text-confirmed">
                    Confirmed
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="font-body text-body-sm text-on-surface-variant">To be confirmed</p>
          )}
        </section>

        {/* Open Decisions */}
        <section className="flex flex-col gap-3">
          <h2 className="font-headline text-headline-sm font-semibold text-on-surface">
            Open Decisions (To Be Confirmed)
          </h2>
          {openFields.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {openFields.map((field, idx) => (
                <div
                  key={`${field.name}-${idx}`}
                  className="bg-surface/65 border border-outline rounded-md p-4 flex flex-col gap-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-label text-label-md font-semibold text-on-surface">
                      {field.name}
                    </span>
                    <StatusBadge status={field.status} compact />
                  </div>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    {field.value.trim() || 'To be confirmed'}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="font-body text-body-sm text-on-surface-variant">None identified.</p>
          )}
        </section>

        {brief.needs_clarification.length > 0 && (
          <section className="flex flex-col gap-2 bg-unclear-container/25 border border-unclear/35 rounded-md p-4">
            <h2 className="font-label text-label-sm font-semibold text-unclear uppercase">
              Needs Clarification
            </h2>
            <ul className="space-y-1 font-body text-body-sm text-on-surface-variant">
              {brief.needs_clarification.map((item, idx) => (
                <li key={`${item.topic}-${idx}`}>
                  <span className="font-semibold text-on-surface">
                    {humanizeTopic(item.topic)}:
                  </span>{' '}
                  {item.note}
                </li>
              ))}
            </ul>
          </section>
        )}
      </article>
    </div>
  );
}

export function ShareErrorView({ message }: { message: string }) {
  return (
    <section className="max-w-[640px] w-full mx-auto px-gutter-md py-16 flex flex-col gap-5">
      <div
        role="alert"
        className="glass-panel border border-missing/50 rounded-lg p-6 sm:p-8 flex flex-col gap-4"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-missing shrink-0 mt-0.5" aria-hidden="true" />
          <div className="flex flex-col gap-1.5">
            <h1 className="font-headline text-headline-sm font-semibold text-on-surface">
              Share link could not be opened
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">{message}</p>
          </div>
        </div>
        <div className="pt-3 border-t border-outline-variant">
          <a
            href="#/"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[8px] bg-primary text-on-primary font-label text-label-md font-semibold hover:opacity-95"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to BriefReady</span>
          </a>
        </div>
      </div>
    </section>
  );
}
