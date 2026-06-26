import { google } from 'googleapis';
import type { OAuth2Client } from 'google-auth-library';
import { db } from '../db';
import { env } from '../config/env';
import { ConfigError } from './youtube.service';
import type { OAuthToken } from '../types';

const SCOPES = [
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/userinfo.email',
  'openid',
];

const getTokenStmt = db.prepare('SELECT * FROM oauth_tokens ORDER BY updated_at DESC LIMIT 1');

const upsertTokenStmt = db.prepare(`
  INSERT INTO oauth_tokens (email, access_token, refresh_token, scope, token_type, expiry_date)
  VALUES (@email, @access_token, @refresh_token, @scope, @token_type, @expiry_date)
  ON CONFLICT(email) DO UPDATE SET
    access_token = excluded.access_token,
    refresh_token = COALESCE(excluded.refresh_token, oauth_tokens.refresh_token),
    scope = excluded.scope,
    token_type = excluded.token_type,
    expiry_date = excluded.expiry_date,
    updated_at = datetime('now')
`);

function assertConfigured(): void {
  if (!env.google.clientId || !env.google.clientSecret) {
    throw new ConfigError(
      'Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server/.env.'
    );
  }
}

function oauthClient(): OAuth2Client {
  assertConfigured();
  return new google.auth.OAuth2(
    env.google.clientId,
    env.google.clientSecret,
    env.google.redirectUri
  );
}

/** Builds a raw RFC 2822 message, base64url-encoded for the Gmail API. */
function buildRawMessage(params: {
  from: string;
  to: string;
  subject: string;
  body: string;
}): string {
  const { from, to, subject, body } = params;
  const encodedSubject = `=?utf-8?B?${Buffer.from(subject, 'utf-8').toString('base64')}?=`;
  const lines = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(body, 'utf-8').toString('base64'),
  ];
  return Buffer.from(lines.join('\r\n'), 'utf-8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export const gmailService = {
  isConfigured(): boolean {
    return Boolean(env.google.clientId && env.google.clientSecret);
  },

  getStoredToken(): OAuthToken | undefined {
    return getTokenStmt.get() as OAuthToken | undefined;
  },

  getConnectedEmail(): string | null {
    return this.getStoredToken()?.email ?? null;
  },

  /** Builds the Google consent URL the user is redirected to. */
  buildAuthUrl(): string {
    const client = oauthClient();
    return client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: SCOPES,
    });
  },

  /** Exchanges the OAuth code for tokens and persists them. */
  async handleCallback(code: string): Promise<string> {
    const client = oauthClient();
    const { tokens } = await client.getToken(code);
    client.setCredentials(tokens);

    const oauth2 = google.oauth2({ version: 'v2', auth: client });
    const profile = await oauth2.userinfo.get();
    const email = profile.data.email;
    if (!email) throw new Error('Could not read the Google account email.');

    upsertTokenStmt.run({
      email,
      access_token: tokens.access_token ?? '',
      refresh_token: tokens.refresh_token ?? null,
      scope: tokens.scope ?? null,
      token_type: tokens.token_type ?? null,
      expiry_date: tokens.expiry_date ?? null,
    });

    return email;
  },

  disconnect(): void {
    db.prepare('DELETE FROM oauth_tokens').run();
  },

  /** Returns an authorized OAuth2 client, refreshing tokens as needed. */
  authorizedClient(): OAuth2Client {
    const stored = this.getStoredToken();
    if (!stored) {
      throw new ConfigError(
        'No Google account connected. Connect Gmail from the Settings page first.'
      );
    }
    const client = oauthClient();
    client.setCredentials({
      access_token: stored.access_token,
      refresh_token: stored.refresh_token ?? undefined,
      scope: stored.scope ?? undefined,
      token_type: stored.token_type ?? undefined,
      expiry_date: stored.expiry_date ?? undefined,
    });

    // Persist refreshed tokens automatically.
    client.on('tokens', (tokens) => {
      upsertTokenStmt.run({
        email: stored.email,
        access_token: tokens.access_token ?? stored.access_token,
        refresh_token: tokens.refresh_token ?? null,
        scope: tokens.scope ?? stored.scope,
        token_type: tokens.token_type ?? stored.token_type,
        expiry_date: tokens.expiry_date ?? stored.expiry_date,
      });
    });

    return client;
  },

  /** Sends an email from the connected account. Returns the Gmail message id. */
  async sendEmail(params: {
    to: string;
    subject: string;
    body: string;
  }): Promise<string> {
    const stored = this.getStoredToken();
    if (!stored) {
      throw new ConfigError('No Google account connected.');
    }
    const auth = this.authorizedClient();
    const gmail = google.gmail({ version: 'v1', auth });

    const raw = buildRawMessage({
      from: stored.email,
      to: params.to,
      subject: params.subject,
      body: params.body,
    });

    const res = await gmail.users.messages.send({
      userId: 'me',
      requestBody: { raw },
    });

    if (!res.data.id) {
      throw new Error('Gmail did not return a message id; send may have failed.');
    }
    return res.data.id;
  },
};
