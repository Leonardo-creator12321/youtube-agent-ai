import { google, youtube_v3 } from 'googleapis';
import { settingsService } from './settings.service';
import { extractPublicEmail } from '../utils/email';
import type { SearchFilters, SearchResultChannel } from '../types';

export class ConfigError extends Error {}

function client(): youtube_v3.Youtube {
  const key = settingsService.youtubeApiKey();
  if (!key) {
    throw new ConfigError(
      'YouTube API key is not configured. Set it in Settings or in server/.env (YOUTUBE_API_KEY).'
    );
  }
  return google.youtube({ version: 'v3', auth: key });
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

interface ChannelStateLookup {
  isKnown: (channelId: string) => boolean;
  isContacted: (channelId: string) => boolean;
  isBlacklisted: (channelId: string) => boolean;
}

export const youtubeService = {
  /**
   * Searches channels by keyword and enriches each result with public
   * statistics, country and the public contact email (if any) found in the
   * channel description. Applies subscriber/country/activity filters locally.
   */
  async searchChannels(
    filters: SearchFilters,
    state: ChannelStateLookup
  ): Promise<SearchResultChannel[]> {
    const yt = client();
    const maxResults = Math.min(Math.max(filters.maxResults ?? 25, 1), 50);

    const searchRes = await yt.search.list({
      part: ['snippet'],
      q: filters.query,
      type: ['channel'],
      maxResults,
      ...(filters.language ? { relevanceLanguage: filters.language } : {}),
      ...(filters.regionCode ? { regionCode: filters.regionCode } : {}),
    });

    const channelIds = (searchRes.data.items ?? [])
      .map((i) => i.snippet?.channelId || i.id?.channelId)
      .filter((id): id is string => Boolean(id));

    if (channelIds.length === 0) return [];

    const details = await this.getChannelDetails(yt, channelIds);

    let results: SearchResultChannel[] = details.map((d) => {
      const email = extractPublicEmail(d.description);
      return {
        ...d,
        email,
        alreadyKnown: state.isKnown(d.channelId),
        alreadyContacted: state.isContacted(d.channelId),
        blacklisted: state.isBlacklisted(d.channelId),
      };
    });

    // Apply local filters that the Search API cannot express directly.
    results = results.filter((r) => {
      if (
        filters.minSubscribers != null &&
        (r.subscriberCount ?? 0) < filters.minSubscribers
      )
        return false;
      if (
        filters.maxSubscribers != null &&
        r.subscriberCount != null &&
        r.subscriberCount > filters.maxSubscribers
      )
        return false;
      if (filters.regionCode && r.country && r.country !== filters.regionCode)
        return false;
      if (filters.activeAfter && r.lastActivityAt) {
        if (new Date(r.lastActivityAt) < new Date(filters.activeAfter))
          return false;
      }
      if (filters.onlyWithEmail && !r.email) return false;
      return true;
    });

    return results;
  },

  /**
   * Fetches public details for a set of channel IDs, including the date of the
   * most recent public upload (used for the "activity date" filter).
   */
  async getChannelDetails(
    yt: youtube_v3.Youtube,
    channelIds: string[]
  ): Promise<Omit<SearchResultChannel, 'email' | 'alreadyKnown' | 'alreadyContacted' | 'blacklisted'>[]> {
    const out: Omit<
      SearchResultChannel,
      'email' | 'alreadyKnown' | 'alreadyContacted' | 'blacklisted'
    >[] = [];

    for (const ids of chunk(channelIds, 50)) {
      const res = await yt.channels.list({
        part: ['snippet', 'statistics', 'contentDetails', 'brandingSettings'],
        id: ids,
        maxResults: 50,
      });

      const items = res.data.items ?? [];

      // Resolve last activity for each channel via its uploads playlist.
      const uploadsPlaylists = items
        .map((c) => ({
          channelId: c.id!,
          uploads: c.contentDetails?.relatedPlaylists?.uploads,
        }))
        .filter((x) => x.uploads);

      const lastActivity = new Map<string, string | null>();
      await Promise.all(
        uploadsPlaylists.map(async ({ channelId, uploads }) => {
          try {
            const pl = await yt.playlistItems.list({
              part: ['snippet'],
              playlistId: uploads!,
              maxResults: 1,
            });
            const published =
              pl.data.items?.[0]?.snippet?.publishedAt ?? null;
            lastActivity.set(channelId, published);
          } catch {
            lastActivity.set(channelId, null);
          }
        })
      );

      for (const c of items) {
        const channelId = c.id!;
        const stats = c.statistics;
        const description =
          c.brandingSettings?.channel?.description ||
          c.snippet?.description ||
          '';
        out.push({
          channelId,
          title: c.snippet?.title ?? '(untitled channel)',
          url: `https://www.youtube.com/channel/${channelId}`,
          description,
          country: c.snippet?.country ?? c.brandingSettings?.channel?.country ?? null,
          subscriberCount:
            stats?.hiddenSubscriberCount || stats?.subscriberCount == null
              ? null
              : Number(stats.subscriberCount),
          videoCount: stats?.videoCount != null ? Number(stats.videoCount) : null,
          viewCount: stats?.viewCount != null ? Number(stats.viewCount) : null,
          thumbnailUrl:
            c.snippet?.thumbnails?.high?.url ||
            c.snippet?.thumbnails?.default?.url ||
            null,
          lastActivityAt: lastActivity.get(channelId) ?? null,
        });
      }
    }

    return out;
  },

  /** Fetches a single channel's public details by ID. */
  async getChannel(channelId: string): Promise<SearchResultChannel | null> {
    const yt = client();
    const details = await this.getChannelDetails(yt, [channelId]);
    const d = details[0];
    if (!d) return null;
    return {
      ...d,
      email: extractPublicEmail(d.description),
      alreadyKnown: false,
      alreadyContacted: false,
      blacklisted: false,
    };
  },
};
