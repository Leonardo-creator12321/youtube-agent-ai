import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../lib/api';
import { useToast } from './Toast';
import { formatNumber } from '../lib/format';
import type { Contact } from '../types';
import { SparklesIcon, SendIcon, XIcon, ExternalIcon } from './icons';

interface Props {
  contact: Contact;
  onClose: () => void;
}

export function EmailComposer({ contact, onClose }: Props) {
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [dirty, setDirty] = useState(false);

  const authStatus = useQuery({ queryKey: ['auth-status'], queryFn: api.authStatus });
  const rateLimit = useQuery({ queryKey: ['rate-limit'], queryFn: api.rateLimit });

  const draftQuery = useQuery({
    queryKey: ['draft', contact.channel_id],
    queryFn: () => api.getDraft(contact.channel_id),
  });

  useEffect(() => {
    const d = draftQuery.data?.draft;
    if (d && !dirty) {
      setSubject(d.subject);
      setBody(d.body);
    }
  }, [draftQuery.data, dirty]);

  const generate = useMutation({
    mutationFn: () => api.generateEmail(contact.channel_id),
    onSuccess: (res) => {
      setSubject(res.draft.subject);
      setBody(res.draft.body);
      setDirty(false);
      notify('Personalized email generated.', 'success');
    },
    onError: (e: unknown) =>
      notify(e instanceof ApiError ? e.message : 'Generation failed.', 'error'),
  });

  const saveDraft = useMutation({
    mutationFn: () => api.saveDraft(contact.channel_id, subject, body),
    onSuccess: () => {
      setDirty(false);
      notify('Draft saved.', 'success');
    },
    onError: (e: unknown) =>
      notify(e instanceof ApiError ? e.message : 'Could not save draft.', 'error'),
  });

  const send = useMutation({
    mutationFn: () => api.sendEmail(contact.channel_id, subject, body),
    onSuccess: (res) => {
      if (res.ok) {
        notify(`Email sent to ${contact.title}.`, 'success');
        queryClient.invalidateQueries({ queryKey: ['contacts'] });
        queryClient.invalidateQueries({ queryKey: ['stats'] });
        queryClient.invalidateQueries({ queryKey: ['rate-limit'] });
        queryClient.invalidateQueries({ queryKey: ['logs'] });
        onClose();
      } else {
        notify(`Send failed: ${res.log.error ?? 'unknown error'}`, 'error');
      }
    },
    onError: (e: unknown) =>
      notify(e instanceof ApiError ? e.message : 'Send failed.', 'error'),
  });

  const alreadyContacted =
    contact.status === 'contacted' || contact.status === 'replied';
  const noEmail = !contact.email;
  const notConnected = !authStatus.data?.connectedEmail;
  const rl = rateLimit.data;
  const canSend =
    !alreadyContacted &&
    !noEmail &&
    !notConnected &&
    Boolean(subject.trim()) &&
    Boolean(body.trim()) &&
    (rl?.canSendNow ?? false);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
      <div className="card flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden">
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-lg font-semibold">{contact.title}</h2>
              <a
                href={contact.url}
                target="_blank"
                rel="noreferrer"
                className="text-slate-400 hover:text-brand-600"
                title="Open channel on YouTube"
              >
                <ExternalIcon width={16} height={16} />
              </a>
            </div>
            <p className="mt-0.5 text-sm text-slate-500">
              {contact.email ?? 'No public email'} ·{' '}
              {formatNumber(contact.subscriber_count)} subscribers
            </p>
          </div>
          <button onClick={onClose} className="btn-ghost h-8 w-8 !px-0" aria-label="Close">
            <XIcon />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {alreadyContacted && (
            <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-300">
              This channel was already contacted. To protect your sender
              reputation, the app will not contact it again.
            </div>
          )}
          {noEmail && (
            <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
              No public email was found for this channel, so it cannot be
              contacted.
            </div>
          )}
          {notConnected && (
            <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
              Connect a Google account in Settings to enable sending.
            </div>
          )}
          {rl?.warning && !alreadyContacted && !noEmail && (
            <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
              {rl.warning}
            </div>
          )}

          <div className="mb-3">
            <button
              onClick={() => generate.mutate()}
              disabled={generate.isPending || noEmail}
              className="btn-secondary"
            >
              <SparklesIcon width={16} height={16} />
              {generate.isPending
                ? 'Generating…'
                : subject
                  ? 'Regenerate with AI'
                  : 'Generate with AI'}
            </button>
          </div>

          <div className="mb-3">
            <label className="label">Subject</label>
            <input
              className="input"
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                setDirty(true);
              }}
              placeholder="Email subject"
            />
          </div>
          <div>
            <label className="label">Message</label>
            <textarea
              className="input min-h-[240px] resize-y font-normal leading-relaxed"
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                setDirty(true);
              }}
              placeholder="Click “Generate with AI” or write your message…"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-200 px-5 py-4 dark:border-slate-800">
          <button
            onClick={() => saveDraft.mutate()}
            disabled={saveDraft.isPending || (!subject && !body)}
            className="btn-ghost"
          >
            {saveDraft.isPending ? 'Saving…' : 'Save draft'}
          </button>
          <div className="flex items-center gap-2">
            <button onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button
              onClick={() => send.mutate()}
              disabled={!canSend || send.isPending}
              className="btn-primary"
              title={!canSend ? 'Sending is not available right now' : 'Send email'}
            >
              <SendIcon width={16} height={16} />
              {send.isPending ? 'Sending…' : 'Send email'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
