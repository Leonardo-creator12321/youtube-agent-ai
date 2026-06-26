import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

function num(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Environment configuration. These values are read once at boot.
 * Runtime-editable settings (API keys, AI model, limits) are layered on top
 * of these defaults by the settings service and persisted in the database.
 */
export const env = {
  port: num(process.env.PORT, 4000),
  corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  databasePath: path.resolve(
    process.cwd(),
    process.env.DATABASE_PATH || './data/outreach.db'
  ),

  youtubeApiKey: process.env.YOUTUBE_API_KEY || '',

  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    redirectUri:
      process.env.GOOGLE_REDIRECT_URI ||
      'http://localhost:4000/api/auth/google/callback',
  },

  ai: {
    apiKey: process.env.AI_API_KEY || '',
    baseUrl: process.env.AI_BASE_URL || 'https://api.openai.com/v1',
    model: process.env.AI_MODEL || 'gpt-4o-mini',
  },

  limits: {
    maxDailyEmails: num(process.env.MAX_DAILY_EMAILS, 40),
    minSecondsBetweenEmails: num(process.env.MIN_SECONDS_BETWEEN_EMAILS, 45),
  },
} as const;

export type Env = typeof env;
