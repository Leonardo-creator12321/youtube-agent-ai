import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { env } from '../config/env';

const dir = path.dirname(env.databasePath);
if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir, { recursive: true });
}

export const db = new Database(env.databasePath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

/**
 * Idempotent schema creation. Safe to run on every boot.
 *
 * This runs immediately when the module is first imported (see the call at the
 * bottom of this file) so that every service module — which prepares its SQL
 * statements at import time — sees a fully-migrated database.
 */
export function migrate(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS channels (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id        TEXT NOT NULL UNIQUE,
      title             TEXT NOT NULL,
      url               TEXT NOT NULL,
      description       TEXT,
      country           TEXT,
      subscriber_count  INTEGER,
      video_count       INTEGER,
      view_count        INTEGER,
      thumbnail_url     TEXT,
      last_activity_at  TEXT,
      email             TEXT,
      email_found_at    TEXT,
      status            TEXT NOT NULL DEFAULT 'new',
      last_emailed_at   TEXT,
      notes             TEXT,
      created_at        TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_channels_status ON channels(status);
    CREATE INDEX IF NOT EXISTS idx_channels_email ON channels(email);

    CREATE TABLE IF NOT EXISTS email_logs (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id       TEXT NOT NULL,
      channel_title    TEXT NOT NULL,
      to_email         TEXT NOT NULL,
      subject          TEXT NOT NULL,
      body             TEXT NOT NULL,
      status           TEXT NOT NULL,
      gmail_message_id TEXT,
      error            TEXT,
      attempts         INTEGER NOT NULL DEFAULT 1,
      created_at       TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_email_logs_channel ON email_logs(channel_id);
    CREATE INDEX IF NOT EXISTS idx_email_logs_created ON email_logs(created_at);

    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS oauth_tokens (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      email         TEXT NOT NULL UNIQUE,
      access_token  TEXT NOT NULL,
      refresh_token TEXT,
      scope         TEXT,
      token_type    TEXT,
      expiry_date   INTEGER,
      created_at    TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS blacklist (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id TEXT NOT NULL UNIQUE,
      reason     TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- One pending, AI-generated draft per channel, awaiting review/approval.
    CREATE TABLE IF NOT EXISTS email_drafts (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id TEXT NOT NULL UNIQUE,
      subject    TEXT NOT NULL,
      body       TEXT NOT NULL,
      source     TEXT NOT NULL DEFAULT 'manual',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

// Ensure the schema exists before any service module prepares its statements.
migrate();
