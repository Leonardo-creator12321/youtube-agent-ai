import { Router } from 'express';
import { env } from '../config/env';
import { gmailService } from '../services/gmail.service';
import { asyncHandler, HttpError } from '../middleware/error';

export const authRouter = Router();

const frontendUrl = env.corsOrigin[0] || 'http://localhost:5173';

// Connection status for the UI.
authRouter.get(
  '/status',
  asyncHandler(async (_req, res) => {
    res.json({
      configured: gmailService.isConfigured(),
      connectedEmail: gmailService.getConnectedEmail(),
    });
  })
);

// Start the Google OAuth consent flow.
authRouter.get(
  '/google',
  asyncHandler(async (_req, res) => {
    const url = gmailService.buildAuthUrl();
    res.redirect(url);
  })
);

// OAuth redirect target: exchange code, store tokens, bounce back to the UI.
authRouter.get(
  '/google/callback',
  asyncHandler(async (req, res) => {
    const code = req.query.code;
    const error = req.query.error;
    if (error) {
      res.redirect(`${frontendUrl}/settings?google=error&reason=${String(error)}`);
      return;
    }
    if (typeof code !== 'string') {
      throw new HttpError(400, 'Missing authorization code.');
    }
    const email = await gmailService.handleCallback(code);
    res.redirect(
      `${frontendUrl}/settings?google=connected&email=${encodeURIComponent(email)}`
    );
  })
);

authRouter.post(
  '/google/disconnect',
  asyncHandler(async (_req, res) => {
    gmailService.disconnect();
    res.json({ ok: true });
  })
);
