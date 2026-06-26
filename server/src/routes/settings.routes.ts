import { Router } from 'express';
import { z } from 'zod';
import { settingsService, SETTING_KEYS } from '../services/settings.service';
import { asyncHandler } from '../middleware/error';

export const settingsRouter = Router();

settingsRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json({ settings: settingsService.publicSnapshot() });
  })
);

const allowedKeys = new Set<string>(Object.values(SETTING_KEYS));

const updateSchema = z.record(z.string(), z.string());

settingsRouter.put(
  '/',
  asyncHandler(async (req, res) => {
    const incoming = updateSchema.parse(req.body);

    const toApply: Record<string, string> = {};
    for (const [key, value] of Object.entries(incoming)) {
      if (!allowedKeys.has(key)) continue;
      // Ignore masked secret placeholders so we never overwrite a real key
      // with the "__SET__" sentinel returned by the snapshot.
      if (settingsService.isSensitive(key) && value === '__SET__') continue;
      toApply[key] = value;
    }

    settingsService.setMany(toApply);
    res.json({ settings: settingsService.publicSnapshot() });
  })
);
