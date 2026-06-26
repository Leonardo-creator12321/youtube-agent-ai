import { db } from '../db';
import { rateLimitService } from './rateLimit.service';

export interface Stats {
  totals: {
    channels: number;
    withEmail: number;
    contacted: number;
    replied: number;
    blacklisted: number;
    queued: number;
  };
  emails: {
    sent: number;
    failed: number;
    sentToday: number;
  };
  byStatus: Record<string, number>;
  emailsPerDay: { date: string; count: number }[];
  rateLimit: ReturnType<typeof rateLimitService.status>;
}

function scalar(sql: string): number {
  return (db.prepare(sql).get() as { c: number }).c;
}

export const statsService = {
  get(): Stats {
    const byStatusRows = db
      .prepare('SELECT status, COUNT(*) AS c FROM channels GROUP BY status')
      .all() as { status: string; c: number }[];
    const byStatus: Record<string, number> = {};
    for (const r of byStatusRows) byStatus[r.status] = r.c;

    const emailsPerDay = db
      .prepare(
        `SELECT date(created_at) AS date, COUNT(*) AS count
         FROM email_logs WHERE status = 'sent'
         GROUP BY date(created_at)
         ORDER BY date(created_at) DESC
         LIMIT 30`
      )
      .all() as { date: string; count: number }[];

    return {
      totals: {
        channels: scalar('SELECT COUNT(*) AS c FROM channels'),
        withEmail: scalar('SELECT COUNT(*) AS c FROM channels WHERE email IS NOT NULL'),
        contacted: scalar("SELECT COUNT(*) AS c FROM channels WHERE status = 'contacted'"),
        replied: scalar("SELECT COUNT(*) AS c FROM channels WHERE status = 'replied'"),
        blacklisted: scalar('SELECT COUNT(*) AS c FROM blacklist'),
        queued: scalar("SELECT COUNT(*) AS c FROM channels WHERE status = 'queued'"),
      },
      emails: {
        sent: scalar("SELECT COUNT(*) AS c FROM email_logs WHERE status = 'sent'"),
        failed: scalar("SELECT COUNT(*) AS c FROM email_logs WHERE status = 'failed'"),
        sentToday: scalar(
          "SELECT COUNT(*) AS c FROM email_logs WHERE status = 'sent' AND date(created_at) = date('now','localtime')"
        ),
      },
      byStatus,
      emailsPerDay: emailsPerDay.reverse(),
      rateLimit: rateLimitService.status(),
    };
  },
};
