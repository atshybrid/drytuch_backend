import { CafeVoiceCommandAction } from './dto/cafe-voice.dto';
import {
  isOrdinalFirstChoice,
  isOrdinalNthChoice,
  parseVoiceProductPhrase,
} from './cafe-voice-phrase.util';
import { normalizeVoiceMenuText } from './cafe-voice-normalize.util';

export type CafeVoiceIntentResult = {
  ignored: boolean;
  action?: CafeVoiceCommandAction;
  spokenName?: string;
  quantity?: number;
  menuItemId?: string;
  ordinalChoice?: number;
  reason?: string;
};

const BILLING_HINT =
  /\b(idli|dosa|tea|coffee|poori|vada|biryani|paneer|add|remove|undo|clear|cart|plate|parcel|qty|quantity|ఇంకో|ఇంకా|తీసేయి|తీసివేయి|చేయి|చెయ్యి|రద్దు|మొదటి|రెండో|మూడు|రెండు|ఒక)\b|[\u0C00-\u0C7F]/iu;

/** Must be an explicit remove phrase — not bare "కాదు" (used in qty corrections). */
function isExplicitRemovePhrase(raw: string): boolean {
  const t = raw.trim();
  return (
    /(?:^|\s)(remove|delete)\s+\S/i.test(t) ||
    /(తీసేయి|తీసివేయి|తీసివేసు|తీసేసు)\s+\S/i.test(t) ||
    /\S+\s+(తీసేయి|తీసివేయి|తీసివేసు|తీసేసు)\s*$/i.test(t) ||
    /^(remove|delete|తీసేయి|తీసివేయి)\b/i.test(t)
  );
}

const CLEAR_CART_RE = /(clear\s*cart|cart\s*clear|empty\s*cart|అన్నీ\s*తీసేయి|కార్ట్\s*క్లియర్)/i;

const UNDO_RE = /^(undo|రద్దు|వెనక్కి|back)$/i;

const UPDATE_RE = /(quantity|qty|update|change|set|మార్చు|కాకుండా|\d+\s*(?:కాదు|కాకుండా))/i;

export function isVoiceRemoveConfirmYes(raw: string): boolean {
  const t = normalizeVoiceMenuText(raw);
  return /^(అవును|అవున|yes|ok|confirm|తీసేయి\s*అవును|remove\s*confirm)$/i.test(t);
}

export function isVoiceRemoveConfirmNo(raw: string): boolean {
  const t = normalizeVoiceMenuText(raw);
  return /^(కాదు|లేదు|no|cancel|వద్దు)$/i.test(t);
}

/** Rule-based intent — no pricing, no menu matching. */
export function extractCafeVoiceIntent(
  transcript: string,
  opts?: { hasPendingCandidates?: boolean },
): CafeVoiceIntentResult {
  const raw = transcript.trim();
  if (!raw || raw.length < 2) {
    return { ignored: true, reason: 'empty' };
  }

  const norm = normalizeVoiceMenuText(raw);
  if (!norm) return { ignored: true, reason: 'empty_norm' };

  if (UNDO_RE.test(norm) || /\bundo\b/i.test(raw)) {
    return { ignored: false, action: CafeVoiceCommandAction.UNDO };
  }

  if (CLEAR_CART_RE.test(raw) || CLEAR_CART_RE.test(norm)) {
    return { ignored: false, action: CafeVoiceCommandAction.CLEAR_CART };
  }

  if (opts?.hasPendingCandidates) {
    if (isOrdinalFirstChoice(raw)) {
      return { ignored: false, action: CafeVoiceCommandAction.ADD_ITEM, ordinalChoice: 1 };
    }
    const nth = isOrdinalNthChoice(raw);
    if (nth) {
      return {
        ignored: false,
        action: CafeVoiceCommandAction.ADD_ITEM,
        ordinalChoice: nth,
      };
    }
  }

  const OFF_TOPIC = /(ఎక్కడ|రేపు|వెళ్|where\s+are|what\s+time|how\s+are)/iu;
  const FOOD_OR_ACTION =
    /\b(idli|dosa|tea|coffee|poori|vada|biryani|paneer|add|remove|undo|clear|cart|plate|parcel)\b/iu;
  if (OFF_TOPIC.test(raw) && !FOOD_OR_ACTION.test(raw)) {
    return { ignored: true, reason: 'off_topic' };
  }
  if (!BILLING_HINT.test(raw) && !/\d/.test(raw)) {
    return { ignored: true, reason: 'non_billing' };
  }

  const parsed = parseVoiceProductPhrase(raw);
  const product = parsed.productText.trim();
  const qty = parsed.quantity ?? undefined;

  const isRemove = isExplicitRemovePhrase(raw);
  const isUpdate = UPDATE_RE.test(raw) && !isRemove;

  const correctionMatch = raw.match(/(\d+)\s*(?:కాదు|కాకుండా)\s*(\d+)/u);
  if (correctionMatch) {
    const newQty = parseInt(correctionMatch[2], 10);
    if (product && Number.isFinite(newQty)) {
      return {
        ignored: false,
        action: CafeVoiceCommandAction.UPDATE_QUANTITY,
        spokenName: product,
        quantity: newQty,
      };
    }
  }

  if (isRemove && product) {
    return {
      ignored: false,
      action: CafeVoiceCommandAction.REMOVE_ITEM,
      spokenName: product,
    };
  }

  if (isUpdate && product) {
    const q = qty ?? 1;
    return {
      ignored: false,
      action: CafeVoiceCommandAction.UPDATE_QUANTITY,
      spokenName: product,
      quantity: q,
    };
  }

  if (product) {
    const action =
      parsed.impliedAdd || qty != null
        ? CafeVoiceCommandAction.ADD_ITEM
        : CafeVoiceCommandAction.ADD_ITEM;
    return {
      ignored: false,
      action,
      spokenName: product,
      quantity: qty ?? 1,
    };
  }

  return { ignored: true, reason: 'no_product' };
}
