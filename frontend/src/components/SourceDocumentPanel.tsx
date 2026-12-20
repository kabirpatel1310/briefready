import { useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { buildSourceSegments } from '../utils/evidence';
import { StatusBadge } from './StatusBadge';
import type { EvidenceClaim, RequirementStatus } from '../types/brief';

interface SourceDocumentPanelProps {
  originalRequest: string;
  claims: EvidenceClaim[];
  selectedClaimId: string | null;
  reduceMotion?: boolean;
  onSelectClaim: (claimId: string) => void;
  onHoverClaim?: (claimId: string | null) => void;
}

const PHRASE_STYLES: Record<
  RequirementStatus,
  {
    resting: string;
    active: string;
    hex: string;
    dotClass: string;
    textClass: string;
    label: string;
  }
> = {
  confirmed: {
    resting:
      'border-b-2 border-confirmed text-on-surface hover:bg-confirmed/15 focus-visible:ring-confirmed',
    active:
      'border-b-2 border-confirmed bg-confirmed/18 ring-1 ring-confirmed/60 text-confirmed pulse-confirmed focus-visible:ring-confirmed',
    hex: '#22E6C1',
    dotClass: 'bg-confirmed',
    textClass: 'text-confirmed',
    label: 'Confirmed',
  },
  unclear: {
    resting:
      'border-b-2 border-unclear text-on-surface hover:bg-unclear/15 focus-visible:ring-unclear',
    active:
      'border-b-2 border-unclear bg-unclear/18 ring-1 ring-unclear/60 text-unclear pulse-unclear focus-visible:ring-unclear',
    hex: '#FFBC66',
    dotClass: 'bg-unclear',
    textClass: 'text-unclear',
    label: 'Unclear',
  },
  missing: {
    resting:
      'border-b-2 border-missing text-on-surface hover:bg-missing/15 focus-visible:ring-missing',
    active:
      'border-b-2 border-missing bg-missing/18 ring-1 ring-missing/60 text-missing focus-visible:ring-missing',
    hex: '#FF647C',
    dotClass: 'bg-missing',
    textClass: 'text-missing',
    label: 'Missing',
  },
  excluded: {
    resting:
      'border-b-2 border-excluded text-on-surface hover:bg-excluded/15 focus-visible:ring-excluded',
    active:
      'border-b-2 border-excluded bg-excluded/20 ring-1 ring-excluded/60 text-excluded pulse-excluded focus-visible:ring-excluded',
    hex: '#91A3BA',
    dotClass: 'bg-excluded',
    textClass: 'text-excluded',
    label: 'Excluded',
  },
};

export function SourceDocumentPanel({
  originalRequest,
  claims,
  selectedClaimId,
  reduceMotion = false,
  onSelectClaim,
  onHoverClaim,
}: SourceDocumentPanelProps) {
  const osReducedMotion = useReducedMotion();
  const prefersReducedMotion = reduceMotion || Boolean(osReducedMotion);
  const segments = useMemo(
    () => buildSourceSegments(originalRequest, claims),
    [originalRequest, claims],
  );

  const activeClaim = useMemo(
    () => claims.find((c) => c.id === selectedClaimId) ?? null,
    [claims, selectedClaimId],
  );
  const activeMeta = activeClaim ? PHRASE_STYLES[activeClaim.status] : PHRASE_STYLES.confirmed;

  const isShortQuote = originalRequest.length <= 85;

  return (
    <div className="glass-panel border border-outline rounded-lg p-5 sm:p-6 md:p-8 flex flex-col gap-gutter-lg relative overflow-hidden">
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-primary/80 via-secondary/60 to-transparent" />

      {/* Header */}
      <div className="flex items-start justify-between gap-4 border-b border-outline-variant pb-4">
        <div>
          <span className="font-mono text-mono-sm font-bold text-primary uppercase">
            01 · Original Client Request
          </span>
          <h1
            id="split-heading"
            className="font-headline text-headline-md font-semibold text-on-surface mt-1"
          >
            Source Document
          </h1>
        </div>
        <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums shrink-0 mt-1">
          {originalRequest.length} chars
        </span>
      </div>

      {/* Interactive Highlighted Source Wording */}
      <div className="bg-surface/80 border border-outline rounded-md p-5 md:p-6 relative">
        <p
          className={`text-on-surface whitespace-pre-wrap break-words ${
            isShortQuote
              ? 'font-headline text-headline-lg-mobile md:text-[32px] md:leading-[1.32] font-semibold'
              : 'font-body text-body-lg leading-[1.75]'
          }`}
        >
          <span className="text-on-surface-variant select-none">&ldquo;</span>
          {segments.map((seg) => {
            if (!seg.claim) {
              return <span key={`txt-${seg.start}`}>{seg.text}</span>;
            }
            const claim = seg.claim;
            const style = PHRASE_STYLES[claim.status];
            const isActive = selectedClaimId === claim.id;

            return (
              <button
                key={`ev-${claim.id}-${seg.start}`}
                type="button"
                data-phrase-id={claim.id}
                aria-pressed={isActive}
                aria-label={`${seg.text} (${style.label} evidence link)`}
                title={`${style.label} — Click to focus linked claim`}
                onClick={() => onSelectClaim(claim.id)}
                onMouseEnter={() => onHoverClaim?.(claim.id)}
                onMouseLeave={() => onHoverClaim?.(null)}
                onFocus={() => onHoverClaim?.(claim.id)}
                onBlur={() => onHoverClaim?.(null)}
                className={`inline px-1 py-0.5 rounded-sm align-baseline cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 ${
                  isActive ? style.active : style.resting
                }`}
              >
                <mark
                  data-claim-id={claim.id}
                  className="bg-transparent text-inherit"
                >
                  {seg.text}
                </mark>
              </button>
            );
          })}
          <span className="text-on-surface-variant select-none">&rdquo;</span>
        </p>

        {/* Active Connection Readout */}
        <div
          className="mt-5 pt-4 border-t border-outline-variant flex flex-wrap items-center justify-between gap-2"
          aria-live="polite"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                activeClaim ? activeMeta.dotClass : 'bg-outline'
              }`}
              aria-hidden="true"
            />
            {activeClaim ? (
              <span
                className={`font-mono text-mono-sm font-bold truncate ${activeMeta.textClass}`}
              >
                LINKED:{' '}
                {activeClaim.quote ? `"${activeClaim.quote}"` : activeClaim.title} →{' '}
                {activeMeta.label}
              </span>
            ) : (
              <span className="font-mono text-mono-sm text-on-surface-variant">
                Select any highlighted phrase to trace its claim
              </span>
            )}
          </div>
          <span className="font-body text-body-sm text-on-surface-variant hidden sm:inline">
            Click phrase to switch
          </span>
        </div>
      </div>

      {/* Desktop Visual Source-Trace Beam */}
      <div className="hidden lg:flex items-center justify-between gap-3 px-1" aria-hidden="true">
        <span className="font-mono text-mono-sm text-on-surface-variant">SOURCE TRACE</span>
        <svg viewBox="0 0 220 20" className="flex-1 h-5" fill="none">
          <motion.path
            d="M4 10 C75 10, 145 10, 216 10"
            stroke={activeClaim ? activeMeta.hex : '#263354'}
            strokeWidth="1.6"
            className={prefersReducedMotion ? undefined : 'trail-animate-slow'}
            transition={{ duration: 0.2 }}
          />
          {!prefersReducedMotion && activeClaim && (
            <circle r="3" fill={activeMeta.hex} opacity="0">
              <animateMotion
                dur="2s"
                repeatCount="indefinite"
                path="M4 10 C75 10, 145 10, 216 10"
              />
              <animate
                attributeName="opacity"
                values="0;1;1;0"
                keyTimes="0;0.12;0.88;1"
                dur="2s"
                repeatCount="indefinite"
              />
            </circle>
          )}
          <circle cx="4" cy="10" r="3" fill={activeClaim ? activeMeta.hex : '#263354'} />
          <circle cx="216" cy="10" r="3" fill="#865CFF" />
        </svg>
        <span className="font-mono text-mono-sm text-secondary">CLAIM</span>
      </div>

      {/* Semantic Evidence Legend */}
      <div className="grid grid-cols-2 gap-gutter-sm pt-3 border-t border-outline-variant">
        <StatusBadge status="confirmed" compact />
        <StatusBadge status="unclear" compact />
        <StatusBadge status="missing" compact />
        <StatusBadge status="excluded" compact />
      </div>
    </div>
  );
}
