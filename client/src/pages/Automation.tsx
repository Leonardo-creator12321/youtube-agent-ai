import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../lib/api';
import { useToast } from '../components/Toast';
import { formatDateTime } from '../lib/format';
import { RobotIcon, SparklesIcon, CheckIcon, XIcon, AlertIcon } from '../components/icons';
import type { AutomationStep, Contact, EmailDraft } from '../types';
import { EmailComposer } from '../components/EmailComposer';

export function Automation() {
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [query, setQuery] = useState('');
  const [autoSend, setAutoSend] = useState(false);
  const [minSubscribers, setMinSubscribers] = useState('');
  const [maxResults, setMaxResults] = useState('25');
  const [reviewContact, setReviewContact] = useState<Contact | null>(null);

  const settings = useQuery({ queryKey: ['settings'], queryFn: api.getSettings });
  const status = useQuery({
    queryKey: ['automation-status'],
    queryFn: api.automationStatus,
    refetchInterval: (q) => (q.state.data?.running ? 2000 : false),
  });
  const drafts = useQuery({ queryKey: ['automation-drafts'], queryFn: api.automationDrafts });

  const configuredKeywords = settings.data?.settings.keywords ?? '';

  const run = useMutation({
    mutationFn: () =>
      api.runAutomation({
        query: query.trim() || undefined,
        autoSendOverride: autoSend,
        filters: {
          minSubscribers: minSubscribers ? Number(minSubscribers) : undefined,
          maxResults: maxResults ? Number(maxResults) : undefined,
        },
      }),
    onSuccess: (res) => {
      const r = res.result;
      notify(
        `Cycle done: ${r.discovered} found, ${r.sent} sent, ${r.queued} queued, ${r.skipped} skipped.`,
        'success'
      );
      queryClient.invalidateQueries({ queryKey: ['automation-status'] });
      queryClient.invalidateQueries({ queryKey: ['automation-drafts'] });
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      queryClient.invalidateQueries({ queryKey: ['stats'] });
    },
    onError: (e: unknown) =>
      notify(e instanceof ApiError ? e.message : 'Automation failed.', 'error'),
  });

  const lastRun = status.data?.lastRun;
  const pending = drafts.data?.items ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Automation agent</h1>
        <p className="text-sm text-slate-500">
          The agent searches for new channels, keeps only those with a public email it
          has never contacted, drafts a personalized message, then waits for your
          approval — or sends automatically if you enable it.
        </p>
      </div>

      <div className="card space-y-4 p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="md:col-span-3">
            <label className="label">Search query (optional)</label>
            <input
              className="input"
              placeholder={
                configuredKeywords
                  ? `Leave empty to use configured keywords: ${configuredKeywords}`
                  : 'e.g. minimalist productivity channels'
              }
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {!query && !configuredKeywords && (
              <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                No keywords configured in Settings — enter a query above to run.
              </p>
            )}
          </div>
          <div>
            <label className="label">Min subscribers</label>
            <input
              className="input"
              type="number"
              min={0}
              placeholder="1000"
              value={minSubscribers}
              onChange={(e) => setMinSubscribers(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Max results</label>
            <select className="input" value={maxResults} onChange={(e) => setMaxResults(e.target.value)}>
              {['10', '25', '50'].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                checked={autoSend}
                onChange={(e) => setAutoSend(e.target.checked)}
              />
              Send automatically (respecting limits)
            </label>
          </div>
        </div>

        {autoSend && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
            <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" />
            Auto-send is on. The agent will email new creators without asking, but
            always stops at your daily limit and minimum delay.
          </div>
        )}

        <button
          onClick={() => run.mutate()}
          disabled={run.isPending || status.data?.running}
          className="btn-primary"
        >
          <RobotIcon width={16} height={16} />
          {run.isPending || status.data?.running ? 'Running…' : 'Run agent cycle'}
        </button>
      </div>

      {pending.length > 0 && (
        <div className="card p-5">
          <h2 className="mb-1 font-semibold">Awaiting approval ({pending.length})</h2>
          <p className="mb-4 text-sm text-slate-500">
            Drafts generated by the agent. Review and send each one.
          </p>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {pending.map((d) => (
              <PendingDraftRow
                key={d.channel_id}
                draft={d}
                onReview={async () => {
                  try {
                    const res = await api.getContact(d.channel_id);
                    setReviewContact(res.contact);
                  } catch (e) {
                    notify(
                      e instanceof ApiError ? e.message : 'Could not load contact.',
                      'error'
                    );
                  }
                }}
              />
            ))}
          </ul>
        </div>
      )}

      {lastRun && (
        <div className="card p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Last run</h2>
            <span className="text-xs text-slate-400">
              {formatDateTime(lastRun.finishedAt)}
            </span>
          </div>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Metric label="Discovered" value={lastRun.discovered} />
            <Metric label="Sent" value={lastRun.sent} tone="emerald" />
            <Metric label="Queued" value={lastRun.queued} tone="amber" />
            <Metric label="Skipped" value={lastRun.skipped} />
            <Metric label="Failed" value={lastRun.failed} tone="red" />
          </div>
          {lastRun.warning && (
            <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
              {lastRun.warning}
            </div>
          )}
          <ul className="space-y-1 text-sm">
            {lastRun.steps.map((step) => (
              <StepRow key={step.channelId} step={step} />
            ))}
          </ul>
        </div>
      )}

      {reviewContact && (
        <EmailComposer
          contact={reviewContact}
          onClose={() => {
            setReviewContact(null);
            queryClient.invalidateQueries({ queryKey: ['automation-drafts'] });
          }}
        />
      )}
    </div>
  );
}

function Metric({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: 'emerald' | 'amber' | 'red';
}) {
  const color =
    tone === 'emerald'
      ? 'text-emerald-600 dark:text-emerald-400'
      : tone === 'amber'
        ? 'text-amber-600 dark:text-amber-400'
        : tone === 'red'
          ? 'text-red-600 dark:text-red-400'
          : 'text-slate-700 dark:text-slate-200';
  return (
    <div className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
      <div className="text-xs text-slate-400">{label}</div>
      <div className={`text-2xl font-bold ${color}`}>{value}</div>
    </div>
  );
}

function StepRow({ step }: { step: AutomationStep }) {
  const icon =
    step.action === 'sent' ? (
      <CheckIcon width={14} height={14} className="text-emerald-500" />
    ) : step.action === 'queued' ? (
      <SparklesIcon width={14} height={14} className="text-amber-500" />
    ) : step.action === 'failed' ? (
      <AlertIcon width={14} height={14} className="text-red-500" />
    ) : (
      <XIcon width={14} height={14} className="text-slate-400" />
    );
  return (
    <li className="flex items-center gap-2 py-1">
      <span className="shrink-0">{icon}</span>
      <span className="font-medium">{step.title}</span>
      <span className="text-slate-400">— {step.detail}</span>
    </li>
  );
}

function PendingDraftRow({
  draft,
  onReview,
}: {
  draft: EmailDraft;
  onReview: () => void;
}) {
  return (
    <li className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <div className="truncate text-sm font-medium">{draft.subject}</div>
        <div className="truncate text-xs text-slate-400">
          Channel: {draft.channel_id} · {formatDateTime(draft.updated_at)}
        </div>
      </div>
      <button onClick={onReview} className="btn-secondary !py-1.5 text-xs">
        Review &amp; send
      </button>
    </li>
  );
}
