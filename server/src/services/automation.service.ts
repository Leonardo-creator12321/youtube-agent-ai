import { youtubeService } from './youtube.service';
import { contactsService } from './contacts.service';
import { aiService } from './ai.service';
import { draftsService } from './drafts.service';
import { outreachService } from './outreach.service';
import { rateLimitService } from './rateLimit.service';
import { settingsService } from './settings.service';
import type { SearchFilters } from '../types';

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

interface AutomationState {
  running: boolean;
  lastRun: AutomationRunResult | null;
}

const state: AutomationState = { running: false, lastRun: null };

export const automationService = {
  isRunning(): boolean {
    return state.running;
  },

  getLastRun(): AutomationRunResult | null {
    return state.lastRun;
  },

  /**
   * Runs one discovery + outreach cycle:
   *  1. Search YouTube using the provided query (or configured keywords).
   *  2. Keep only channels with a public email, not blacklisted, never contacted.
   *  3. Generate a personalized draft for each.
   *  4. If auto-send is enabled AND rate limits allow, send it; otherwise queue
   *     it for manual approval.
   */
  async runCycle(input: {
    query?: string;
    filters?: Partial<SearchFilters>;
    autoSendOverride?: boolean;
  }): Promise<AutomationRunResult> {
    if (state.running) {
      throw new Error('An automation cycle is already running.');
    }
    state.running = true;
    const startedAt = new Date().toISOString();
    const steps: AutomationStep[] = [];
    let queued = 0;
    let sent = 0;
    let skipped = 0;
    let failed = 0;

    const autoSend = input.autoSendOverride ?? settingsService.autoSend();

    try {
      const keywords = settingsService.keywords();
      const query =
        input.query?.trim() ||
        keywords[Math.floor(Math.random() * Math.max(keywords.length, 1))] ||
        '';

      if (!query) {
        throw new Error(
          'No search query provided and no keywords configured in Settings.'
        );
      }

      const results = await youtubeService.searchChannels(
        {
          query,
          maxResults: input.filters?.maxResults ?? 25,
          onlyWithEmail: true,
          language: input.filters?.language,
          regionCode: input.filters?.regionCode,
          minSubscribers: input.filters?.minSubscribers,
          maxSubscribers: input.filters?.maxSubscribers,
          activeAfter: input.filters?.activeAfter,
        },
        {
          isKnown: (id) => Boolean(contactsService.getByChannelId(id)),
          isContacted: (id) => contactsService.contactedIds().has(id),
          isBlacklisted: (id) => contactsService.isBlacklisted(id),
        }
      );

      for (const r of results) {
        if (!r.email) {
          skipped++;
          steps.push({
            channelId: r.channelId,
            title: r.title,
            email: null,
            action: 'skipped',
            detail: 'No public email.',
          });
          continue;
        }
        if (r.blacklisted) {
          skipped++;
          steps.push({
            channelId: r.channelId,
            title: r.title,
            email: r.email,
            action: 'skipped',
            detail: 'Blacklisted.',
          });
          continue;
        }
        if (r.alreadyContacted) {
          skipped++;
          steps.push({
            channelId: r.channelId,
            title: r.title,
            email: r.email,
            action: 'skipped',
            detail: 'Already contacted previously.',
          });
          continue;
        }

        // Persist as a known contact.
        const contact = contactsService.upsertFromSearch(r);

        // Generate a personalized draft.
        let draft;
        try {
          draft = await aiService.generateEmail(contact);
        } catch (err) {
          failed++;
          steps.push({
            channelId: r.channelId,
            title: r.title,
            email: r.email,
            action: 'failed',
            detail: `AI generation failed: ${
              err instanceof Error ? err.message : String(err)
            }`,
          });
          continue;
        }

        draftsService.save(r.channelId, draft.subject, draft.body, 'automation');

        if (autoSend && rateLimitService.status().canSendNow) {
          try {
            const result = await outreachService.sendToContact(
              r.channelId,
              draft
            );
            if (result.ok) {
              sent++;
              draftsService.delete(r.channelId);
              steps.push({
                channelId: r.channelId,
                title: r.title,
                email: r.email,
                action: 'sent',
                detail: 'Email sent automatically.',
              });
            } else {
              failed++;
              steps.push({
                channelId: r.channelId,
                title: r.title,
                email: r.email,
                action: 'failed',
                detail: result.log.error ?? 'Send failed.',
              });
            }
          } catch (err) {
            // Likely a rate-limit stop: queue the rest for approval instead.
            queued++;
            contactsService.update(r.channelId, { status: 'queued' });
            steps.push({
              channelId: r.channelId,
              title: r.title,
              email: r.email,
              action: 'queued',
              detail: `Queued (could not auto-send: ${
                err instanceof Error ? err.message : String(err)
              }).`,
            });
          }
        } else {
          queued++;
          contactsService.update(r.channelId, { status: 'queued' });
          steps.push({
            channelId: r.channelId,
            title: r.title,
            email: r.email,
            action: 'queued',
            detail: autoSend
              ? 'Queued (rate limit reached; awaiting capacity).'
              : 'Queued for your approval.',
          });
        }
      }

      const result: AutomationRunResult = {
        startedAt,
        finishedAt: new Date().toISOString(),
        discovered: results.length,
        queued,
        sent,
        skipped,
        failed,
        autoSend,
        steps,
        warning: rateLimitService.status().warning,
      };
      state.lastRun = result;
      return result;
    } finally {
      state.running = false;
    }
  },
};
