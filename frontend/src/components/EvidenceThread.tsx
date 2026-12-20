import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useReducedMotion } from 'framer-motion';
import type { RequirementStatus } from '../types/brief';

interface EvidenceThreadProps {
  containerRef: RefObject<HTMLElement | null>;
  activeClaimId: string | null;
  status: RequirementStatus | null;
  reduceMotion?: boolean;
}

interface ThreadGeometry {
  width: number;
  height: number;
  d: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

const STATUS_COLOR: Record<RequirementStatus, string> = {
  confirmed: '#25E6C1',
  unclear: '#FFBE69',
  missing: '#FF647C',
  excluded: '#91A3BA',
};

function escapeSelector(id: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(id);
  }
  return id.replace(/["\\]/g, '\\$&');
}

function getIsDesktop(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(min-width: 1024px)').matches;
}

export function EvidenceThread({
  containerRef,
  activeClaimId,
  status,
  reduceMotion = false,
}: EvidenceThreadProps) {
  const osReducedMotion = useReducedMotion();
  const prefersReducedMotion = reduceMotion || Boolean(osReducedMotion);

  const [isDesktop, setIsDesktop] = useState<boolean>(getIsDesktop);
  const [geometry, setGeometry] = useState<ThreadGeometry | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (event: MediaQueryListEvent) => setIsDesktop(event.matches);
    setIsDesktop(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  const measure = useCallback(() => {
    const container = containerRef.current;
    if (!container || !activeClaimId || !isDesktop) {
      setGeometry(null);
      return;
    }

    const safeId = escapeSelector(activeClaimId);
    const markEl = container.querySelector<HTMLElement>(`mark[data-claim-id="${safeId}"]`);
    const cardEl = container.querySelector<HTMLElement>(`article[data-claim-id="${safeId}"]`);

    if (!markEl || !cardEl) {
      setGeometry(null);
      return;
    }

    const cRect = container.getBoundingClientRect();
    const mRect = markEl.getBoundingClientRect();
    const kRect = cardEl.getBoundingClientRect();

    // Start from the highlight's centre; end at the matching card's left edge
    const startX = mRect.left + mRect.width / 2 - cRect.left;
    const startY = mRect.top + mRect.height / 2 - cRect.top;
    const endX = kRect.left - cRect.left;
    const endY = kRect.top + kRect.height / 2 - cRect.top;
    const dx = Math.max(48, Math.abs(endX - startX) * 0.5);

    const d = `M ${startX} ${startY} C ${startX + dx} ${startY}, ${endX - dx} ${endY}, ${endX} ${endY}`;

    setGeometry({
      width: Math.max(1, cRect.width),
      height: Math.max(1, cRect.height),
      d,
      startX,
      startY,
      endX,
      endY,
    });
  }, [activeClaimId, containerRef, isDesktop]);

  const scheduleMeasure = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      measure();
    });
  }, [measure]);

  useEffect(() => {
    if (!isDesktop || !activeClaimId) {
      setGeometry(null);
      return;
    }

    scheduleMeasure();
    window.addEventListener('resize', scheduleMeasure);
    window.addEventListener('scroll', scheduleMeasure, true);

    return () => {
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('scroll', scheduleMeasure, true);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [activeClaimId, isDesktop, scheduleMeasure]);

  if (!isDesktop || !activeClaimId || !geometry || !status) {
    return null;
  }

  const strokeColor = STATUS_COLOR[status];
  const filterId = 'evidence-thread-glow';

  return (
    <svg
      data-testid="evidence-thread"
      data-active-claim-id={activeClaimId}
      aria-hidden="true"
      className="print-hidden pointer-events-none absolute inset-0 w-full h-full z-20"
      style={{ pointerEvents: 'none' }}
      viewBox={`0 0 ${geometry.width} ${geometry.height}`}
      fill="none"
    >
      {!prefersReducedMotion && (
        <defs>
          <filter id={filterId} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
      )}
      <path
        key={activeClaimId}
        data-testid="evidence-thread-path"
        d={geometry.d}
        pathLength={1}
        stroke={strokeColor}
        strokeWidth="1.5"
        strokeLinecap="round"
        filter={prefersReducedMotion ? undefined : `url(#${filterId})`}
        className={prefersReducedMotion ? undefined : 'evidence-thread-path'}
      />
      <circle cx={geometry.startX} cy={geometry.startY} r="3" fill={strokeColor} />
      <circle cx={geometry.endX} cy={geometry.endY} r="3" fill={strokeColor} />
    </svg>
  );
}
