import type { EvidenceClaim, MissingEvidenceItem } from '../types/brief';

export interface StatusCounts {
  confirmed: number;
  unclear: number;
  missing: number;
  excluded: number;
  total: number;
  confirmedPct: number;
  unclearPct: number;
  missingPct: number;
  excludedPct: number;
}

export function getStatusCounts(
  claims: EvidenceClaim[],
  missing: MissingEvidenceItem[] = [],
): StatusCounts {
  const counts = {
    confirmed: 0,
    unclear: 0,
    missing: missing.length,
    excluded: 0,
  };

  for (const claim of claims) {
    counts[claim.status] += 1;
  }

  const total = counts.confirmed + counts.unclear + counts.missing + counts.excluded;
  const toPct = (n: number) => (total === 0 ? 0 : Math.round((n / total) * 100));

  return {
    ...counts,
    total,
    confirmedPct: toPct(counts.confirmed),
    unclearPct: toPct(counts.unclear),
    missingPct: toPct(counts.missing),
    excludedPct: toPct(counts.excluded),
  };
}
