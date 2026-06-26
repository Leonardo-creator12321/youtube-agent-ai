import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../lib/api';
import { formatNumber, formatDate } from '../lib/format';
import {
  ContactsIcon,
  MailIcon,
  SparklesIcon,
  SearchIcon,
  RobotIcon,
  AlertIcon,
} from '../components/icons';
import type { ReactNode } from 'react';

function StatCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon: ReactNode;
}) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <span className="label mb-0">{label}</span>
        <span className="text-slate-300 dark:text-slate-600">{icon}</span>
      </div>
      <div className="mt-2 text-3xl font-bold">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-400">{hint}</div>}
    </div>
  );
}

export function Dashboard() {
  const stats = useQuery({ queryKey: ['stats'], queryFn: api.stats, refetchInterval: 30000 });
  const health = useQuery({ queryKey: ['health'], queryFn: api.health });

  const s = stats.data;

  const chartData = (s?.emailsPerDay ?? []).map((d) => ({
    date: formatDate(d.date),
    count: d.count,
  }));

  const setupItems = [
    { ok: health.data?.youtubeConfigured, label: 'YouTube API key' },
    { ok: health.data?.aiConfigured, label: 'AI provider' },
    { ok: health.data?.gmailConfigured, label: 'Google OAuth configured' },
    { ok: health.data?.gmailConnected, label: 'Gmail account connected' },
  ];
  const needsSetup = setupItems.some((i) => !i.ok);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-sm text-slate-500">
            Overview of your creator outreach pipeline.
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/search" className="btn-secondary">
            <SearchIcon width={16} height={16} /> Search creators
          </Link>
          <Link to="/automation" className="btn-primary">
            <RobotIcon width={16} height={16} /> Run agent
          </Link>
        </div>
      </div>

      {needsSetup && (
        <div className="card border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/50">
          <div className="flex items-start gap-3">
            <AlertIcon className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="flex-1">
              <p className="font-medium text-amber-800 dark:text-amber-200">
                Finish setup to unlock all features
              </p>
              <div className="mt-2 flex flex-wrap gap-3 text-sm">
                {setupItems.map((i) => (
                  <span
                    key={i.label}
                    className={`flex items-center gap-1.5 ${
                      i.ok
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        i.ok ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                    />
                    {i.label}
                  </span>
                ))}
              </div>
              <Link
                to="/settings"
                className="mt-3 inline-block text-sm font-medium text-amber-800 underline dark:text-amber-200"
              >
                Go to Settings →
              </Link>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Channels tracked"
          value={formatNumber(s?.totals.channels)}
          hint={`${formatNumber(s?.totals.withEmail)} with a public email`}
          icon={<ContactsIcon />}
        />
        <StatCard
          label="Contacted"
          value={formatNumber(s?.totals.contacted)}
          hint={`${formatNumber(s?.totals.replied)} replied`}
          icon={<MailIcon />}
        />
        <StatCard
          label="Emails sent"
          value={formatNumber(s?.emails.sent)}
          hint={`${formatNumber(s?.emails.failed)} failed`}
          icon={<SparklesIcon />}
        />
        <StatCard
          label="Sent today"
          value={
            s ? `${s.emails.sentToday}/${s.rateLimit.maxDailyEmails}` : '—'
          }
          hint={`${formatNumber(s?.rateLimit.remainingToday)} remaining today`}
          icon={<MailIcon />}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <h2 className="mb-4 font-semibold">Emails sent (last 30 days)</h2>
          {chartData.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-400">
              No emails sent yet.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgb(148 163 184 / 0.2)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="currentColor" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="currentColor" />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 8,
                      border: 'none',
                      background: '#1e293b',
                      color: '#fff',
                    }}
                  />
                  <Bar dataKey="count" fill="#dc2626" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card p-5">
          <h2 className="mb-4 font-semibold">Pipeline</h2>
          <ul className="space-y-3 text-sm">
            <PipelineRow label="New" value={s?.byStatus.new ?? 0} color="bg-slate-400" />
            <PipelineRow label="Queued" value={s?.byStatus.queued ?? 0} color="bg-amber-500" />
            <PipelineRow
              label="Contacted"
              value={s?.byStatus.contacted ?? 0}
              color="bg-blue-500"
            />
            <PipelineRow
              label="Replied"
              value={s?.byStatus.replied ?? 0}
              color="bg-emerald-500"
            />
            <PipelineRow
              label="Skipped / Blacklisted"
              value={(s?.byStatus.skipped ?? 0) + (s?.totals.blacklisted ?? 0)}
              color="bg-slate-300 dark:bg-slate-600"
            />
          </ul>
        </div>
      </div>
    </div>
  );
}

function PipelineRow({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <li className="flex items-center justify-between">
      <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
        <span className={`h-2.5 w-2.5 rounded-full ${color}`} />
        {label}
      </span>
      <span className="font-semibold">{value}</span>
    </li>
  );
}
