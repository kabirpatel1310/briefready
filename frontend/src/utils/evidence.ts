import type { EvidenceClaim, ClaimLabel } from '../types/brief';

export interface SourceSegment {
  text: string;
  claim?: EvidenceClaim;
  start: number;
  end: number;
}

interface MatchedSpan {
  start: number;
  end: number;
  claim: EvidenceClaim;
}

const STATUS_PRIORITY: Record<ClaimLabel, number> = {
  confirmed: 4,
  excluded: 3,
  unclear: 2,
};

/**
 * Matches verbatim quotes from extracted claims back to their exact character spans
 * in the original client request. Never modifies or invents source text.
 */
export function buildSourceSegments(
  originalRequest: string,
  claims: EvidenceClaim[],
): SourceSegment[] {
  if (!originalRequest) return [];

  const lowerSource = originalRequest.toLowerCase();
  const rawMatches: MatchedSpan[] = [];

  for (const claim of claims) {
    // 1. Honor valid backend-supplied start/end offsets first
    if (
      typeof claim.start === 'number' &&
      typeof claim.end === 'number' &&
      claim.start >= 0 &&
      claim.end <= originalRequest.length &&
      claim.end > claim.start
    ) {
      rawMatches.push({
        start: claim.start,
        end: claim.end,
        claim,
      });
      continue;
    }

    const quote = claim.quote.trim();
    if (!quote) continue;

    // 2. Exact match in original request
    let idx = originalRequest.indexOf(quote);
    if (idx === -1) {
      // 3. Case-insensitive fallback if casing differs
      idx = lowerSource.indexOf(quote.toLowerCase());
    }

    if (idx !== -1) {
      rawMatches.push({
        start: idx,
        end: idx + quote.length,
        claim,
      });
    }
  }

  // Sort by start offset ascending, then higher semantic priority, then longer span
  rawMatches.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    const pDiff = STATUS_PRIORITY[b.claim.status] - STATUS_PRIORITY[a.claim.status];
    if (pDiff !== 0) return pDiff;
    return (b.end - b.start) - (a.end - a.start);
  });

  // Resolve overlaps deterministically by keeping the first accepted non-overlapping span
  const accepted: MatchedSpan[] = [];
  let cursor = 0;
  for (const span of rawMatches) {
    if (span.start < cursor) continue;
    accepted.push(span);
    cursor = span.end;
  }

  const segments: SourceSegment[] = [];
  let pos = 0;
  for (const span of accepted) {
    if (span.start > pos) {
      segments.push({
        text: originalRequest.slice(pos, span.start),
        start: pos,
        end: span.start,
      });
    }
    segments.push({
      text: originalRequest.slice(span.start, span.end),
      claim: span.claim,
      start: span.start,
      end: span.end,
    });
    pos = span.end;
  }

  if (pos < originalRequest.length) {
    segments.push({
      text: originalRequest.slice(pos),
      start: pos,
      end: originalRequest.length,
    });
  }

  return segments;
}
