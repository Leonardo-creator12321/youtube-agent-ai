import { db } from '../db';

export interface EmailDraft {
  id: number;
  channel_id: string;
  subject: string;
  body: string;
  source: 'manual' | 'automation';
  created_at: string;
  updated_at: string;
}

const upsertStmt = db.prepare(`
  INSERT INTO email_drafts (channel_id, subject, body, source)
  VALUES (@channel_id, @subject, @body, @source)
  ON CONFLICT(channel_id) DO UPDATE SET
    subject = excluded.subject,
    body = excluded.body,
    source = excluded.source,
    updated_at = datetime('now')
  RETURNING *
`);

export const draftsService = {
  save(
    channelId: string,
    subject: string,
    body: string,
    source: 'manual' | 'automation' = 'manual'
  ): EmailDraft {
    return upsertStmt.get({
      channel_id: channelId,
      subject,
      body,
      source,
    }) as EmailDraft;
  },

  get(channelId: string): EmailDraft | undefined {
    return db
      .prepare('SELECT * FROM email_drafts WHERE channel_id = ?')
      .get(channelId) as EmailDraft | undefined;
  },

  delete(channelId: string): void {
    db.prepare('DELETE FROM email_drafts WHERE channel_id = ?').run(channelId);
  },

  list(): EmailDraft[] {
    return db
      .prepare('SELECT * FROM email_drafts ORDER BY updated_at DESC')
      .all() as EmailDraft[];
  },
};
