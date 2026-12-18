const TELUGU_RE = /[\u0C00-\u0C7F]/;

function nfkc(input: string): string {
  return input.normalize('NFKC');
}

/** Spaced normalized text — preserves Telugu letters, lowercases Latin. */
export function normalizeVoiceMenuText(input: string): string {
  return nfkc(input)
    .trim()
    .toLowerCase()
    .replace(/[_\-.]+/g, ' ')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Compact Latin-friendly key: Paneer Dosa / paneer-dosa → paneerdosa */
export function normalizeVoiceMenuCompact(input: string): string {
  const spaced = normalizeVoiceMenuText(input);
  if (!spaced) return '';
  if (TELUGU_RE.test(spaced)) {
    return spaced.replace(/\s+/g, '');
  }
  return spaced.replace(/\s+/g, '');
}

/** Alias index form — Telugu keeps spaced norm; Latin uses compact. */
export function normalizeAliasForSearch(input: string): string {
  const text = normalizeVoiceMenuText(input);
  if (!text) return '';
  if (TELUGU_RE.test(text)) return text;
  return normalizeVoiceMenuCompact(input);
}

export function menuTextsEquivalent(a: string, b: string): boolean {
  const n1 = normalizeVoiceMenuText(a);
  const n2 = normalizeVoiceMenuText(b);
  if (n1 === n2) return true;
  return normalizeVoiceMenuCompact(a) === normalizeVoiceMenuCompact(b);
}

export function tokenizeVoiceMenuText(input: string): string[] {
  const n = normalizeVoiceMenuText(input);
  if (!n) return [];
  return n.split(' ').filter((t) => t.length > 0);
}

export function containsTelugu(text: string): boolean {
  return TELUGU_RE.test(text);
}
