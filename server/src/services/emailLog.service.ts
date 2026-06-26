import { db } from '../db';
import type { EmailLog } from '../types';

const insertStmt = db.prepare(`
  INSERT INTO email_logs
    (channel_id, channel_title, to_email, subject, body, status, gmail_message_id, error, attempts)
  VALUES
    (@channel_id, @channel_title, @to_email, @subject, @body, @status, @gmail_message_id, @error, @attempts)
  RETURNING *
`);

export const emailLogService = {
  record(entry: {
    channelId: string;
    channelTitle: string;
    toEmail: string;
    subject: string;
    body: string;
    status: 'sent' | 'failed' | 'retrying';
    gmailMessageId?: string | null;
    error?: string | null;
    attempts?: number;
  }): EmailLog {
    return insertStmt.get({
      channel_id: entry.channelId,
      channel_title: entry.channelTitle,
      to_email: entry.toEmail,
      subject: entry.subject,
      body: entry.body,
      status: entry.status,
      gmail_message_id: entry.gmailMessageId ?? null,
      error: entry.error ?? null,
      attempts: entry.attempts ?? 1,
    }) as EmailLog;
  },

  list(options: { limit?: number; offset?: number; status?: string } = {}): {
    items: EmailLog[];
    total: number;
  } {
    const where = options.status ? 'WHERE status = @status' : '';
    const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
    const offset = Math.max(options.offset ?? 0, 0);
    const params = { status: options.status, limit, offset };

    const total = (
      db.prepare(`SELECT COUNT(*) AS c FROM email_logs ${where}`).get(params) as {
        c: number;
      }
    ).c;
    const items = db
      .prepare(
        `SELECT * FROM email_logs ${where} ORDER BY created_at DESC LIMIT @limit OFFSET @offset`
      )
      .all(params) as EmailLog[];
    return { items, total };
  },

  /** Number of successfully sent emails since local midnight. */
  sentToday(): number {
    return (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM email_logs
           WHERE status = 'sent' AND date(created_at) = date('now','localtime')`
        )
        .get() as { c: number }
    ).c;
  },

  /** ISO timestamp of the most recent successful send, or null. */
  lastSentAt(): string | null {
    const row = db
      .prepare(
        `SELECT created_at FROM email_logs WHERE status = 'sent'
         ORDER BY created_at DESC LIMIT 1`
      )
      .get() as { created_at: string } | undefined;
    return row?.created_at ?? null;
  },
};
