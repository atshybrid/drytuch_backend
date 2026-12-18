import {
  menuTextsEquivalent,
  normalizeAliasForSearch,
  normalizeVoiceMenuCompact,
  normalizeVoiceMenuText,
  tokenizeVoiceMenuText,
} from './cafe-voice-normalize.util';
import { parseVoiceProductPhrase } from './cafe-voice-phrase.util';

export type CafeMenuSearchRow = {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  deletedAt?: Date | null;
  price?: number;
  categoryName?: string | null;
};

export type CafeMenuAliasRow = {
  id?: string;
  menuItemId: string;
  normalizedAlias: string;
  status: string;
};

export type CafeMenuMatchCandidate = {
  menuItemId: string;
  name: string;
  score: number;
  matchType: 'exact_name' | 'exact_alias' | 'token' | 'fuzzy';
  matchedAliasId?: string;
};

export type CafeMenuMatchResult = {
  needsDisambiguation: boolean;
  candidates: CafeMenuMatchCandidate[];
  best: CafeMenuMatchCandidate | null;
};

export const CAFE_VOICE_CATALOG_MAX = 10;
const AMBIGUITY_SCORE_EPSILON = 0.05;
const MIN_FUZZY_SCORE = 0.32;

function scoreTokenOverlap(queryTokens: string[], nameTokens: string[]): number {
  if (!queryTokens.length || !nameTokens.length) return 0;
  let hits = 0;
  for (const qt of queryTokens) {
    if (nameTokens.some((nt) => nt === qt || nt.includes(qt) || qt.includes(nt))) hits += 1;
  }
  return hits / Math.max(queryTokens.length, nameTokens.length);
}

function penalizeGenericShortName(
  queryCompact: string,
  nameCompact: string,
  queryTokens: string[],
  nameTokens: string[],
): number {
  if (!nameCompact || !queryCompact) return 1;
  if (queryCompact === nameCompact) return 1;
  if (nameTokens.length === 1 && queryTokens.length > nameTokens.length) {
    const only = nameTokens[0];
    if (queryCompact.includes(only) && queryCompact.length > only.length + 3) {
      return 0.35;
    }
  }
  return 1;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const row = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) row[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const tmp = row[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return row[b.length];
}

function scoreFuzzy(
  queryNorm: string,
  nameNorm: string,
  queryCompact: string,
  nameCompact: string,
): number {
  if (!queryNorm || !nameNorm) return 0;
  if (queryNorm === nameNorm || queryCompact === nameCompact) return 1;
  if (
    queryCompact.length >= 3 &&
    nameCompact.length >= 3 &&
    Math.abs(queryCompact.length - nameCompact.length) <= 1
  ) {
    const dist = levenshtein(queryCompact, nameCompact);
    if (dist === 1) return 0.86;
    if (dist === 2 && queryCompact.length <= 6) return 0.55;
  }
  if (nameNorm.includes(queryNorm) || queryNorm.includes(nameNorm)) {
    const base =
      0.78 +
      0.18 * (Math.min(queryNorm.length, nameNorm.length) / Math.max(queryNorm.length, nameNorm.length));
    const penalty = penalizeGenericShortName(
      queryCompact,
      nameCompact,
      tokenizeVoiceMenuText(queryNorm),
      tokenizeVoiceMenuText(nameNorm),
    );
    return base * penalty;
  }
  const qt = tokenizeVoiceMenuText(queryNorm);
  const nt = tokenizeVoiceMenuText(nameNorm);
  const overlap = scoreTokenOverlap(qt, nt);
  return overlap * penalizeGenericShortName(queryCompact, nameCompact, qt, nt);
}

export function decideMatchResolution(candidates: CafeMenuMatchCandidate[]): CafeMenuMatchResult {
  if (!candidates.length) {
    return { needsDisambiguation: false, candidates: [], best: null };
  }
  const sorted = [...candidates].sort((a, b) => b.score - a.score);
  const best = sorted[0];
  const second = sorted[1];

  if (best.score >= 0.95) {
    if (!second || best.score - second.score >= AMBIGUITY_SCORE_EPSILON) {
      return { needsDisambiguation: false, candidates: sorted, best };
    }
  } else if (best.score >= 0.8) {
    if (!second || best.score - second.score >= 0.1) {
      return { needsDisambiguation: false, candidates: sorted, best };
    }
  } else if (best.score < 0.8) {
    return { needsDisambiguation: true, candidates: sorted, best: null };
  }

  const ambiguous =
    Boolean(second) && best.score - second.score < AMBIGUITY_SCORE_EPSILON;
  if (ambiguous) {
    return { needsDisambiguation: true, candidates: sorted, best: null };
  }
  return { needsDisambiguation: false, candidates: sorted, best };
}

const STT_SPELLING: Record<string, string> = {
  idly: 'idli',
  idle: 'idli',
  wada: 'vada',
  vade: 'vada',
  dosai: 'dosa',
  dosha: 'dosa',
};

function applySttSpellingHints(text: string): string {
  const tokens = normalizeVoiceMenuText(text).split(' ').filter(Boolean);
  if (!tokens.length) return text;
  return tokens.map((t) => STT_SPELLING[t] ?? t).join(' ');
}

export function searchCafeMenuCandidates(
  spokenName: string,
  menu: CafeMenuSearchRow[],
  aliases: CafeMenuAliasRow[],
  limit = CAFE_VOICE_CATALOG_MAX,
): CafeMenuMatchResult {
  const parsed = parseVoiceProductPhrase(spokenName);
  const productText =
    applySttSpellingHints(parsed.productText || spokenName) || spokenName;
  const queryNorm = normalizeVoiceMenuText(productText);
  const queryCompact = normalizeVoiceMenuCompact(productText);
  const queryAliasNorm = normalizeAliasForSearch(productText);
  if (!queryNorm && !queryCompact) {
    return { needsDisambiguation: false, candidates: [], best: null };
  }

  const approvedAliases = aliases.filter((a) => a.status === 'APPROVED');
  const scored: CafeMenuMatchCandidate[] = [];

  for (const item of menu) {
    if (!item.isActive || item.deletedAt) continue;

    const nameNorm = normalizeVoiceMenuText(item.name);
    const nameCompact = normalizeVoiceMenuCompact(item.name);
    const slugNorm = normalizeVoiceMenuText(item.slug.replace(/-/g, ' '));

    if (menuTextsEquivalent(productText, item.name) || queryNorm === slugNorm) {
      scored.push({ menuItemId: item.id, name: item.name, score: 1, matchType: 'exact_name' });
      continue;
    }

    let aliasHit = false;
    for (const al of approvedAliases.filter((a) => a.menuItemId === item.id)) {
      const alNorm = al.normalizedAlias;
      const alCompact = alNorm.replace(/\s+/g, '');
      if (
        alNorm === queryAliasNorm ||
        alNorm === queryNorm ||
        alCompact === queryCompact ||
        alCompact === queryAliasNorm.replace(/\s+/g, '')
      ) {
        scored.push({
          menuItemId: item.id,
          name: item.name,
          score: 0.98,
          matchType: 'exact_alias',
          matchedAliasId: al.id,
        });
        aliasHit = true;
        break;
      }
    }
    if (aliasHit) continue;

    const fuzzy = scoreFuzzy(queryNorm, nameNorm, queryCompact, nameCompact);
    if (fuzzy >= MIN_FUZZY_SCORE) {
      scored.push({
        menuItemId: item.id,
        name: item.name,
        score: fuzzy,
        matchType: fuzzy >= 0.85 ? 'token' : 'fuzzy',
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, limit);
  return decideMatchResolution(top);
}
