import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import cors from 'cors';
import { env } from './config/env';
import { migrate } from './db';
import { errorHandler, notFound } from './middleware/error';
import { gmailService } from './services/gmail.service';
import { settingsService } from './services/settings.service';

import { searchRouter } from './routes/search.routes';
import { contactsRouter } from './routes/contacts.routes';
import { emailRouter } from './routes/email.routes';
import { authRouter } from './routes/auth.routes';
import { settingsRouter } from './routes/settings.routes';
import { statsRouter } from './routes/stats.routes';
import { automationRouter } from './routes/automation.routes';

migrate();

const app = express();

app.use(
  cors({
    origin: env.corsOrigin.length ? env.corsOrigin : true,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    youtubeConfigured: Boolean(settingsService.youtubeApiKey()),
    aiConfigured: Boolean(settingsService.aiConfig().apiKey),
    gmailConfigured: gmailService.isConfigured(),
    gmailConnected: Boolean(gmailService.getConnectedEmail()),
  });
});

app.use('/api/search', searchRouter);
app.use('/api/contacts', contactsRouter);
app.use('/api/emails', emailRouter);
app.use('/api/auth', authRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/stats', statsRouter);
app.use('/api/automation', automationRouter);

app.use('/api', notFound);

// In production, serve the pre-built React frontend from ../client/dist.
// This allows a single process/deployment to serve everything.
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  // SPA fallback: any non-API route serves index.html.
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use(errorHandler);

const port = Number(process.env.PORT) || env.port;

app.listen(port, '0.0.0.0', () => {
  // eslint-disable-next-line no-console
  console.log(`\n  YouTube Outreach API listening on http://0.0.0.0:${port}`);
  if (!settingsService.youtubeApiKey())
    console.log('  [warn] YouTube API key not set — configure it in Settings or .env');
  if (!settingsService.aiConfig().apiKey)
    console.log('  [warn] AI API key not set — configure it in Settings or .env');
  if (!gmailService.isConfigured())
    console.log('  [warn] Google OAuth not set — set GOOGLE_CLIENT_ID/SECRET in .env');
  console.log('');
});
