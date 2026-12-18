import type { AppLanguage } from './language-storage';

const TE_NUM: Record<number, string> = {
  1: 'ఒకటి',
  2: 'రెండు',
  3: 'మూడు',
  4: 'నాలుగు',
  5: 'ఐదు',
  6: 'ఆరు',
  7: 'ఏడు',
  8: 'ఎనిమిది',
  9: 'తొమ్మిది',
  10: 'పది',
  11: 'పదకొండు',
  12: 'పన్నెండు',
  13: 'పదమూడు',
  14: 'పద్నాలుగు',
  15: 'పదిహేను',
  16: 'పదహారు',
  17: 'పదిహేడు',
  18: 'పద్దెనిమిది',
  19: 'పందొమ్మిది',
  20: 'ఇరవై',
};

const HI_NUM: Record<number, string> = {
  1: 'एक',
  2: 'दो',
  3: 'तीन',
  4: 'चार',
  5: 'पांच',
  6: 'छह',
  7: 'सात',
  8: 'आठ',
  9: 'नौ',
  10: 'दस',
};

const EN_NUM: Record<number, string> = {
  1: 'one',
  2: 'two',
  3: 'three',
  4: 'four',
  5: 'five',
  6: 'six',
  7: 'seven',
  8: 'eight',
  9: 'nine',
  10: 'ten',
  11: 'eleven',
  12: 'twelve',
  13: 'thirteen',
  14: 'fourteen',
  15: 'fifteen',
  16: 'sixteen',
  17: 'seventeen',
  18: 'eighteen',
  19: 'nineteen',
  20: 'twenty',
};

export function qtyToWords(qty: number, lang: AppLanguage): string {
  const n = Math.round(Number(qty));
  if (!Number.isFinite(n) || n < 1) return lang === 'te' ? 'ఒకటి' : lang === 'hi' ? 'एक' : 'one';
  if (lang === 'te') return TE_NUM[n] ?? String(n);
  if (lang === 'hi') return HI_NUM[n] ?? String(n);
  return EN_NUM[n] ?? String(n);
}

/** T-002 → spoken "two", not "zero zero two". */
export function tokenToSpoken(tokenRaw: string, lang: AppLanguage): string {
  const digits = tokenRaw.replace(/\D/g, '');
  const n = parseInt(digits, 10);
  if (!Number.isFinite(n) || n < 1) {
    return tokenRaw.replace(/^T-?/i, '').trim() || tokenRaw;
  }
  return qtyToWords(n, lang);
}

/** Remove (2pc), (1 pc) — avoid TTS reading "pics". */
export function cleanItemNameForSpeech(name: string): string {
  return name
    .replace(/\(\s*\d+\s*pc\s*\)/gi, '')
    .replace(/\(\s*\d+\s*pieces?\s*\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatKitchenLine(
  itemName: string,
  quantity: number,
  lang: AppLanguage,
): string {
  const name = cleanItemNameForSpeech(itemName);
  const q = Math.max(1, Math.round(Number(quantity) || 1));
  const qWord = qtyToWords(q, lang);

  if (lang === 'te') {
    if (q === 1) return `${name} ఒక ప్లేట్`;
    return `${name} ${qWord} ప్లేట్లు`;
  }
  if (lang === 'hi') {
    if (q === 1) return `${name} एक प्लेट`;
    return `${name} ${qWord} प्लेट`;
  }
  if (q === 1) return `one plate ${name}`;
  return `${qWord} plates ${name}`;
}

export function formatKitchenLines(
  lines: Array<{ itemName?: string; quantity?: number }>,
  lang: AppLanguage,
): string[] {
  return lines
    .filter((l) => l.itemName)
    .map((l) => formatKitchenLine(String(l.itemName), Number(l.quantity ?? 1), lang));
}

/** Menu names are often English — Telugu TTS mispronounces them and sounds robotic. */
export function isMostlyLatinText(text: string): boolean {
  const letters = text.replace(/[\s\d()[\].,'\-+&]/g, '');
  if (!letters.length) return true;
  const nonLatin = letters.replace(/[A-Za-z]/g, '').length;
  return nonLatin / letters.length < 0.25;
}

/** Counter alert: short phrase; English dish names stay in English. */
export function formatBillerReadyLine(
  itemName: string,
  quantity: number,
  lang: AppLanguage,
): string {
  const name = cleanItemNameForSpeech(itemName);
  const q = Math.max(1, Math.round(Number(quantity) || 1));
  if (lang === 'te' && isMostlyLatinText(name)) {
    if (q === 1) return name;
    return `${q} ${name}`;
  }
  if (lang === 'hi' && isMostlyLatinText(name)) {
    if (q === 1) return name;
    return `${q} ${name}`;
  }
  return formatKitchenLine(itemName, quantity, lang);
}

export function formatBillerReadyLines(
  lines: Array<{ itemName?: string; quantity?: number }>,
  lang: AppLanguage,
): string[] {
  return lines
    .filter((l) => l.itemName)
    .map((l) => formatBillerReadyLine(String(l.itemName), Number(l.quantity ?? 1), lang));
}

export function billerLinesNeedEnglishVoice(
  lines: Array<{ itemName?: string; quantity?: number }>,
  lang: AppLanguage,
): boolean {
  if (lang === 'en') return false;
  const names = lines.map((l) => String(l.itemName ?? '')).filter(Boolean);
  return names.length > 0 && names.every((n) => isMostlyLatinText(cleanItemNameForSpeech(n)));
}
