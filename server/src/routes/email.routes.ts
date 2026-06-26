import { Router } from 'express';
import { z } from 'zod';
import { aiService } from '../services/ai.service';
import { contactsService } from '../services/contacts.service';
import { draftsService } from '../services/drafts.service';
import { outreachService } from '../services/outreach.service';
import { emailLogService } from '../services/emailLog.service';
import { rateLimitService } from '../services/rateLimit.service';
import { gmailService } from '../services/gmail.service';
import { asyncHandler, HttpError } from '../middleware/error';

export const emailRouter = Router();

const generateSchema = z.object({ channelId: z.string().min(1) });

// Generate (or regenerate) a personalized AI draft for a contact.
emailRouter.post(
  '/generate',
  asyncHandler(async (req, res) => {
    const { channelId } = generateSchema.parse(req.body);
    const contact = contactsService.getByChannelId(channelId);
    if (!contact) throw new HttpError(404, 'Contact not found.');

    const draft = await aiService.generateEmail(contact);
    const saved = draftsService.save(channelId, draft.subject, draft.body, 'manual');
    res.json({ draft: saved });
  })
);

emailRouter.get(
  '/draft/:channelId',
  asyncHandler(async (req, res) => {
    const draft = draftsService.get(req.params.channelId);
    res.json({ draft: draft ?? null });
  })
);

const saveDraftSchema = z.object({
  channelId: z.string().min(1),
  subject: z.string().min(1).max(998),
  body: z.string().min(1).max(20000),
});

// Save an edited draft before sending.
emailRouter.put(
  '/draft',
  asyncHandler(async (req, res) => {
    const { channelId, subject, body } = saveDraftSchema.parse(req.body);
    const saved = draftsService.save(channelId, subject, body, 'manual');
    res.json({ draft: saved });
  })
);

const sendSchema = z.object({
  channelId: z.string().min(1),
  subject: z.string().min(1).max(998),
  body: z.string().min(1).max(20000),
});

// Send an email to a contact (after optional edits).
emailRouter.post(
  '/send',
  asyncHandler(async (req, res) => {
    if (!gmailService.getConnectedEmail()) {
      throw new HttpError(409, 'Connect a Google account before sending.');
    }
    const { channelId, subject, body } = sendSchema.parse(req.body);
    const result = await outreachService.sendToContact(channelId, { subject, body });
    if (result.ok) {
      draftsService.delete(channelId);
    }
    res.status(result.ok ? 200 : 502).json({
      ok: result.ok,
      log: result.log,
      rateLimit: rateLimitService.status(),
    });
  })
);

const logSchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
  offset: z.coerce.number().int().min(0).optional(),
  status: z.enum(['sent', 'failed', 'retrying']).optional(),
});

// Full send history.
emailRouter.get(
  '/logs',
  asyncHandler(async (req, res) => {
    const q = logSchema.parse(req.query);
    res.json(emailLogService.list(q));
  })
);

emailRouter.get(
  '/rate-limit',
  asyncHandler(async (_req, res) => {
    res.json(rateLimitService.status());
  })
);
