import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

interface CompletenessCountUpProps {
  stated: number;
  total: number;
  reduceMotion?: boolean;
}

const DURATION_MS = 600;

export function CompletenessCountUp({
  stated,
  total,
  reduceMotion = false,
}: CompletenessCountUpProps) {
  const osReducedMotion = useReducedMotion();
  const prefersReducedMotion = reduceMotion || Boolean(osReducedMotion);

  const [displayStated, setDisplayStated] = useState<number>(
    prefersReducedMotion ? stated : 0,
  );

  useEffect(() => {
    if (prefersReducedMotion || stated <= 0) {
      setDisplayStated(stated);
      return;
    }

    let rafId = 0;
    let startTime: number | null = null;

    const tick = (now: number) => {
      if (startTime === null) {
        startTime = now;
      }
      const elapsed = Math.max(0, now - startTime);
      const progress = Math.min(1, elapsed / DURATION_MS);
      // Ease-out cubic for natural settle
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayStated(Math.round(eased * stated));

      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setDisplayStated(stated);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [stated, prefersReducedMotion]);

  const targetPct = total > 0 ? Math.min(100, Math.round((displayStated / total) * 100)) : 0;

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
      <span
        data-testid="completeness-stated"
        className="font-mono text-mono-sm text-on-surface tabular-nums whitespace-nowrap"
      >
        {displayStated} of {total} key decisions stated
      </span>
      <div
        className="w-full sm:w-20 h-1.5 rounded-full bg-surface-container-high overflow-hidden border border-outline shrink-0"
        role="progressbar"
        aria-valuenow={displayStated}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-label={`${stated} of ${total} key decisions stated`}
      >
        <div
          className="h-full bg-primary"
          style={{
            width: `${targetPct}%`,
            transition: prefersReducedMotion ? 'none' : 'width 120ms ease-out',
          }}
        />
      </div>
    </div>
  );
}
