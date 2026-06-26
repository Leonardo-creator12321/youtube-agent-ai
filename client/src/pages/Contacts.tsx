import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../lib/api';
import { useToast } from '../components/Toast';
import { StatusBadge } from '../components/StatusBadge';
import { EmailComposer } from '../components/EmailComposer';
import { formatNumber, formatDate } from '../lib/format';
import {
  MailIcon,
  ExternalIcon,
  BanIcon,
  SparklesIcon,
} from '../components/icons';
import type { Contact, ContactStatus } from '../types';

const STATUS_FILTERS: { value: '' | ContactStatus; label: string }[] = [
  { value: '', label: 'All statuses' },
  { value: 'new', label: 'New' },
  { value: 'queued', label: 'Queued' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'replied', label: 'Replied' },
  { value: 'bounced', label: 'Bounced' },
  { value: 'skipped', label: 'Skipped' },
];

export function Contacts() {
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [status, setStatus] = useState<'' | ContactStatus>('');
  const [hasEmail, setHasEmail] = useState<'' | 'true' | 'false'>('');
  const [search, setSearch] = useState('');
  const [compose, setCompose] = useState<Contact | null>(null);
  const [editing, setEditing] = useState<Contact | null>(null);

  const contacts = useQuery({
    queryKey: ['contacts', { status, hasEmail, search }],
    queryFn: () =>
      api.listContacts({
        status: status || undefined,
        hasEmail: hasEmail === '' ? undefined : hasEmail === 'true',
        search: search || undefined,
        limit: 200,
      }),
  });

  const blacklist = useMutation({
    mutationFn: (channelId: string) => api.addBlacklist(channelId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      queryClient.invalidateQueries({ queryKey: ['stats'] });
      notify('Channel blacklisted.', 'success');
    },
    onError: (e: unknown) =>
      notify(e instanceof ApiError ? e.message : 'Failed.', 'error'),
  });

  const items = contacts.data?.items ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Contacts</h1>
        <p className="text-sm text-slate-500">
          Every channel you have discovered, with its public email and outreach status.
        </p>
      </div>

      <div className="card flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-[180px] flex-1">
          <label className="label">Search</label>
          <input
            className="input"
            placeholder="Name, channel ID or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div>
          <label className="label">Status</label>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value as '' | ContactStatus)}>
            {STATUS_FILTERS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Email</label>
          <select className="input" value={hasEmail} onChange={(e) => setHasEmail(e.target.value as '' | 'true' | 'false')}>
            <option value="">Any</option>
            <option value="true">Has public email</option>
            <option value="false">No email</option>
          </select>
        </div>
      </div>

      <div className="card overflow-hidden">
        {contacts.isLoading ? (
          <p className="p-8 text-center text-sm text-slate-400">Loading…</p>
        ) : items.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-400">
            No contacts yet. Use Search or the Automation agent to discover creators.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="px-4 py-3 font-semibold">Channel</th>
                  <th className="px-4 py-3 font-semibold">Email</th>
                  <th className="px-4 py-3 font-semibold">Subs</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Last emailed</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((c) => (
                  <tr key={c.channel_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {c.thumbnail_url && (
                          <img src={c.thumbnail_url} alt="" className="h-8 w-8 rounded-full object-cover" />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-medium">
                            <span className="truncate">{c.title}</span>
                            <a
                              href={c.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-slate-400 hover:text-brand-600"
                            >
                              <ExternalIcon width={13} height={13} />
                            </a>
                          </div>
                          {c.country && (
                            <div className="text-xs text-slate-400">{c.country}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {c.email ? (
                        <span className="text-slate-600 dark:text-slate-300">{c.email}</span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {formatNumber(c.subscriber_count)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="px-4 py-3 text-slate-500">{formatDate(c.last_emailed_at)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => setCompose(c)}
                          disabled={!c.email}
                          className="btn-ghost !p-2"
                          title={c.email ? 'Compose email' : 'No public email'}
                        >
                          {c.status === 'contacted' || c.status === 'replied' ? (
                            <MailIcon width={16} height={16} />
                          ) : (
                            <SparklesIcon width={16} height={16} />
                          )}
                        </button>
                        <button
                          onClick={() => setEditing(c)}
                          className="btn-ghost !p-2 text-xs"
                          title="Edit status & notes"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => blacklist.mutate(c.channel_id)}
                          className="btn-ghost !p-2"
                          title="Blacklist"
                        >
                          <BanIcon width={16} height={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {compose && <EmailComposer contact={compose} onClose={() => setCompose(null)} />}
      {editing && <EditContactModal contact={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function EditContactModal({ contact, onClose }: { contact: Contact; onClose: () => void }) {
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [statusValue, setStatusValue] = useState<ContactStatus>(contact.status);
  const [notes, setNotes] = useState(contact.notes ?? '');

  const save = useMutation({
    mutationFn: () => api.updateContact(contact.channel_id, { status: statusValue, notes }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      queryClient.invalidateQueries({ queryKey: ['stats'] });
      notify('Contact updated.', 'success');
      onClose();
    },
    onError: (e: unknown) =>
      notify(e instanceof ApiError ? e.message : 'Update failed.', 'error'),
  });

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
      <div className="card w-full max-w-md p-5">
        <h2 className="mb-1 text-lg font-semibold">{contact.title}</h2>
        <p className="mb-4 text-sm text-slate-500">Update status and notes.</p>
        <div className="space-y-4">
          <div>
            <label className="label">Status</label>
            <select
              className="input"
              value={statusValue}
              onChange={(e) => setStatusValue(e.target.value as ContactStatus)}
            >
              {(['new', 'queued', 'contacted', 'replied', 'bounced', 'skipped'] as ContactStatus[]).map(
                (s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                )
              )}
            </select>
          </div>
          <div>
            <label className="label">Notes</label>
            <textarea
              className="input min-h-[120px] resize-y"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Private notes about this creator…"
            />
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button onClick={() => save.mutate()} disabled={save.isPending} className="btn-primary">
            {save.isPending ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}
