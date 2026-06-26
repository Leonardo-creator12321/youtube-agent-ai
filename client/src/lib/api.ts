import type {
  AuthStatus,
  AutomationRunResult,
  BlacklistEntry,
  Contact,
  ContactStatus,
  EmailDraft,
  EmailLog,
  RateLimitStatus,
  SearchResultChannel,
  SettingsMap,
  Stats,
} from '../types';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let code: string | undefined;
    try {
      const data = await res.json();
      message = data.error || message;
      code = data.code;
      if (data.details?.length) {
        message += `: ${data.details
          .map((d: { path: string; message: string }) => `${d.path} ${d.message}`)
          .join(', ')}`;
      }
    } catch {
      /* non-JSON error */
    }
    throw new ApiError(res.status, message, code);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export interface SearchFilters {
  query: string;
  language?: string;
  regionCode?: string;
  minSubscribers?: number;
  maxSubscribers?: number;
  activeAfter?: string;
  maxResults?: number;
  onlyWithEmail?: boolean;
}

export const api = {
  health: () =>
    request<{
      status: string;
      youtubeConfigured: boolean;
      aiConfigured: boolean;
      gmailConfigured: boolean;
      gmailConnected: boolean;
    }>('/health'),

  // Search
  search: (filters: SearchFilters) =>
    request<{ query: string; count: number; results: SearchResultChannel[] }>(
      '/search',
      { method: 'POST', body: JSON.stringify(filters) }
    ),
  importChannel: (channelId: string) =>
    request<{ contact: Contact }>('/search/import', {
      method: 'POST',
      body: JSON.stringify({ channelId }),
    }),

  // Contacts
  listContacts: (params: {
    status?: ContactStatus;
    hasEmail?: boolean;
    search?: string;
    limit?: number;
    offset?: number;
  } = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.hasEmail !== undefined) qs.set('hasEmail', String(params.hasEmail));
    if (params.search) qs.set('search', params.search);
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.offset) qs.set('offset', String(params.offset));
    return request<{ items: Contact[]; total: number }>(
      `/contacts?${qs.toString()}`
    );
  },
  getContact: (channelId: string) =>
    request<{ contact: Contact }>(`/contacts/${channelId}`),
  updateContact: (
    channelId: string,
    patch: Partial<Pick<Contact, 'status' | 'notes' | 'email'>>
  ) =>
    request<{ contact: Contact }>(`/contacts/${channelId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  // Blacklist
  listBlacklist: () =>
    request<{ items: BlacklistEntry[] }>('/contacts/blacklist/all'),
  addBlacklist: (channelId: string, reason?: string) =>
    request<{ ok: boolean }>('/contacts/blacklist', {
      method: 'POST',
      body: JSON.stringify({ channelId, reason }),
    }),
  removeBlacklist: (channelId: string) =>
    request<{ ok: boolean }>(`/contacts/blacklist/${channelId}`, {
      method: 'DELETE',
    }),

  // Emails
  generateEmail: (channelId: string) =>
    request<{ draft: EmailDraft }>('/emails/generate', {
      method: 'POST',
      body: JSON.stringify({ channelId }),
    }),
  getDraft: (channelId: string) =>
    request<{ draft: EmailDraft | null }>(`/emails/draft/${channelId}`),
  saveDraft: (channelId: string, subject: string, body: string) =>
    request<{ draft: EmailDraft }>('/emails/draft', {
      method: 'PUT',
      body: JSON.stringify({ channelId, subject, body }),
    }),
  sendEmail: (channelId: string, subject: string, body: string) =>
    request<{ ok: boolean; log: EmailLog; rateLimit: RateLimitStatus }>(
      '/emails/send',
      { method: 'POST', body: JSON.stringify({ channelId, subject, body }) }
    ),
  listLogs: (params: { limit?: number; offset?: number; status?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.offset) qs.set('offset', String(params.offset));
    if (params.status) qs.set('status', params.status);
    return request<{ items: EmailLog[]; total: number }>(
      `/emails/logs?${qs.toString()}`
    );
  },
  rateLimit: () => request<RateLimitStatus>('/emails/rate-limit'),

  // Auth
  authStatus: () => request<AuthStatus>('/auth/status'),
  disconnectGoogle: () =>
    request<{ ok: boolean }>('/auth/google/disconnect', { method: 'POST' }),

  // Settings
  getSettings: () => request<{ settings: SettingsMap }>('/settings'),
  saveSettings: (settings: SettingsMap) =>
    request<{ settings: SettingsMap }>('/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  // Stats
  stats: () => request<Stats>('/stats'),

  // Automation
  automationStatus: () =>
    request<{ running: boolean; lastRun: AutomationRunResult | null }>(
      '/automation/status'
    ),
  runAutomation: (input: {
    query?: string;
    autoSendOverride?: boolean;
    filters?: Partial<Omit<SearchFilters, 'query'>>;
  }) =>
    request<{ result: AutomationRunResult }>('/automation/run', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  automationDrafts: () =>
    request<{ items: EmailDraft[] }>('/automation/drafts'),
};
