import { Router } from 'express';
import { z } from 'zod';
import { contactsService } from '../services/contacts.service';
import { asyncHandler, HttpError } from '../middleware/error';
import type { ContactStatus } from '../types';

export const contactsRouter = Router();

const listSchema = z.object({
  status: z
    .enum(['new', 'queued', 'contacted', 'replied', 'bounced', 'skipped'])
    .optional(),
  hasEmail: z.enum(['true', 'false']).optional(),
  search: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

contactsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = listSchema.parse(req.query);
    const result = contactsService.list({
      status: q.status as ContactStatus | undefined,
      hasEmail: q.hasEmail === undefined ? undefined : q.hasEmail === 'true',
      search: q.search,
      limit: q.limit,
      offset: q.offset,
    });
    res.json(result);
  })
);

contactsRouter.get(
  '/:channelId',
  asyncHandler(async (req, res) => {
    const contact = contactsService.getByChannelId(req.params.channelId);
    if (!contact) throw new HttpError(404, 'Contact not found.');
    res.json({ contact });
  })
);

const updateSchema = z.object({
  status: z
    .enum(['new', 'queued', 'contacted', 'replied', 'bounced', 'skipped'])
    .optional(),
  notes: z.string().max(5000).optional(),
  email: z.string().email().optional(),
});

contactsRouter.patch(
  '/:channelId',
  asyncHandler(async (req, res) => {
    const patch = updateSchema.parse(req.body);
    const updated = contactsService.update(req.params.channelId, patch);
    if (!updated) throw new HttpError(404, 'Contact not found.');
    res.json({ contact: updated });
  })
);

// --- Blacklist ------------------------------------------------------------
contactsRouter.get(
  '/blacklist/all',
  asyncHandler(async (_req, res) => {
    res.json({ items: contactsService.listBlacklist() });
  })
);

const blacklistSchema = z.object({
  channelId: z.string().min(1),
  reason: z.string().max(500).optional(),
});

contactsRouter.post(
  '/blacklist',
  asyncHandler(async (req, res) => {
    const { channelId, reason } = blacklistSchema.parse(req.body);
    contactsService.addToBlacklist(channelId, reason);
    res.json({ ok: true });
  })
);

contactsRouter.delete(
  '/blacklist/:channelId',
  asyncHandler(async (req, res) => {
    contactsService.removeFromBlacklist(req.params.channelId);
    res.json({ ok: true });
  })
);
