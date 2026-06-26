export type ContactStatus =
  | 'new'
  | 'queued'
  | 'contacted'
  | 'replied'
  | 'bounced'
  | 'skipped';

export interface Channel {
  id: number;
  channel_id: string;
  title: string;
  url: string;
  description: string | null;
  country: string | null;
  subscriber_count: number | null;
  video_count: number | null;
  view_count: number | null;
  thumbnail_url: string | null;
  last_activity_at: string | null;
  email: string | null;
  email_found_at: string | null;
  status: ContactStatus;
  last_emailed_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmailLog {
  id: number;
  channel_id: string;
  channel_title: string;
  to_email: string;
  subject: string;
  body: string;
  status: 'sent' | 'failed' | 'retrying';
  gmail_message_id: string | null;
  error: string | null;
  attempts: number;
  created_at: string;
}

export interface OAuthToken {
  id: number;
  email: string;
  access_token: string;
  refresh_token: string | null;
  scope: string | null;
  token_type: string | null;
  expiry_date: number | null;
  created_at: string;
  updated_at: string;
}

export interface BlacklistEntry {
  id: number;
  channel_id: string;
  reason: string | null;
  created_at: string;
}

/** Public, API-derived view of a channel returned by a YouTube search. */
export interface SearchResultChannel {
  channelId: string;
  title: string;
  url: string;
  description: string;
  country: string | null;
  subscriberCount: number | null;
  videoCount: number | null;
  viewCount: number | null;
  thumbnailUrl: string | null;
  lastActivityAt: string | null;
  email: string | null;
  alreadyKnown: boolean;
  alreadyContacted: boolean;
  blacklisted: boolean;
}

export interface SearchFilters {
  query: string;
  language?: string;
  regionCode?: string;
  minSubscribers?: number;
  maxSubscribers?: number;
  activeAfter?: string; // ISO date; channel must have uploaded after this
  maxResults?: number;
  onlyWithEmail?: boolean;
}

export type SettingsMap = Record<string, string>;
