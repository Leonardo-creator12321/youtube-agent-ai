// Matches standard email addresses. Also handles common obfuscations like
// "name (at) domain (dot) com" or "name [at] domain.com" that creators use
// in public descriptions when they DO want to be contacted.
const DIRECT_EMAIL_RE =
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

const OBFUSCATED_RE =
  /([a-zA-Z0-9._%+-]+)\s*[\(\[]?\s*(?:at|@)\s*[\)\]]?\s*([a-zA-Z0-9.-]+)\s*[\(\[]?\s*(?:dot|\.)\s*[\)\]]?\s*([a-zA-Z]{2,})/gi;

const ROLE_PREFIX_PENALTY = /^(?:noreply|no-reply|donotreply)/i;

/**
 * Extracts the first plausible public contact email from free text
 * (typically a YouTube channel description). Returns null when none found.
 * Only parses text the creator chose to publish publicly.
 */
export function extractPublicEmail(text: string | null | undefined): string | null {
  if (!text) return null;

  const candidates = new Set<string>();

  for (const m of text.matchAll(DIRECT_EMAIL_RE)) {
    candidates.add(m[0]);
  }

  for (const m of text.matchAll(OBFUSCATED_RE)) {
    candidates.add(`${m[1]}@${m[2]}.${m[3]}`);
  }

  const cleaned = [...candidates]
    .map((e) => e.trim().replace(/[.,;:]+$/, '').toLowerCase())
    .filter((e) => e.includes('@') && e.split('@')[1]?.includes('.'))
    // Drop image/asset filenames that can look like emails.
    .filter((e) => !/\.(png|jpe?g|gif|webp|svg)$/i.test(e));

  if (cleaned.length === 0) return null;

  // Prefer a "business/contact" looking address over a personal-only one,
  // and never prefer a noreply address.
  cleaned.sort((a, b) => {
    const score = (e: string) => {
      let s = 0;
      if (ROLE_PREFIX_PENALTY.test(e)) s -= 5;
      if (/(business|contact|hello|hi|info|booking|management|pr|press)/.test(e))
        s += 2;
      return s;
    };
    return score(b) - score(a);
  });

  return cleaned[0];
}
