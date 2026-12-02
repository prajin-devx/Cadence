import { AlertCircle, ArrowDown, ArrowUp, Minus } from 'lucide-react';
import { PRIORITY_LABELS } from '../lib/boardLogic';
import type { TaskPriority } from '../types';

interface PriorityBadgeProps {
  priority: TaskPriority;
  className?: string;
}

const PRIORITY_STYLES: Record<
  TaskPriority,
  { badgeClass: string; Icon: typeof AlertCircle }
> = {
  urgent: {
    badgeClass:
      'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/70',
    Icon: AlertCircle,
  },
  high: {
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
    Icon: ArrowUp,
  },
  medium: {
    badgeClass:
      'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/70',
    Icon: Minus,
  },
  low: {
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    Icon: ArrowDown,
  },
};

export function PriorityBadge({ priority, className = '' }: PriorityBadgeProps) {
  const { badgeClass, Icon } = PRIORITY_STYLES[priority] ?? PRIORITY_STYLES.medium;
  const label = PRIORITY_LABELS[priority] ?? 'Medium';

  return (
    <span
      data-priority={priority}
      aria-label={`Priority: ${label}`}
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-none whitespace-nowrap shrink-0 ${badgeClass} ${className}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
