import { db } from '../db';
import { env } from '../config/env';
import type { SettingsMap } from '../types';

/**
 * Keys that may be configured at runtime from the Settings UI.
 * Each one falls back to the corresponding environment default when unset.
 */
export const SETTING_KEYS = {
  youtubeApiKey: 'youtube_api_key',
  aiApiKey: 'ai_api_key',
  aiBaseUrl: 'ai_base_url',
  aiModel: 'ai_model',
  maxDailyEmails: 'max_daily_emails',
  minSecondsBetweenEmails: 'min_seconds_between_emails',
  keywords: 'keywords',
  senderName: 'sender_name',
  senderRole: 'sender_role',
  senderCompany: 'sender_company',
  emailTone: 'email_tone',
  emailLanguage: 'email_language',
  callToAction: 'call_to_action',
  autoSend: 'auto_send',
} as const;

export type SettingKey = (typeof SETTING_KEYS)[keyof typeof SETTING_KEYS];

const SENSITIVE_KEYS = new Set<string>([
  SETTING_KEYS.youtubeApiKey,
  SETTING_KEYS.aiApiKey,
]);

const getStmt = db.prepare('SELECT value FROM settings WHERE key = ?');
const upsertStmt = db.prepare(`
  INSERT INTO settings (key, value) VALUES (@key, @value)
  ON CONFLICT(key) DO UPDATE SET value = excluded.value
`);
const allStmt = db.prepare('SELECT key, value FROM settings');

function rawGet(key: string): string | undefined {
  const row = getStmt.get(key) as { value: string } | undefined;
  return row?.value;
}

export const settingsService = {
  getString(key: SettingKey, fallback = ''): string {
    return rawGet(key) ?? fallback;
  },

  getNumber(key: SettingKey, fallback: number): number {
    const raw = rawGet(key);
    const n = Number(raw);
    return raw !== undefined && Number.isFinite(n) ? n : fallback;
  },

  getBool(key: SettingKey, fallback = false): boolean {
    const raw = rawGet(key);
    if (raw === undefined) return fallback;
    return raw === 'true' || raw === '1';
  },

  set(key: string, value: string): void {
    upsertStmt.run({ key, value });
  },

  setMany(values: Record<string, string>): void {
    const tx = db.transaction((entries: Record<string, string>) => {
      for (const [key, value] of Object.entries(entries)) {
        upsertStmt.run({ key, value: String(value ?? '') });
      }
    });
    tx(values);
  },

  /** Effective YouTube API key (DB override, then env). */
  youtubeApiKey(): string {
    return this.getString(SETTING_KEYS.youtubeApiKey) || env.youtubeApiKey;
  },

  aiConfig() {
    return {
      apiKey: this.getString(SETTING_KEYS.aiApiKey) || env.ai.apiKey,
      baseUrl: this.getString(SETTING_KEYS.aiBaseUrl) || env.ai.baseUrl,
      model: this.getString(SETTING_KEYS.aiModel) || env.ai.model,
    };
  },

  limits() {
    return {
      maxDailyEmails: this.getNumber(
        SETTING_KEYS.maxDailyEmails,
        env.limits.maxDailyEmails
      ),
      minSecondsBetweenEmails: this.getNumber(
        SETTING_KEYS.minSecondsBetweenEmails,
        env.limits.minSecondsBetweenEmails
      ),
    };
  },

  keywords(): string[] {
    return this.getString(SETTING_KEYS.keywords)
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
  },

  autoSend(): boolean {
    return this.getBool(SETTING_KEYS.autoSend, false);
  },

  /**
   * Returns all settings as a map, merged with environment defaults so the UI
   * always shows the effective value. Sensitive secrets are masked.
   */
  publicSnapshot(): SettingsMap {
    const stored: SettingsMap = {};
    for (const row of allStmt.all() as { key: string; value: string }[]) {
      stored[row.key] = row.value;
    }

    const effective: SettingsMap = {
      [SETTING_KEYS.youtubeApiKey]:
        stored[SETTING_KEYS.youtubeApiKey] ?? env.youtubeApiKey,
      [SETTING_KEYS.aiApiKey]: stored[SETTING_KEYS.aiApiKey] ?? env.ai.apiKey,
      [SETTING_KEYS.aiBaseUrl]: stored[SETTING_KEYS.aiBaseUrl] ?? env.ai.baseUrl,
      [SETTING_KEYS.aiModel]: stored[SETTING_KEYS.aiModel] ?? env.ai.model,
      [SETTING_KEYS.maxDailyEmails]:
        stored[SETTING_KEYS.maxDailyEmails] ?? String(env.limits.maxDailyEmails),
      [SETTING_KEYS.minSecondsBetweenEmails]:
        stored[SETTING_KEYS.minSecondsBetweenEmails] ??
        String(env.limits.minSecondsBetweenEmails),
      [SETTING_KEYS.keywords]: stored[SETTING_KEYS.keywords] ?? '',
      [SETTING_KEYS.senderName]: stored[SETTING_KEYS.senderName] ?? '',
      [SETTING_KEYS.senderRole]: stored[SETTING_KEYS.senderRole] ?? '',
      [SETTING_KEYS.senderCompany]: stored[SETTING_KEYS.senderCompany] ?? '',
      [SETTING_KEYS.emailTone]: stored[SETTING_KEYS.emailTone] ?? 'friendly',
      [SETTING_KEYS.emailLanguage]: stored[SETTING_KEYS.emailLanguage] ?? 'en',
      [SETTING_KEYS.callToAction]: stored[SETTING_KEYS.callToAction] ?? '',
      [SETTING_KEYS.autoSend]: stored[SETTING_KEYS.autoSend] ?? 'false',
    };

    // Mask secrets: expose only whether a value is configured.
    for (const key of SENSITIVE_KEYS) {
      effective[key] = effective[key] ? '__SET__' : '';
    }

    return effective;
  },

  isSensitive(key: string): boolean {
    return SENSITIVE_KEYS.has(key);
  },
};
