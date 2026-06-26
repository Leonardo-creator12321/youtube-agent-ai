import { Router } from 'express';
import { z } from 'zod';
import { automationService } from '../services/automation.service';
import { draftsService } from '../services/drafts.service';
import { asyncHandler, HttpError } from '../middleware/error';

export const automationRouter = Router();

const runSchema = z.object({
  query: z.string().min(1).optional(),
  autoSendOverride: z.boolean().optional(),
  filters: z
    .object({
      language: z.string().min(2).max(5).optional(),
      regionCode: z.string().length(2).optional(),
      minSubscribers: z.number().int().min(0).optional(),
      maxSubscribers: z.number().int().min(0).optional(),
      activeAfter: z.string().datetime().optional(),
      maxResults: z.number().int().min(1).max(50).optional(),
    })
    .optional(),
});

automationRouter.get(
  '/status',
  asyncHandler(async (_req, res) => {
    res.json({
      running: automationService.isRunning(),
      lastRun: automationService.getLastRun(),
    });
  })
);

automationRouter.post(
  '/run',
  asyncHandler(async (req, res) => {
    if (automationService.isRunning()) {
      throw new HttpError(409, 'An automation cycle is already running.');
    }
    const input = runSchema.parse(req.body ?? {});
    const result = await automationService.runCycle(input);
    res.json({ result });
  })
);

// Drafts waiting for approval (queued by the agent).
automationRouter.get(
  '/drafts',
  asyncHandler(async (_req, res) => {
    res.json({ items: draftsService.list() });
  })
);
