import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, ApiError, type SearchFilters } from '../lib/api';
import { useToast } from '../components/Toast';
import { formatNumber, formatDate, truncate } from '../lib/format';
import {
  SearchIcon,
  MailIcon,
  ExternalIcon,
  BanIcon,
  CheckIcon,
  SparklesIcon,
} from '../components/icons';
import type { Contact, SearchResultChannel } from '../types';
import { EmailComposer } from '../components/EmailComposer';

const LANGUAGES = [
  { code: '', label: 'Any language' },
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Spanish' },
  { code: 'pt', label: 'Portuguese' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'it', label: 'Italian' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ja', label: 'Japanese' },
  { code: 'ko', label: 'Korean' },
];

export function Search() {
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState('');
  const [regionCode, setRegionCode] = useState('');
  const [minSubscribers, setMinSubscribers] = useState('');
  const [maxSubscribers, setMaxSubscribers] = useState('');
  const [activeAfter, setActiveAfter] = useState('');
  const [onlyWithEmail, setOnlyWithEmail] = useState(false);
  const [maxResults, setMaxResults] = useState('25');

  const [results, setResults] = useState<SearchResultChannel[]>([]);
  const [composeContact, setComposeContact] = useState<Contact | null>(null);

  const search = useMutation({
    mutationFn: () => {
      const filters: SearchFilters = { query: query.trim() };
      if (language) filters.language = language;
      if (regionCode.trim()) filters.regionCode = regionCode.trim().toUpperCase();
      if (minSubscribers) filters.minSubscribers = Number(minSubscribers);
      if (maxSubscribers) filters.maxSubscribers = Number(maxSubscribers);
      if (activeAfter) filters.activeAfter = new Date(activeAfter).toISOString();
      if (onlyWithEmail) filters.onlyWithEmail = true;
      if (maxResults) filters.maxResults = Number(maxResults);
      return api.search(filters);
    },
    onSuccess: (res) => {
      setResults(res.results);
      if (res.results.length === 0) notify('No channels matched your filters.', 'info');
    },
    onError: (e: unknown) =>
      notify(e instanceof ApiError ? e.message : 'Search failed.', 'error'),
  });

  const importAndCompose = useMutation({
    mutationFn: (channelId: string) => api.importChannel(channelId),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      queryClient.invalidateQueries({ queryKey: ['stats'] });
      setComposeContact(res.contact);
    },
    onError: (e: unknown) =>
      notify(e instanceof ApiError ? e.message : 'Could not import channel.', 'error'),
  });

  const blacklist = useMutation({
    mutationFn: (channelId: string) => api.addBlacklist(channelId, 'Manually skipped from search'),
    onSuccess: (_res, channelId) => {
      setResults((r) =>
        r.map((c) => (c.channelId === channelId ? { ...c, blacklisted: true } : c))
      );
      queryClient.invalidateQueries({ queryKey: ['stats'] });
      notify('Channel added to blacklist.', 'success');
    },
    onError: (e: unknown) =>
      notify(e instanceof ApiError ? e.message : 'Could not blacklist.', 'error'),
  });

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      notify('Enter a keyword to search.', 'error');
      return;
    }
    search.mutate();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Search creators</h1>
        <p className="text-sm text-slate-500">
          Find YouTube channels by keyword. Only public information is shown.
        </p>
      </div>

      <form onSubmit={onSubmit} className="card space-y-4 p-5">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <SearchIcon className="absolute left-3 top-2.5 text-slate-400" width={18} height={18} />
            <input
              className="input pl-10"
              placeholder="e.g. indie game developers, vegan cooking, tech reviews…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <button type="submit" className="btn-primary sm:w-36" disabled={search.isPending}>
            {search.isPending ? 'Searching…' : 'Search'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          <div>
            <label className="label">Language</label>
            <select className="input" value={language} onChange={(e) => setLanguage(e.target.value)}>
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Country (ISO-2)</label>
            <input
              className="input uppercase"
              placeholder="US"
              maxLength={2}
              value={regionCode}
              onChange={(e) => setRegionCode(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Min subs</label>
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
            <label className="label">Max subs</label>
            <input
              className="input"
              type="number"
              min={0}
              placeholder="500000"
              value={maxSubscribers}
              onChange={(e) => setMaxSubscribers(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Active after</label>
            <input
              className="input"
              type="date"
              value={activeAfter}
              onChange={(e) => setActiveAfter(e.target.value)}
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
        </div>

        <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            checked={onlyWithEmail}
            onChange={(e) => setOnlyWithEmail(e.target.checked)}
          />
          Only show channels with a public email
        </label>
      </form>

      {results.length > 0 && (
        <div className="space-y-3">
          <p className="text-sm text-slate-500">{results.length} channel(s) found</p>
          {results.map((c) => (
            <ResultCard
              key={c.channelId}
              channel={c}
              onContact={() => importAndCompose.mutate(c.channelId)}
              onBlacklist={() => blacklist.mutate(c.channelId)}
              contacting={importAndCompose.isPending}
            />
          ))}
        </div>
      )}

      {composeContact && (
        <EmailComposer contact={composeContact} onClose={() => setComposeContact(null)} />
      )}
    </div>
  );
}

function ResultCard({
  channel,
  onContact,
  onBlacklist,
  contacting,
}: {
  channel: SearchResultChannel;
  onContact: () => void;
  onBlacklist: () => void;
  contacting: boolean;
}) {
  return (
    <div className="card flex gap-4 p-4">
      {channel.thumbnailUrl ? (
        <img
          src={channel.thumbnailUrl}
          alt=""
          className="h-14 w-14 shrink-0 rounded-full object-cover"
        />
      ) : (
        <div className="h-14 w-14 shrink-0 rounded-full bg-slate-200 dark:bg-slate-700" />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold">{channel.title}</h3>
          <a
            href={channel.url}
            target="_blank"
            rel="noreferrer"
            className="text-slate-400 hover:text-brand-600"
            title="Open on YouTube"
          >
            <ExternalIcon width={15} height={15} />
          </a>
          {channel.email ? (
            <span className="badge bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <MailIcon width={12} height={12} /> <span className="ml-1">{channel.email}</span>
            </span>
          ) : (
            <span className="badge bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              No public email
            </span>
          )}
          {channel.alreadyContacted && (
            <span className="badge bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              Already contacted
            </span>
          )}
          {channel.blacklisted && (
            <span className="badge bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300">
              Blacklisted
            </span>
          )}
        </div>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
          <span>{formatNumber(channel.subscriberCount)} subscribers</span>
          <span>{formatNumber(channel.videoCount)} videos</span>
          {channel.country && <span>Country: {channel.country}</span>}
          {channel.lastActivityAt && (
            <span>Last upload: {formatDate(channel.lastActivityAt)}</span>
          )}
        </div>
        {channel.description && (
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {truncate(channel.description, 180)}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={onContact}
            disabled={!channel.email || channel.alreadyContacted || channel.blacklisted || contacting}
            className="btn-primary !py-1.5 text-xs"
            title={
              !channel.email
                ? 'No public email to contact'
                : channel.alreadyContacted
                  ? 'Already contacted'
                  : 'Generate and send an email'
            }
          >
            <SparklesIcon width={14} height={14} />
            {channel.alreadyContacted ? 'Contacted' : 'Compose email'}
          </button>
          {!channel.blacklisted && (
            <button onClick={onBlacklist} className="btn-ghost !py-1.5 text-xs">
              <BanIcon width={14} height={14} /> Blacklist
            </button>
          )}
          {channel.alreadyKnown && (
            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
              <CheckIcon width={14} height={14} /> Saved in contacts
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
