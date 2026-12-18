import { normalizeVoiceMenuText } from './cafe-voice-normalize.util';

const RAW_NUMBER_WORDS: Record<string, number> = {
  okati: 1,
  okka: 1,
  'ఒకటి': 1,
  'ఒక': 1,
  one: 1,
  rendu: 2,
  renu: 2,
  'రెండు': 2,
  two: 2,
  moodu: 3,
  'మూడు': 3,
  three: 3,
  nalugu: 4,
  'నాలుగు': 4,
  four: 4,
  aidu: 5,
  'ఐదు': 5,
  five: 5,
  aaru: 6,
  'ఆరు': 6,
  six: 6,
  edu: 7,
  'ఏడు': 7,
  seven: 7,
  enimidi: 8,
  'ఎనిమిది': 8,
  eight: 8,
  tommidi: 9,
  'తొమ్మిది': 9,
  nine: 9,
  padi: 10,
  'పది': 10,
  ten: 10,
};

const NUMBER_WORDS: Record<string, number> = {};
for (const [word, value] of Object.entries(RAW_NUMBER_WORDS)) {
  const nfkc = word.normalize('NFKC');
  NUMBER_WORDS[nfkc] = value;
  NUMBER_WORDS[nfkc.toLowerCase()] = value;
}

const NOISE_TOKENS =
  /^(inko|inka|ఇంకో|ఇంకా|plate|plates|parcel|pcs|pc|piece|pieces|కావాలి|add|chey|cheyyi)$/i;

const LEADING_ACTION =
  /^(add|remove|update|clear|తీసేయి|తీసివేయి|remove|undo|రాదు|కాదు)$/i;

export type ParsedVoicePhrase = {
  productText: string;
  quantity: number | null;
  impliedAdd: boolean;
};

export function parseQuantityToken(raw: string): number | null {
  const trimmed = raw.trim();
  const nfkc = trimmed.normalize('NFKC');
  const t = nfkc.toLowerCase();
  if (/^\d+$/.test(t)) {
    const n = parseInt(t, 10);
    return Number.isFinite(n) ? n : null;
  }
  return NUMBER_WORDS[t] ?? NUMBER_WORDS[nfkc] ?? null;
}

/** Strip quantity/noise tokens; keep product name for menu search. */
export function parseVoiceProductPhrase(spoken: string): ParsedVoicePhrase {
  let text = spoken.trim();
  let quantity: number | null = null;
  let impliedAdd = false;

  if (/^(inko|inka|ఇంకో|ఇంకా)(?:\s+|$)/iu.test(text)) {
    impliedAdd = true;
    text = text.replace(/^(inko|inka|ఇంకో|ఇంకా)\s*/iu, '');
  }

  const digitMatch = text.match(/\b(\d{1,2})\b/);
  if (digitMatch) {
    quantity = parseInt(digitMatch[1], 10);
    text = text.replace(digitMatch[0], ' ').trim();
  }

  const tokens = normalizeVoiceMenuText(text).split(' ').filter(Boolean);
  const productTokens: string[] = [];

  for (const tok of tokens) {
    if (LEADING_ACTION.test(tok)) continue;
    const asQty = parseQuantityToken(tok);
    if (asQty != null && quantity == null) {
      quantity = asQty;
      continue;
    }
    if (NOISE_TOKENS.test(tok)) continue;
    productTokens.push(tok);
  }

  const productText = productTokens.join(' ').trim() || spoken.trim();
  return { productText, quantity, impliedAdd };
}

function splitVoiceOrderByQtyTokens(raw: string): ParsedVoicePhrase[] {
  const tokens = raw.trim().split(/\s+/).filter(Boolean);
  const out: ParsedVoicePhrase[] = [];
  let i = 0;
  while (i < tokens.length) {
    const qty = parseQuantityToken(tokens[i]);
    if (qty == null || qty < 1) {
      i += 1;
      continue;
    }
    i += 1;
    const product: string[] = [];
    while (i < tokens.length && parseQuantityToken(tokens[i]) == null) {
      const tok = tokens[i];
      if (NOISE_TOKENS.test(tok)) {
        i += 1;
        continue;
      }
      product.push(tok);
      i += 1;
      if (product.length >= 3) break;
    }
    if (product.length) {
      out.push({
        productText: product.join(' ').trim(),
        quantity: qty,
        impliedAdd: true,
      });
    }
  }
  return out;
}

/** "2 idli 1 vada" / "రెండు ఇడ్లీ ఒక వడ" → multiple ADD lines. */
export function splitVoiceOrderItems(spoken: string): ParsedVoicePhrase[] {
  const raw = spoken.trim();
  if (!raw) return [];

  const multi: ParsedVoicePhrase[] = [];
  const pairRe =
    /(\d{1,2})\s+([a-zA-Z\u0C00-\u0C7F][a-zA-Z0-9\u0C00-\u0C7F]*(?:\s+[a-zA-Z\u0C00-\u0C7F][a-zA-Z0-9\u0C00-\u0C7F]*)?)/giu;
  let m: RegExpExecArray | null;
  while ((m = pairRe.exec(raw))) {
    const qty = parseInt(m[1], 10);
    const name = m[2].trim();
    if (!name || !Number.isFinite(qty) || qty < 1) continue;
    multi.push({ productText: name, quantity: qty, impliedAdd: true });
  }
  if (multi.length >= 2) return multi;

  const byQty = splitVoiceOrderByQtyTokens(raw);
  if (byQty.length >= 2) return byQty;

  return [parseVoiceProductPhrase(spoken)];
}

export function isOrdinalFirstChoice(text: string): boolean {
  const t = normalizeVoiceMenuText(text);
  return /^(first one|first|1st|మొదటిది|మొదటి|ఫస్ట్)$/.test(t);
}

/** 1-based ordinal for disambiguation follow-up (second one → 2). */
export function isOrdinalNthChoice(text: string): number | null {
  const t = normalizeVoiceMenuText(text);
  if (/^(second one|second|2nd|రెండోది|రెండో)$/.test(t)) return 2;
  if (/^(third|3rd|మూడోది|మూడో)$/.test(t)) return 3;
  const digit = t.match(/^(\d)(?:st|nd|rd|th)?$/);
  if (digit) {
    const n = parseInt(digit[1], 10);
    if (n >= 1 && n <= 9) return n;
  }
  return null;
}
