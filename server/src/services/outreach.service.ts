import { contactsService } from './contacts.service';
import { gmailService } from './gmail.service';
import { emailLogService } from './emailLog.service';
import { rateLimitService } from './rateLimit.service';
import type { EmailLog } from '../types';

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

const TRANSIENT_PATTERNS = [
  /rate ?limit/i,
  /quota/i,
  /timeout/i,
  /temporar/i,
  /ECONNRESET/i,
  /ETIMEDOUT/i,
  /5\d\d/, // 5xx
];

function isTransient(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return TRANSIENT_PATTERNS.some((re) => re.test(msg));
}

export interface SendResult {
  ok: boolean;
  log: EmailLog;
}

export const outreachService = {
  /**
   * Sends one outreach email to a contact, with safety checks, retry on
   * transient failures, full logging, and "never contact twice" enforcement.
   */
  async sendToContact(
    channelId: string,
    email: { subject: string; body: string },
    options: { overrideEmail?: string } = {}
  ): Promise<SendResult> {
    const contact = contactsService.getByChannelId(channelId);
    if (!contact) throw new Error('Contact not found.');

    const eligibility = contactsService.isEligibleForContact(channelId);
    if (!eligibility.eligible) {
      throw new Error(eligibility.reason ?? 'Contact is not eligible.');
    }

    const toEmail = options.overrideEmail || contact.email;
    if (!toEmail) throw new Error('No recipient email available.');

    rateLimitService.assertCanSend();

    const maxAttempts = 3;
    let lastError: unknown = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const messageId = await gmailService.sendEmail({
          to: toEmail,
          subject: email.subject,
          body: email.body,
        });

        const log = emailLogService.record({
          channelId,
          channelTitle: contact.title,
          toEmail,
          subject: email.subject,
          body: email.body,
          status: 'sent',
          gmailMessageId: messageId,
          attempts: attempt,
        });

        // Mark as contacted so it is never auto-contacted again.
        contactsService.markContacted(channelId);

        return { ok: true, log };
      } catch (err) {
        lastError = err;
        if (attempt < maxAttempts && isTransient(err)) {
          // Exponential backoff before retrying transient errors.
          await sleep(1000 * 2 ** (attempt - 1));
          continue;
        }
        break;
      }
    }

    const message =
      lastError instanceof Error ? lastError.message : String(lastError);
    const log = emailLogService.record({
      channelId,
      channelTitle: contact.title,
      toEmail,
      subject: email.subject,
      body: email.body,
      status: 'failed',
      error: message,
      attempts: maxAttempts,
    });

    return { ok: false, log };
  },
};
