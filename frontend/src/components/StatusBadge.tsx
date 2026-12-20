import { AlertCircle, Ban, CheckCircle2, HelpCircle } from 'lucide-react';
import type { RequirementStatus } from '../types/brief';

interface StatusBadgeProps {
  status: RequirementStatus;
  label?: string;
  compact?: boolean;
}

const STATUS_META: Record<
  RequirementStatus,
  {
    text: string;
    containerClass: string;
    Icon: typeof CheckCircle2;
  }
> = {
  confirmed: {
    text: 'Confirmed',
    containerClass:
      'bg-confirmed-container text-on-confirmed-container border border-confirmed/40',
    Icon: CheckCircle2,
  },
  unclear: {
    text: 'Unclear',
    containerClass:
      'bg-unclear-container text-on-unclear-container border border-unclear/40',
    Icon: HelpCircle,
  },
  missing: {
    text: 'Missing',
    containerClass:
      'bg-missing-container text-on-missing-container border border-missing/40',
    Icon: AlertCircle,
  },
  excluded: {
    text: 'Excluded',
    containerClass:
      'bg-excluded-container text-on-excluded-container border border-excluded/40',
    Icon: Ban,
  },
};

export function StatusBadge({ status, label, compact = false }: StatusBadgeProps) {
  const meta = STATUS_META[status];
  const Icon = meta.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm font-label font-semibold uppercase tracking-[0.04em] shrink-0 ${
        compact ? 'px-2 py-0.5 text-[11px] leading-[14px]' : 'px-2.5 py-1 text-label-sm leading-[14px]'
      } ${meta.containerClass}`}
    >
      <Icon className={compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0'} aria-hidden="true" />
      <span>{label ?? meta.text}</span>
    </span>
  );
}
