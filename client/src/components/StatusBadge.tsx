import type { ContactStatus } from '../types';

const STYLES: Record<ContactStatus, string> = {
  new: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  queued:
    'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  contacted:
    'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  replied:
    'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  bounced: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
  skipped:
    'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400 line-through',
};

const LABELS: Record<ContactStatus, string> = {
  new: 'New',
  queued: 'Queued',
  contacted: 'Contacted',
  replied: 'Replied',
  bounced: 'Bounced',
  skipped: 'Skipped',
};

export function StatusBadge({ status }: { status: ContactStatus }) {
  return <span className={`badge ${STYLES[status]}`}>{LABELS[status]}</span>;
}
