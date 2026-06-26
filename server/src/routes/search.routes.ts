import { Router } from 'express';
import { z } from 'zod';
import { youtubeService } from '../services/youtube.service';
import { contactsService } from '../services/contacts.service';
import { asyncHandler } from '../middleware/error';

export const searchRouter = Router();

const searchSchema = z.object({
  query: z.string().min(1, 'A search query is required.'),
  language: z.string().min(2).max(5).optional(),
  regionCode: z.string().length(2).optional(),
  minSubscribers: z.coerce.number().int().min(0).optional(),
  maxSubscribers: z.coerce.number().int().min(0).optional(),
  activeAfter: z.string().datetime().optional(),
  maxResults: z.coerce.number().int().min(1).max(50).optional(),
  onlyWithEmail: z.coerce.boolean().optional(),
});

searchRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const filters = searchSchema.parse(req.body);

    const knownIds = contactsService.knownIds();
    const contactedIds = contactsService.contactedIds();
    const blacklistIds = contactsService.blacklistIds();

    const results = await youtubeService.searchChannels(filters, {
      isKnown: (id) => knownIds.has(id),
      isContacted: (id) => contactedIds.has(id),
      isBlacklisted: (id) => blacklistIds.has(id),
    });

    res.json({ query: filters.query, count: results.length, results });
  })
);

// Persist a single search result as a tracked contact.
const importSchema = z.object({
  channelId: z.string().min(1),
});

searchRouter.post(
  '/import',
  asyncHandler(async (req, res) => {
    const { channelId } = importSchema.parse(req.body);
    const channel = await youtubeService.getChannel(channelId);
    if (!channel) {
      res.status(404).json({ error: 'Channel not found.' });
      return;
    }
    const saved = contactsService.upsertFromSearch(channel);
    res.json({ contact: saved });
  })
);
