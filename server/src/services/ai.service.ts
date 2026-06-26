import OpenAI from 'openai';
import { settingsService, SETTING_KEYS } from './settings.service';
import { ConfigError } from './youtube.service';
import type { Channel, SearchResultChannel } from '../types';

export interface GeneratedEmail {
  subject: string;
  body: string;
}

type ChannelLike = Channel | SearchResultChannel;

function channelTitle(c: ChannelLike): string {
  return 'channel_id' in c ? c.title : c.title;
}

function channelDescription(c: ChannelLike): string {
  return (('channel_id' in c ? c.description : c.description) || '').slice(0, 1200);
}

function channelSubs(c: ChannelLike): number | null {
  return 'channel_id' in c ? c.subscriber_count : c.subscriberCount;
}

function channelCountry(c: ChannelLike): string | null {
  return c.country ?? null;
}

function channelUrl(c: ChannelLike): string {
  return 'channel_id' in c ? c.url : c.url;
}

function aiClient(): { client: OpenAI; model: string } {
  const cfg = settingsService.aiConfig();
  if (!cfg.apiKey) {
    throw new ConfigError(
      'AI API key is not configured. Set it in Settings or in server/.env (AI_API_KEY).'
    );
  }
  return {
    client: new OpenAI({ apiKey: cfg.apiKey, baseURL: cfg.baseUrl }),
    model: cfg.model,
  };
}

/** A deterministic fallback used only if the model returns malformed output. */
function safeParse(raw: string): GeneratedEmail | null {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.subject === 'string' && typeof parsed.body === 'string') {
      return { subject: parsed.subject.trim(), body: parsed.body.trim() };
    }
  } catch {
    /* fall through */
  }
  return null;
}

export const aiService = {
  /**
   * Generates a unique, personalized outreach email for a creator using only
   * the public information available about their channel. A nonce and high
   * temperature ensure two emails are never identical.
   */
  async generateEmail(channel: ChannelLike): Promise<GeneratedEmail> {
    const { client, model } = aiClient();

    const senderName = settingsService.getString(SETTING_KEYS.senderName, 'The team');
    const senderRole = settingsService.getString(SETTING_KEYS.senderRole);
    const senderCompany = settingsService.getString(SETTING_KEYS.senderCompany);
    const tone = settingsService.getString(SETTING_KEYS.emailTone, 'friendly');
    const language = settingsService.getString(SETTING_KEYS.emailLanguage, 'en');
    const cta = settingsService.getString(SETTING_KEYS.callToAction);

    const title = channelTitle(channel);
    const subs = channelSubs(channel);
    const country = channelCountry(channel);

    const system = [
      'You are an expert outreach copywriter who writes concise, genuine,',
      'non-spammy emails to YouTube creators. You only ever reference public',
      'information that was explicitly provided to you. You never invent facts,',
      'metrics, or video titles. You write like a real person, not a template.',
      'Always return STRICT JSON with exactly two string fields: "subject" and "body".',
      'No markdown, no extra commentary.',
    ].join(' ');

    const senderBlock = [
      `Sender name: ${senderName}`,
      senderRole ? `Sender role: ${senderRole}` : '',
      senderCompany ? `Sender company/brand: ${senderCompany}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const user = [
      `Write a personalized outreach email in language code "${language}" with a ${tone} tone.`,
      '',
      'PUBLIC CHANNEL INFORMATION (the only facts you may use):',
      `- Channel name: ${title}`,
      subs != null ? `- Subscribers: ${subs.toLocaleString('en-US')}` : '',
      country ? `- Country: ${country}` : '',
      `- Channel URL: ${channelUrl(channel)}`,
      `- Channel description (public):\n"""${channelDescription(channel)}"""`,
      '',
      senderBlock ? `SENDER:\n${senderBlock}` : '',
      cta ? `\nDESIRED CALL TO ACTION: ${cta}` : '',
      '',
      'REQUIREMENTS:',
      '- Reference something concrete and genuine from the public description.',
      '- Keep the body under 160 words.',
      '- Sound human and specific to this creator; avoid generic flattery.',
      '- Include a clear, low-pressure call to action and a short sign-off.',
      '- Do NOT use placeholders like [Name]; use the real channel name.',
      `- Uniqueness token (do not mention it): ${Date.now()}-${Math.random()
        .toString(36)
        .slice(2)}`,
      '',
      'Return STRICT JSON: {"subject": "...", "body": "..."}',
    ]
      .filter((l) => l !== '')
      .join('\n');

    const completion = await client.chat.completions.create({
      model,
      temperature: 0.9,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      response_format: { type: 'json_object' },
    });

    const raw = completion.choices[0]?.message?.content ?? '';
    const parsed = safeParse(raw);
    if (!parsed) {
      throw new Error('The AI provider returned an unexpected response format.');
    }
    if (!parsed.subject || !parsed.body) {
      throw new Error('The AI provider returned an incomplete email.');
    }
    return parsed;
  },
};
