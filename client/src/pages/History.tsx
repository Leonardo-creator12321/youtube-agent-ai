import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { CheckIcon, AlertIcon } from '../components/icons';
import type { EmailLog } from '../types';

export function History() {
  const [statusFilter, setStatusFilter] = useState('');
  const [expanded, setExpanded] = useState<number | null>(null);

  const logs = useQuery({
    queryKey: ['logs', statusFilter],
    queryFn: () =>
      api.listLogs({ limit: 200, status: statusFilter || undefined }),
    refetchInterval: 20000,
  });

  const items = logs.data?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">History</h1>
          <p className="text-sm text-slate-500">
            Every email the app has attempted to send, including failures and retries.
          </p>
        </div>
        <div>
          <label className="label">Filter</label>
          <select
            className="input w-40"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All</option>
            <option value="sent">Sent</option>
            <option value="failed">Failed</option>
          </select>
        </div>
      </div>

      <div className="card overflow-hidden">
        {logs.isLoading ? (
          <p className="p-8 text-center text-sm text-slate-400">Loading…</p>
        ) : items.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-400">No emails sent yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((log) => (
              <LogRow
                key={log.id}
                log={log}
                expanded={expanded === log.id}
                onToggle={() => setExpanded(expanded === log.id ? null : log.id)}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function LogRow({
  log,
  expanded,
  onToggle,
}: {
  log: EmailLog;
  expanded: boolean;
  onToggle: () => void;
}) {
  const ok = log.status === 'sent';
  return (
    <li>
      <button
        onClick={onToggle}
        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40"
      >
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
            ok
              ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400'
              : 'bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400'
          }`}
        >
          {ok ? <CheckIcon width={16} height={16} /> : <AlertIcon width={16} height={16} />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium">{log.channel_title}</span>
            <span className="truncate text-xs text-slate-400">→ {log.to_email}</span>
          </div>
          <div className="truncate text-sm text-slate-500">{log.subject}</div>
        </div>
        <div className="shrink-0 text-right text-xs text-slate-400">
          <div>{formatDateTime(log.created_at)}</div>
          {log.attempts > 1 && <div>{log.attempts} attempts</div>}
        </div>
      </button>
      {expanded && (
        <div className="border-t border-slate-100 bg-slate-50 px-4 py-4 text-sm dark:border-slate-800 dark:bg-slate-800/30">
          {log.error && (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
              {log.error}
            </div>
          )}
          <div className="mb-1 font-medium">{log.subject}</div>
          <pre className="whitespace-pre-wrap font-sans text-slate-600 dark:text-slate-300">
            {log.body}
          </pre>
          {log.gmail_message_id && (
            <div className="mt-3 text-xs text-slate-400">
              Gmail message ID: {log.gmail_message_id}
            </div>
          )}
        </div>
      )}
    </li>
  );
}
