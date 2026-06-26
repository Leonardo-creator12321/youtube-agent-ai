import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
import { useToast } from '../components/Toast';
import { formatDate } from '../lib/format';
import { CheckIcon, BanIcon } from '../components/icons';
import type { SettingsMap } from '../types';

const SECRET_KEYS = new Set(['youtube_api_key', 'ai_api_key']);

export function Settings() {
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const settingsQuery = useQuery({ queryKey: ['settings'], queryFn: api.getSettings });
  const authStatus = useQuery({ queryKey: ['auth-status'], queryFn: api.authStatus });
  const blacklistQuery = useQuery({ queryKey: ['blacklist'], queryFn: api.listBlacklist });

  const [form, setForm] = useState<SettingsMap>({});

  useEffect(() => {
    if (settingsQuery.data) {
      // Do not prefill secret fields with the "__SET__" sentinel.
      const data = { ...settingsQuery.data.settings };
      for (const key of SECRET_KEYS) {
        if (data[key] === '__SET__') data[key] = '';
      }
      setForm(data);
    }
  }, [settingsQuery.data]);

  // React to the OAuth redirect result.
  useEffect(() => {
    const google = searchParams.get('google');
    if (google === 'connected') {
      notify(`Gmail connected: ${searchParams.get('email') ?? ''}`, 'success');
      queryClient.invalidateQueries({ queryKey: ['auth-status'] });
      searchParams.delete('google');
      searchParams.delete('email');
      setSearchParams(searchParams, { replace: true });
    } else if (google === 'error') {
      notify(`Google connection failed: ${searchParams.get('reason') ?? ''}`, 'error');
      searchParams.delete('google');
      searchParams.delete('reason');
      setSearchParams(searchParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const save = useMutation({
    mutationFn: (payload: SettingsMap) => api.saveSettings(payload),
    onSuccess: () => {
      notify('Settings saved.', 'success');
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      queryClient.invalidateQueries({ queryKey: ['health'] });
      queryClient.invalidateQueries({ queryKey: ['rate-limit'] });
    },
    onError: (e: unknown) =>
      notify(e instanceof ApiError ? e.message : 'Could not save.', 'error'),
  });

  const disconnect = useMutation({
    mutationFn: () => api.disconnectGoogle(),
    onSuccess: () => {
      notify('Gmail disconnected.', 'success');
      queryClient.invalidateQueries({ queryKey: ['auth-status'] });
    },
  });

  const removeBlacklist = useMutation({
    mutationFn: (channelId: string) => api.removeBlacklist(channelId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['blacklist'] });
      queryClient.invalidateQueries({ queryKey: ['stats'] });
      notify('Removed from blacklist.', 'success');
    },
  });

  const set = (key: string, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const onSave = () => {
    const payload: SettingsMap = {};
    for (const [key, value] of Object.entries(form)) {
      // Skip empty secret fields so we don't overwrite stored keys with "".
      if (SECRET_KEYS.has(key) && value.trim() === '') continue;
      payload[key] = value;
    }
    save.mutate(payload);
  };

  const secretConfigured = (key: string) =>
    settingsQuery.data?.settings[key] === '__SET__';

  const blacklist = blacklistQuery.data?.items ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-sm text-slate-500">
          Configure API keys, AI, sending limits, personalization and your blacklist.
        </p>
      </div>

      {/* API keys */}
      <Section title="API keys" description="Credentials used to search YouTube and generate emails.">
        <Field label="YouTube Data API key">
          <input
            className="input"
            type="password"
            placeholder={secretConfigured('youtube_api_key') ? '•••••••• (configured)' : 'Paste your API key'}
            value={form.youtube_api_key ?? ''}
            onChange={(e) => set('youtube_api_key', e.target.value)}
          />
        </Field>
        <Field label="AI API key">
          <input
            className="input"
            type="password"
            placeholder={secretConfigured('ai_api_key') ? '•••••••• (configured)' : 'Paste your API key'}
            value={form.ai_api_key ?? ''}
            onChange={(e) => set('ai_api_key', e.target.value)}
          />
        </Field>
      </Section>

      {/* AI model */}
      <Section title="AI model" description="Any OpenAI-compatible Chat Completions endpoint.">
        <Field label="AI base URL">
          <input
            className="input"
            placeholder="https://api.openai.com/v1"
            value={form.ai_base_url ?? ''}
            onChange={(e) => set('ai_base_url', e.target.value)}
          />
        </Field>
        <Field label="Model">
          <input
            className="input"
            placeholder="gpt-4o-mini"
            value={form.ai_model ?? ''}
            onChange={(e) => set('ai_model', e.target.value)}
          />
        </Field>
      </Section>

      {/* Sending limits */}
      <Section
        title="Sending limits & safety"
        description="Guardrails that keep you within Gmail's limits and prevent spam."
      >
        <Field label="Max emails per day">
          <input
            className="input"
            type="number"
            min={1}
            value={form.max_daily_emails ?? ''}
            onChange={(e) => set('max_daily_emails', e.target.value)}
          />
        </Field>
        <Field label="Minimum seconds between emails">
          <input
            className="input"
            type="number"
            min={0}
            value={form.min_seconds_between_emails ?? ''}
            onChange={(e) => set('min_seconds_between_emails', e.target.value)}
          />
        </Field>
        <Field label="Search keywords (comma-separated)" full>
          <input
            className="input"
            placeholder="tech reviews, indie games, productivity"
            value={form.keywords ?? ''}
            onChange={(e) => set('keywords', e.target.value)}
          />
        </Field>
        <Field label="Auto-send by default" full>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              checked={(form.auto_send ?? 'false') === 'true'}
              onChange={(e) => set('auto_send', e.target.checked ? 'true' : 'false')}
            />
            When the agent runs, send approved-style emails automatically (still
            limited by the rules above).
          </label>
        </Field>
      </Section>

      {/* Personalization */}
      <Section
        title="Email personalization"
        description="How the AI signs and frames your outreach messages."
      >
        <Field label="Your name">
          <input
            className="input"
            value={form.sender_name ?? ''}
            onChange={(e) => set('sender_name', e.target.value)}
          />
        </Field>
        <Field label="Your role">
          <input
            className="input"
            placeholder="Partnerships Manager"
            value={form.sender_role ?? ''}
            onChange={(e) => set('sender_role', e.target.value)}
          />
        </Field>
        <Field label="Company / brand">
          <input
            className="input"
            value={form.sender_company ?? ''}
            onChange={(e) => set('sender_company', e.target.value)}
          />
        </Field>
        <Field label="Tone">
          <select
            className="input"
            value={form.email_tone ?? 'friendly'}
            onChange={(e) => set('email_tone', e.target.value)}
          >
            {['friendly', 'professional', 'casual', 'enthusiastic', 'concise'].map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Email language (ISO code)">
          <input
            className="input"
            placeholder="en"
            value={form.email_language ?? ''}
            onChange={(e) => set('email_language', e.target.value)}
          />
        </Field>
        <Field label="Call to action" full>
          <input
            className="input"
            placeholder="Book a 15-minute call to discuss a sponsorship"
            value={form.call_to_action ?? ''}
            onChange={(e) => set('call_to_action', e.target.value)}
          />
        </Field>
      </Section>

      <div className="flex justify-end">
        <button onClick={onSave} disabled={save.isPending} className="btn-primary">
          {save.isPending ? 'Saving…' : 'Save settings'}
        </button>
      </div>

      {/* Gmail connection */}
      <Section
        title="Gmail connection"
        description="Sign in with Google to send emails from your own account."
      >
        <div className="sm:col-span-2">
          {!authStatus.data?.configured ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
              Google OAuth is not configured on the server. Set GOOGLE_CLIENT_ID and
              GOOGLE_CLIENT_SECRET in <code>server/.env</code> and restart.
            </div>
          ) : authStatus.data.connectedEmail ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 dark:border-emerald-900 dark:bg-emerald-950">
              <span className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300">
                <CheckIcon width={16} height={16} />
                Connected as <strong>{authStatus.data.connectedEmail}</strong>
              </span>
              <button onClick={() => disconnect.mutate()} className="btn-secondary !py-1.5 text-xs">
                Disconnect
              </button>
            </div>
          ) : (
            <a href="/api/auth/google" className="btn-primary inline-flex">
              Connect Google account
            </a>
          )}
        </div>
      </Section>

      {/* Blacklist */}
      <Section
        title="Blacklist"
        description="Channels here are never searched into outreach or contacted."
      >
        <div className="sm:col-span-2">
          {blacklist.length === 0 ? (
            <p className="text-sm text-slate-400">No channels blacklisted.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {blacklist.map((b) => (
                <li key={b.channel_id} className="flex items-center justify-between py-2 text-sm">
                  <div>
                    <div className="flex items-center gap-2">
                      <BanIcon width={14} height={14} className="text-red-500" />
                      <span className="font-mono text-xs">{b.channel_id}</span>
                    </div>
                    <div className="text-xs text-slate-400">
                      {b.reason ?? 'No reason'} · {formatDate(b.created_at)}
                    </div>
                  </div>
                  <button
                    onClick={() => removeBlacklist.mutate(b.channel_id)}
                    className="btn-ghost !py-1 text-xs"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Section>
    </div>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="card p-5">
      <div className="mb-4">
        <h2 className="font-semibold">{title}</h2>
        <p className="text-sm text-slate-500">{description}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </div>
  );
}

function Field({
  label,
  full,
  children,
}: {
  label: string;
  full?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={full ? 'sm:col-span-2' : ''}>
      <label className="label">{label}</label>
      {children}
    </div>
  );
}
