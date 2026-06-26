export type ContactStatus =
  | 'new'
  | 'queued'
  | 'contacted'
  | 'replied'
  | 'bounced'
  | 'skipped';

export interface Contact {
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

export interface EmailDraft {
  id: number;
  channel_id: string;
  subject: string;
  body: string;
  source: 'manual' | 'automation';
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

export interface RateLimitStatus {
  sentToday: number;
  maxDailyEmails: number;
  remainingToday: number;
  minSecondsBetweenEmails: number;
  secondsUntilNextAllowed: number;
  canSendNow: boolean;
  warning: string | null;
}

export interface Stats {
  totals: {
    channels: number;
    withEmail: number;
    contacted: number;
    replied: number;
    blacklisted: number;
    queued: number;
  };
  emails: { sent: number; failed: number; sentToday: number };
  byStatus: Record<string, number>;
  emailsPerDay: { date: string; count: number }[];
  rateLimit: RateLimitStatus;
}

export interface AuthStatus {
  configured: boolean;
  connectedEmail: string | null;
}

export type SettingsMap = Record<string, string>;

export interface BlacklistEntry {
  id: number;
  channel_id: string;
  reason: string | null;
  created_at: string;
}

export interface AutomationStep {
  channelId: string;
  title: string;
  email: string | null;
  action: 'queued' | 'sent' | 'skipped' | 'failed';
  detail: string;
}

export interface AutomationRunResult {
  startedAt: string;
  finishedAt: string;
  discovered: number;
  queued: number;
  sent: number;
  skipped: number;
  failed: number;
  autoSend: boolean;
  steps: AutomationStep[];
  warning: string | null;
}
