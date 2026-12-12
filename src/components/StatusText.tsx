import { AlertTriangle, CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import type { ValidationStatus } from '../types/invoice';

export const STATUS_META: Record<
  ValidationStatus,
  { label: string; textClass: string; Icon: typeof CheckCircle2 }
> = {
  valid: {
    label: 'Valid',
    textClass: 'text-lime-400',
    Icon: CheckCircle2,
  },
  needs_review: {
    label: 'Needs Review',
    textClass: 'text-amber-400',
    Icon: AlertTriangle,
  },
  invalid: {
    label: 'Invalid',
    textClass: 'text-rose-400',
    Icon: XCircle,
  },
  incomplete: {
    label: 'Incomplete',
    textClass: 'text-sky-400',
    Icon: HelpCircle,
  },
};

export function StatusIndicator({ status }: { status: ValidationStatus }) {
  const meta = STATUS_META[status] ?? STATUS_META.incomplete;
  const Icon = meta.Icon;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${meta.textClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}

export function formatMoney(amount: number | null | undefined, currency?: string | null): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return '—';
  const curr = currency ? `${currency} ` : '';
  return `${curr}${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatConfidencePct(score: number | null | undefined): string {
  if (typeof score !== 'number' || !Number.isFinite(score)) return '0%';
  return `${Math.round(score * 100)}%`;
}

export function confidenceColorClass(score: number | null | undefined): string {
  if (typeof score !== 'number' || !Number.isFinite(score) || score === 0) return 'text-slate-500';
  if (score >= 0.85) return 'text-lime-400';
  if (score >= 0.75) return 'text-amber-400';
  return 'text-rose-400';
}
