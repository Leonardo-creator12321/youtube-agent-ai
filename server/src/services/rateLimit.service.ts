import { settingsService } from './settings.service';
import { emailLogService } from './emailLog.service';

export interface RateLimitStatus {
  sentToday: number;
  maxDailyEmails: number;
  remainingToday: number;
  minSecondsBetweenEmails: number;
  secondsUntilNextAllowed: number;
  canSendNow: boolean;
  warning: string | null;
}

/**
 * Enforces the two Gmail-safety guardrails: a daily cap and a minimum delay
 * between consecutive sends. All checks are derived from the email log so they
 * survive restarts.
 */
export const rateLimitService = {
  status(): RateLimitStatus {
    const { maxDailyEmails, minSecondsBetweenEmails } = settingsService.limits();
    const sentToday = emailLogService.sentToday();
    const remainingToday = Math.max(maxDailyEmails - sentToday, 0);

    const lastSentAt = emailLogService.lastSentAt();
    let secondsUntilNextAllowed = 0;
    if (lastSentAt) {
      const elapsed = (Date.now() - new Date(lastSentAt + 'Z').getTime()) / 1000;
      secondsUntilNextAllowed = Math.max(
        Math.ceil(minSecondsBetweenEmails - elapsed),
        0
      );
    }

    const dailyReached = remainingToday <= 0;
    const tooSoon = secondsUntilNextAllowed > 0;
    const canSendNow = !dailyReached && !tooSoon;

    let warning: string | null = null;
    if (dailyReached) {
      warning = `Daily limit reached (${sentToday}/${maxDailyEmails}). Sending is paused until tomorrow to stay within Gmail limits.`;
    } else if (remainingToday <= 5) {
      warning = `Only ${remainingToday} send(s) left today before reaching your daily limit of ${maxDailyEmails}.`;
    } else if (tooSoon) {
      warning = `Throttling: wait ${secondsUntilNextAllowed}s before the next send (min ${minSecondsBetweenEmails}s between emails).`;
    }

    return {
      sentToday,
      maxDailyEmails,
      remainingToday,
      minSecondsBetweenEmails,
      secondsUntilNextAllowed,
      canSendNow,
      warning,
    };
  },

  /** Throws a descriptive error when sending is not currently allowed. */
  assertCanSend(): void {
    const s = this.status();
    if (s.remainingToday <= 0) {
      throw new Error(
        `Daily email limit reached (${s.sentToday}/${s.maxDailyEmails}). Try again tomorrow.`
      );
    }
    if (s.secondsUntilNextAllowed > 0) {
      throw new Error(
        `Please wait ${s.secondsUntilNextAllowed}s before sending again (rate limit).`
      );
    }
  },
};
