import { Router } from 'express';
import { statsService } from '../services/stats.service';
import { asyncHandler } from '../middleware/error';

export const statsRouter = Router();

statsRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(statsService.get());
  })
);
