import { db } from '../db';
import type {
  Channel,
  ContactStatus,
  SearchResultChannel,
  BlacklistEntry,
} from '../types';

const STATUSES: ContactStatus[] = [
  'new',
  'queued',
  'contacted',
  'replied',
  'bounced',
  'skipped',
];

const insertStmt = db.prepare(`
  INSERT INTO channels (
    channel_id, title, url, description, country, subscriber_count,
    video_count, view_count, thumbnail_url, last_activity_at,
    email, email_found_at, status, notes
  ) VALUES (
    @channel_id, @title, @url, @description, @country, @subscriber_count,
    @video_count, @view_count, @thumbnail_url, @last_activity_at,
    @email, @email_found_at, @status, @notes
  )
  ON CONFLICT(channel_id) DO UPDATE SET
    title = excluded.title,
    url = excluded.url,
    description = excluded.description,
    country = excluded.country,
    subscriber_count = excluded.subscriber_count,
    video_count = excluded.video_count,
    view_count = excluded.view_count,
    thumbnail_url = excluded.thumbnail_url,
    last_activity_at = excluded.last_activity_at,
    -- Never wipe a previously discovered email with a null.
    email = COALESCE(excluded.email, channels.email),
    email_found_at = CASE
      WHEN channels.email IS NULL AND excluded.email IS NOT NULL
      THEN datetime('now') ELSE channels.email_found_at END,
    updated_at = datetime('now')
  RETURNING *
`);

const byChannelIdStmt = db.prepare('SELECT * FROM channels WHERE channel_id = ?');
const byIdStmt = db.prepare('SELECT * FROM channels WHERE id = ?');
const knownIdsStmt = db.prepare('SELECT channel_id FROM channels');
const contactedIdsStmt = db.prepare(
  "SELECT channel_id FROM channels WHERE status IN ('contacted','replied')"
);
const blacklistIdsStmt = db.prepare('SELECT channel_id FROM blacklist');

export const contactsService = {
  /** Persists a search result as a contact (insert or update). */
  upsertFromSearch(r: SearchResultChannel): Channel {
    return insertStmt.get({
      channel_id: r.channelId,
      title: r.title,
      url: r.url,
      description: r.description || null,
      country: r.country,
      subscriber_count: r.subscriberCount,
      video_count: r.videoCount,
      view_count: r.viewCount,
      thumbnail_url: r.thumbnailUrl,
      last_activity_at: r.lastActivityAt,
      email: r.email,
      email_found_at: r.email ? new Date().toISOString() : null,
      status: 'new',
      notes: null,
    }) as Channel;
  },

  getByChannelId(channelId: string): Channel | undefined {
    return byChannelIdStmt.get(channelId) as Channel | undefined;
  },

  getById(id: number): Channel | undefined {
    return byIdStmt.get(id) as Channel | undefined;
  },

  list(options: {
    status?: ContactStatus;
    hasEmail?: boolean;
    search?: string;
    limit?: number;
    offset?: number;
  } = {}): { items: Channel[]; total: number } {
    const where: string[] = [];
    const params: Record<string, unknown> = {};

    if (options.status) {
      where.push('status = @status');
      params.status = options.status;
    }
    if (options.hasEmail === true) where.push('email IS NOT NULL');
    if (options.hasEmail === false) where.push('email IS NULL');
    if (options.search) {
      where.push('(title LIKE @q OR channel_id LIKE @q OR email LIKE @q)');
      params.q = `%${options.search}%`;
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
    const offset = Math.max(options.offset ?? 0, 0);

    const total = (
      db.prepare(`SELECT COUNT(*) AS c FROM channels ${whereSql}`).get(params) as {
        c: number;
      }
    ).c;

    const items = db
      .prepare(
        `SELECT * FROM channels ${whereSql}
         ORDER BY updated_at DESC LIMIT @limit OFFSET @offset`
      )
      .all({ ...params, limit, offset }) as Channel[];

    return { items, total };
  },

  update(
    channelId: string,
    patch: Partial<Pick<Channel, 'status' | 'notes' | 'email'>>
  ): Channel | undefined {
    const existing = this.getByChannelId(channelId);
    if (!existing) return undefined;

    if (patch.status && !STATUSES.includes(patch.status)) {
      throw new Error(`Invalid status: ${patch.status}`);
    }

    db.prepare(
      `UPDATE channels SET
         status = COALESCE(@status, status),
         notes = COALESCE(@notes, notes),
         email = COALESCE(@email, email),
         updated_at = datetime('now')
       WHERE channel_id = @channel_id`
    ).run({
      channel_id: channelId,
      status: patch.status ?? null,
      notes: patch.notes ?? null,
      email: patch.email ?? null,
    });

    return this.getByChannelId(channelId);
  },

  markContacted(channelId: string): void {
    db.prepare(
      `UPDATE channels
       SET status = 'contacted', last_emailed_at = datetime('now'),
           updated_at = datetime('now')
       WHERE channel_id = ?`
    ).run(channelId);
  },

  /**
   * A channel is eligible for (automated) contact only when it has a public
   * email, is not blacklisted, and has never been contacted before.
   */
  isEligibleForContact(channelId: string): {
    eligible: boolean;
    reason?: string;
  } {
    const c = this.getByChannelId(channelId);
    if (!c) return { eligible: false, reason: 'Channel not found in database.' };
    if (this.isBlacklisted(channelId))
      return { eligible: false, reason: 'Channel is blacklisted.' };
    if (!c.email)
      return { eligible: false, reason: 'No public email on record.' };
    if (c.status === 'contacted' || c.status === 'replied')
      return { eligible: false, reason: 'Channel was already contacted.' };
    return { eligible: true };
  },

  knownIds(): Set<string> {
    return new Set(
      (knownIdsStmt.all() as { channel_id: string }[]).map((r) => r.channel_id)
    );
  },

  contactedIds(): Set<string> {
    return new Set(
      (contactedIdsStmt.all() as { channel_id: string }[]).map(
        (r) => r.channel_id
      )
    );
  },

  // --- Blacklist -----------------------------------------------------------
  blacklistIds(): Set<string> {
    return new Set(
      (blacklistIdsStmt.all() as { channel_id: string }[]).map(
        (r) => r.channel_id
      )
    );
  },

  isBlacklisted(channelId: string): boolean {
    return Boolean(
      db.prepare('SELECT 1 FROM blacklist WHERE channel_id = ?').get(channelId)
    );
  },

  addToBlacklist(channelId: string, reason?: string): void {
    db.prepare(
      `INSERT INTO blacklist (channel_id, reason) VALUES (?, ?)
       ON CONFLICT(channel_id) DO UPDATE SET reason = excluded.reason`
    ).run(channelId, reason ?? null);
    db.prepare(
      "UPDATE channels SET status = 'skipped', updated_at = datetime('now') WHERE channel_id = ?"
    ).run(channelId);
  },

  removeFromBlacklist(channelId: string): void {
    db.prepare('DELETE FROM blacklist WHERE channel_id = ?').run(channelId);
  },

  listBlacklist(): BlacklistEntry[] {
    return db
      .prepare('SELECT * FROM blacklist ORDER BY created_at DESC')
      .all() as BlacklistEntry[];
  },
};
