import { motion, useReducedMotion } from 'framer-motion';
import { StatusBadge } from './StatusBadge';
import type { EvidenceClaim, MissingEvidenceItem, RequirementStatus } from '../types/brief';

interface EvidenceReviewPanelProps {
  claims: EvidenceClaim[];
  missing: MissingEvidenceItem[];
  selectedClaimId: string | null;
  reduceMotion?: boolean;
  onSelectClaim: (claimId: string) => void;
  onHoverClaim?: (claimId: string | null) => void;
}

const ACTIVE_CARD_STYLE: Record<RequirementStatus, string> = {
  confirmed: 'border-confirmed border-l-4 lg:border-l card-illuminated-confirmed pulse-confirmed',
  unclear: 'border-unclear border-l-4 lg:border-l card-illuminated-unclear pulse-unclear',
  missing: 'border-missing border-l-4 lg:border-l card-illuminated-missing',
  excluded: 'border-excluded border-l-4 lg:border-l card-illuminated-excluded pulse-excluded',
};

const HOVER_BORDER: Record<RequirementStatus, string> = {
  confirmed: 'hover:border-confirmed/70',
  unclear: 'hover:border-unclear/70',
  missing: 'hover:border-missing/70',
  excluded: 'hover:border-excluded/70',
};

const QUOTE_CHIP_STYLE: Record<RequirementStatus, string> = {
  confirmed: 'text-confirmed bg-confirmed-container/80 border border-confirmed/30',
  unclear: 'text-unclear bg-unclear-container/80 border border-unclear/30',
  missing: 'text-missing bg-missing-container/80 border border-missing/30',
  excluded: 'text-excluded bg-excluded-container/80 border border-excluded/30',
};

export function EvidenceReviewPanel({
  claims,
  missing,
  selectedClaimId,
  reduceMotion = false,
  onSelectClaim,
  onHoverClaim,
}: EvidenceReviewPanelProps) {
  const osReducedMotion = useReducedMotion();
  const prefersReducedMotion = reduceMotion || Boolean(osReducedMotion);
  const confirmed = claims.filter((c) => c.status === 'confirmed');
  const unclear = claims.filter((c) => c.status === 'unclear');
  const excluded = claims.filter((c) => c.status === 'excluded');

  const renderInteractiveCard = (claim: EvidenceClaim, idx: number) => {
    const isActive = selectedClaimId === claim.id;

    return (
      <motion.article
        key={claim.id}
        id={`evidence-card-${claim.id}`}
        data-claim-id={claim.id}
        onMouseEnter={() => onHoverClaim?.(claim.id)}
        onMouseLeave={() => onHoverClaim?.(null)}
        onFocusCapture={() => onHoverClaim?.(claim.id)}
        onBlurCapture={() => onHoverClaim?.(null)}
        initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: prefersReducedMotion ? 0 : 0.25,
          delay: prefersReducedMotion ? 0 : Math.min(idx * 0.04, 0.32),
          ease: [0.16, 1, 0.3, 1],
        }}
        className={`glass-panel rounded-md p-5 flex flex-col gap-3 border transition-[border-color,box-shadow] duration-150 ${
          isActive
            ? ACTIVE_CARD_STYLE[claim.status]
            : `border-outline ${HOVER_BORDER[claim.status]}`
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusBadge status={claim.status} />
          {claim.quote ? (
            <button
              type="button"
              onClick={() => onSelectClaim(claim.id)}
              className={`font-mono text-mono-md px-2.5 py-0.5 rounded-sm cursor-pointer transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${QUOTE_CHIP_STYLE[claim.status]}`}
            >
              Quote: &ldquo;{claim.quote}&rdquo;
            </button>
          ) : (
            <span className="font-mono text-mono-sm text-missing">Needs confirmation</span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onSelectClaim(claim.id)}
          className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm cursor-pointer"
        >
          <h3 className="font-title text-title-lg font-semibold text-on-surface">
            {claim.title}
          </h3>
          {claim.reason && (
            <p className="font-body text-body-sm text-on-surface-variant mt-1 text-pretty">
              {claim.reason}
            </p>
          )}
        </button>
      </motion.article>
    );
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* 1. CONFIRMED REQUIREMENTS */}
      <div className="flex flex-col gap-gutter-sm">
        <h2 className="font-headline text-headline-sm font-semibold text-on-surface flex items-center gap-2">
          <span>Confirmed Requirements</span>
          <span className="font-mono text-mono-sm text-confirmed tabular-nums">
            ({confirmed.length})
          </span>
        </h2>

        {confirmed.length > 0 ? (
          <div className="flex flex-col gap-gutter-md">
            {confirmed.map((claim, idx) => renderInteractiveCard(claim, idx))}
          </div>
        ) : (
          <div className="glass-panel border border-dashed border-outline rounded-md p-5 flex items-start gap-gutter-md">
            <StatusBadge status="confirmed" compact />
            <p className="font-body text-body-sm text-on-surface-variant">
              No explicitly confirmed requirements were extracted from this request.
            </p>
          </div>
        )}
      </div>

      {/* 2. UNCLEAR WORDING */}
      <div className="flex flex-col gap-gutter-sm">
        <h2 className="font-headline text-headline-sm font-semibold text-on-surface flex items-center gap-2">
          <span>Unclear Wording</span>
          <span className="font-mono text-mono-sm text-unclear tabular-nums">
            ({unclear.length})
          </span>
        </h2>

        {unclear.length > 0 ? (
          <div className="flex flex-col gap-gutter-md">
            {unclear.map((claim, idx) => renderInteractiveCard(claim, idx + 1))}
          </div>
        ) : (
          <div className="glass-panel border border-dashed border-outline rounded-md p-5 flex items-start gap-gutter-md">
            <StatusBadge status="unclear" compact />
            <p className="font-body text-body-sm text-on-surface-variant">
              No subjective or hedged wording flagged in this request.
            </p>
          </div>
        )}
      </div>

      {/* 3. MISSING INFORMATION */}
      <div className="flex flex-col gap-gutter-sm">
        <h2 className="font-headline text-headline-sm font-semibold text-on-surface flex items-center gap-2">
          <span>Missing Information</span>
          <span className="font-mono text-mono-sm text-missing tabular-nums">
            ({missing.length})
          </span>
        </h2>

        {missing.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md items-stretch">
            {missing.map((item) => {
              const isActive = selectedClaimId === item.id;
              return (
                <article
                  key={item.id}
                  id={`evidence-card-${item.id}`}
                  data-claim-id={item.id}
                  className={`glass-panel rounded-md p-4 flex flex-col justify-between gap-3 h-full border transition-[border-color,box-shadow] duration-150 ${
                    isActive
                      ? ACTIVE_CARD_STYLE.missing
                      : 'border-missing/35 hover:border-missing/65'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge status="missing" compact />
                    <span className="font-mono text-[11px] font-bold text-missing">
                      To be confirmed
                    </span>
                  </div>
                  <div>
                    <h3 className="font-title text-title-md font-semibold text-on-surface">
                      {item.title}
                    </h3>
                    {item.reason && (
                      <p className="font-body text-body-sm text-on-surface-variant mt-1 text-pretty">
                        {item.reason}
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="glass-panel border border-dashed border-outline rounded-md p-5 flex items-start gap-gutter-md">
            <StatusBadge status="missing" compact />
            <p className="font-body text-body-sm text-on-surface-variant">
              No missing decision categories were flagged.
            </p>
          </div>
        )}
      </div>

      {/* 4. EXPLICIT EXCLUSIONS */}
      <div className="flex flex-col gap-gutter-sm">
        <h2 className="font-headline text-headline-sm font-semibold text-on-surface flex items-center gap-2">
          <span>Explicit Exclusions</span>
          <span className="font-mono text-mono-sm text-excluded tabular-nums">
            ({excluded.length})
          </span>
        </h2>

        {excluded.length > 0 ? (
          <div className="flex flex-col gap-gutter-md">
            {excluded.map((claim, idx) => renderInteractiveCard(claim, idx + 2))}
          </div>
        ) : (
          <div className="glass-panel border border-dashed border-outline rounded-md p-5 flex flex-col sm:flex-row sm:items-start gap-gutter-md">
            <StatusBadge status="excluded" />
            <div className="flex flex-col gap-1">
              <p className="font-title text-title-md font-semibold text-on-surface">
                No explicit exclusions present in this request.
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                Out-of-scope boundaries stated by the client (such as &ldquo;no login&rdquo; or
                &ldquo;no chatbot&rdquo;) appear here.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
