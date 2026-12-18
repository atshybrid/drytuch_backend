export type VoiceBillLine = {
  variantId: string;
  productName: string;
  quantity: number;
  rate: number;
  uom?: string;
};

export type VoiceBillIntent = 'add_items' | 'confirm_bill' | 'clear_cart' | 'chat';

export type VoiceLang = 'te' | 'hi' | 'en';
export type VoiceStage = 'items' | 'qty' | 'customer' | 'confirm' | 'payment' | 'done';

export type VoiceSessionState = {
  stage: VoiceStage;
  language: VoiceLang;
  customerName?: string;
  customerMobile?: string;
  pendingVariantId?: string;
  pendingProductName?: string;
};

export type CatalogItem = {
  variantId: string;
  label: string;
  rate: number;
  stock: number;
};

export type ConversationResult = {
  transcript: string;
  customerName: string;
  customerMobile?: string;
  paymentMode: 'CASH' | 'UPI' | 'CREDIT';
  lines: VoiceBillLine[];
  assistantReply: string;
  intent: VoiceBillIntent;
  language: VoiceLang;
  sessionState: VoiceSessionState;
  ignored?: boolean;
};

/** Whisper often hallucinates these on background noise / silence */
const WHISPER_JUNK_RE =
  /thank you for watching|thanks for watching|subscribe|subtitles|caption|copyright|music playing|applause|\[music\]|\[applause\]|the end|silence/i;

const FILLER_ONLY_RE = /^(um+|uh+|ah+|hmm+|hm+|okay|ok|yes|no|ha|aa)[\s.!,?]*$/i;

/** English digits + Telugu/English number words — matched in any token position */
const NUMBER_WORDS: Record<string, number> = {
  okati: 1,
  okka: 1,
  'ఒకటి': 1,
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

const UNIT_WORDS =
  /^(kg|kgs|kilo|kilos|kilogram|gram|grams|gm|g|ల|కిలో|కేజీ|packet|packets|piece|pieces|pcs|pc)$/i;

const COMMON_ALIASES: Record<string, string[]> = {
  honey: ['honey', 'hani', 'తేనె', 'tene', 'bee', 'honeycomb', 'హనీ'],
  gram: ['gram', 'grams', 'gm', 'g', 'గ్రామ్', 'గ్రాములు'],
};

export function defaultSessionState(): VoiceSessionState {
  return { stage: 'items', language: 'te' };
}

export function isNoiseTranscript(text: string): boolean {
  const t = text.trim();
  if (!t || t.length < 2) return true;
  const lower = t.toLowerCase();
  if (WHISPER_JUNK_RE.test(lower)) return true;
  if (FILLER_ONLY_RE.test(lower)) return true;
  // Random single char / punctuation
  if (/^[^a-zA-Z0-9\u0C00-\u0C7F\u0900-\u097F]+$/.test(t)) return true;
  return false;
}

/** Only accept speech relevant to current billing step — ignore background chatter */
export function isRelevantForStage(
  text: string,
  stage: VoiceStage,
  catalog: CatalogItem[],
  state: VoiceSessionState,
): boolean {
  if (isNoiseTranscript(text)) return false;

  if (stage === 'qty' || state.pendingVariantId) {
    return extractQuantity(text) !== null || /\d/.test(text);
  }
  if (stage === 'customer') {
    return Boolean(extractMobile(text) || extractCustomerName(text) || text.trim().length >= 3);
  }
  if (stage === 'confirm') {
    return isConfirm(text) || isDeny(text);
  }
  if (stage === 'payment') {
    return isPaymentCash(text) || isPaymentUpi(text);
  }
  if (stage === 'items') {
    if (matchProduct(text, catalog, new Set())) return true;
    if (extractQuantity(text)) return true;
    const lower = text.toLowerCase();
    for (const item of catalog) {
      if (catalogSearchTerms(item).some((t) => t.length >= 3 && lower.includes(t))) return true;
    }
    return text.trim().split(/\s+/).length >= 2;
  }
  return true;
}

export function detectLanguage(text: string, prev?: VoiceLang): VoiceLang {
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/[a-z]/i.test(text)) return 'en';
  return prev ?? 'te';
}

function say(lang: VoiceLang, te: string, hi: string, en: string) {
  return lang === 'te' ? te : lang === 'hi' ? hi : en;
}

export function extractQuantityAndItem(text: string): { quantity: number | null; itemText: string } {
  const tokens = text.trim().split(/\s+/);
  let quantity: number | null = null;
  const remaining: string[] = [];

  for (const tok of tokens) {
    const clean = tok.toLowerCase().replace(/[.,!?]/g, '');
    if (quantity === null) {
      if (/^\d+$/.test(clean)) {
        quantity = Math.max(1, parseInt(clean, 10));
        continue;
      }
      if (NUMBER_WORDS[clean] !== undefined) {
        quantity = NUMBER_WORDS[clean];
        continue;
      }
    }
    if (UNIT_WORDS.test(clean)) continue;
    remaining.push(tok);
  }

  return { quantity, itemText: remaining.join(' ').trim() };
}

export function extractQuantity(text: string): number | null {
  return extractQuantityAndItem(text).quantity;
}

export function extractMobile(text: string): string | null {
  const m = text.replace(/\s/g, '').match(/[6-9]\d{9}/);
  return m ? m[0] : null;
}

export function extractCustomerName(text: string): string | null {
  const mobile = extractMobile(text);
  if (mobile) return null;
  const cleaned = text
    .replace(/confirm|avunu|yes|ok|bill|cheyandi|cash|upi|phonepe/gi, '')
    .replace(/customer|peru|name|naaku|naku/gi, '')
    .trim();
  if (cleaned.length >= 2 && cleaned.length <= 40) return cleaned;
  return null;
}

function labelTokens(label: string): string[] {
  return label
    .toLowerCase()
    .split(/\s+|—|-|\/|,/)
    .map((t) => t.replace(/[^a-z0-9\u0C00-\u0C7F]/gi, ''))
    .filter((t) => t.length > 1);
}

function catalogSearchTerms(item: CatalogItem): string[] {
  const terms = new Set(labelTokens(item.label));
  const nums = item.label.match(/\d{2,4}/g) ?? [];
  for (const n of nums) terms.add(n);
  for (const [key, aliases] of Object.entries(COMMON_ALIASES)) {
    if (labelTokens(item.label).some((t) => key.includes(t) || t.includes(key))) {
      for (const a of aliases) terms.add(a);
    }
  }
  return [...terms];
}

function scoreProduct(segment: string, item: CatalogItem): number {
  const seg = segment.toLowerCase();
  const terms = catalogSearchTerms(item);
  if (!terms.length) return 0;

  let hits = 0;
  for (const tok of terms) {
    if (tok.length >= 2 && seg.includes(tok)) hits += tok.length >= 4 ? 2 : 1;
  }

  for (const [key, aliases] of Object.entries(COMMON_ALIASES)) {
    if (terms.some((t) => key.includes(t) || t.includes(key))) {
      if (aliases.some((a) => seg.includes(a))) hits += 2;
    }
  }

  const segNums = seg.match(/\d{2,4}/g) ?? [];
  for (const n of segNums) {
    if (item.label.includes(n)) hits += 3;
  }

  return hits / Math.max(terms.length, 2);
}

export function matchProduct(
  transcript: string,
  catalog: CatalogItem[],
  exclude: Set<string>,
): { item: CatalogItem; qty: number | null } | null {
  const segments = transcript
    .split(/\s+and\s+|,|మరియు|తర్వాత|plus/gi)
    .map((s) => s.trim())
    .filter(Boolean);
  const searchIn = segments.length > 1 ? segments : [transcript];

  let best: { item: CatalogItem; score: number; qty: number | null } | null = null;

  for (const segment of searchIn) {
    const { quantity: qty, itemText } = extractQuantityAndItem(segment);
    const searchText = itemText || segment;
    for (const item of catalog) {
      if (exclude.has(item.variantId)) continue;
      const score = scoreProduct(searchText, item);
      if (score < 0.22) continue;
      if (!best || score > best.score) {
        best = { item, score, qty };
      }
    }
  }

  if (!best) return null;
  return { item: best.item, qty: best.qty };
}

function isConfirm(text: string): boolean {
  return /confirm|avunu|అవును|yes|sare|సరే|ok|okay|bill chey|బిల్|print|done|finish|correct/i.test(
    text,
  );
}

function isDeny(text: string): boolean {
  return /no|ledu|లేదు|cancel|wrong|change|mariyu add/i.test(text);
}

function isPaymentCash(text: string): boolean {
  return /cash|nakudu|నగదు|నకదు/i.test(text);
}

function isPaymentUpi(text: string): boolean {
  return /upi|phonepe|gpay|google pay|paytm/i.test(text);
}

function isDoneAddingItems(text: string): boolean {
  return /\b(done|finish|thats all|that's all|ayyindi|ayipoyindi|complete|bill\s*chey|customer|inka ledu)\b/i.test(
    text.trim(),
  );
}

function formatCartSummary(lines: VoiceBillLine[], lang: VoiceLang): string {
  const items = lines.map((l) => `${l.productName} x${l.quantity}`).join(', ');
  return say(
    lang,
    `మీ బిల్: ${items}.`,
    `आपका बिल: ${items}.`,
    `Your bill: ${items}.`,
  );
}

export function runBillingConversation(
  transcript: string,
  catalog: CatalogItem[],
  state: VoiceSessionState,
  currentLines: VoiceBillLine[],
): ConversationResult {
  const lang = detectLanguage(transcript, state.language);
  let session: VoiceSessionState = { ...state, language: lang };
  let lines = [...currentLines];
  let customerName = state.customerName ?? 'Walk-in customer';
  let customerMobile = state.customerMobile;
  let paymentMode: 'CASH' | 'UPI' | 'CREDIT' = 'CASH';
  let intent: VoiceBillIntent = 'chat';

  if (session.stage === 'items' || session.stage === 'qty') {
    const { quantity, itemText } = extractQuantityAndItem(transcript);

    // Qty-only turn after item was named without quantity ("sugar" → "rendu" / "2")
    if (session.pendingVariantId && quantity !== null && !itemText) {
      const cat = catalog.find((c) => c.variantId === session.pendingVariantId);
      if (cat) {
        lines = mergeLine(lines, {
          variantId: cat.variantId,
          productName: cat.label,
          quantity,
          rate: cat.rate,
          uom: 'PCS',
        });
        session = { ...session, stage: 'items', pendingVariantId: undefined, pendingProductName: undefined };
        return reply(
          transcript,
          say(
            lang,
            `${cat.label} x${quantity} add చేసాను. మరో item చెప్పండి, లేదా 'done' cheppandi.`,
            `${cat.label} x${quantity} add हो गया। और item या 'done' बोलें।`,
            `Added ${cat.label} x${quantity}. Another item, or say 'done'.`,
          ),
          lines,
          customerName,
          customerMobile,
          paymentMode,
          intent,
          session,
        );
      }
    }

    if (session.pendingVariantId && quantity === null && !itemText) {
      return reply(
        transcript,
        say(
          lang,
          `${session.pendingProductName} — ఎంత quantity? సంఖ్య చెప్పండి.`,
          `${session.pendingProductName} — quantity?`,
          `How many ${session.pendingProductName}? Say a number.`,
        ),
        lines,
        customerName,
        customerMobile,
        paymentMode,
        intent,
        session,
      );
    }

    if (itemText) {
      const match = matchProduct(itemText, catalog, new Set());
      if (match) {
        if (quantity === null) {
          session = {
            ...session,
            stage: 'qty',
            pendingVariantId: match.item.variantId,
            pendingProductName: match.item.label,
          };
          return reply(
            transcript,
            say(
              lang,
              `${match.item.label} — ఎంత quantity? సంఖ్య చెప్పండి.`,
              `${match.item.label} — कितनी quantity?`,
              `${match.item.label} — how many? Say a number.`,
            ),
            lines,
            customerName,
            customerMobile,
            paymentMode,
            intent,
            session,
          );
        }
        lines = mergeLine(lines, {
          variantId: match.item.variantId,
          productName: match.item.label,
          quantity,
          rate: match.item.rate,
          uom: 'PCS',
        });
        session = { ...session, stage: 'items', pendingVariantId: undefined, pendingProductName: undefined };
        return reply(
          transcript,
          say(
            lang,
            `${match.item.label} x${quantity} add చేసాను. మరో item చెప్పండి, లేదా 'done' cheppandi.`,
            `${match.item.label} x${quantity} add हो गया। और item या 'done' बोलें।`,
            `Added ${match.item.label} x${quantity}. Another item, or say 'done'.`,
          ),
          lines,
          customerName,
          customerMobile,
          paymentMode,
          intent,
          session,
        );
      }
    }

    if (lines.length > 0 && !session.pendingVariantId) {
      if (isDoneAddingItems(transcript)) {
        session = { ...session, stage: 'customer' };
        return reply(
          transcript,
          say(
            lang,
            `${formatCartSummary(lines, lang)} కస్టమర్ పేరు లేదా మొబైల్ నంబర్ చెప్పండి.`,
            `${formatCartSummary(lines, lang)} ग्राहक का नाम या मोबाइल?`,
            `${formatCartSummary(lines, lang)} Customer name or mobile number?`,
          ),
          lines,
          customerName,
          customerMobile,
          paymentMode,
          intent,
          session,
        );
      }
      return reply(
        transcript,
        say(
          lang,
          'అర్థం కాలేదు. మరో item చెప్పండి, లేదా bill చేయాలంటే done cheppandi.',
          'समझ नहीं आया। और item बताएं, या done बोलें।',
          "Didn't catch that. Say another item, or 'done' to bill.",
        ),
        lines,
        customerName,
        customerMobile,
        paymentMode,
        intent,
        session,
      );
    }

    if (!lines.length) {
      return reply(
        transcript,
        say(
          lang,
          'నమస్కారం! ఏ items బిల్లింగ్ కావాలో చెప్పండి — ఉదా: రెండు హనీ 250 గ్రామ్.',
          'नमस्ते! कौन से items बिल करने हैं?',
          'Hello! Which items to bill? e.g. two honey 250 gram.',
        ),
        lines,
        customerName,
        customerMobile,
        paymentMode,
        intent,
        session,
      );
    }
  }

  if (session.stage === 'customer') {
    const mobile = extractMobile(transcript);
    const name = extractCustomerName(transcript);
    if (mobile) customerMobile = mobile;
    if (name) customerName = name;
    if (!mobile && !name) {
      return reply(
        transcript,
        say(
          lang,
          'కస్టమర్ పేరు లేదా 10 అంకెల మొబైల్ నంబర్ చెప్పండి.',
          'ग्राहक नाम या 10 अंकों का मोबाइल बताएं.',
          'Please say customer name or 10-digit mobile.',
        ),
        lines,
        customerName,
        customerMobile,
        paymentMode,
        intent,
        session,
      );
    }
    session = { ...session, stage: 'confirm', customerName, customerMobile };
    const who = customerName !== 'Walk-in customer' ? customerName : customerMobile ?? customerName;
    return reply(
      transcript,
      say(
        lang,
        `${formatCartSummary(lines, lang)} కస్టమర్: ${who}. బిల్ confirm చేయాలా? అవును అని చెప్పండి.`,
        `${formatCartSummary(lines, lang)} ग्राहक: ${who}. Confirm करें?`,
        `${formatCartSummary(lines, lang)} Customer: ${who}. Confirm bill? Say yes.`,
      ),
      lines,
      customerName,
      customerMobile,
      paymentMode,
      intent,
      session,
    );
  }

  if (session.stage === 'confirm') {
    if (isDeny(transcript)) {
      session = { ...session, stage: 'items' };
      return reply(
        transcript,
        say(lang, 'సరే, మార్పులు చెప్పండి.', 'ठीक है, बताइए क्या बदलना है.', 'OK, tell me what to change.'),
        lines,
        customerName,
        customerMobile,
        paymentMode,
        intent,
        session,
      );
    }
    if (!isConfirm(transcript)) {
      return reply(
        transcript,
        say(lang, 'బిల్ confirm చేయాలా? అవును లేదా లేదు చెప్పండి.', 'Confirm करें?', 'Confirm bill? Say yes or no.'),
        lines,
        customerName,
        customerMobile,
        paymentMode,
        intent,
        session,
      );
    }
    session = { ...session, stage: 'payment' };
    return reply(
      transcript,
      say(
        lang,
        'చాలా బాగుంది! Payment mode ఏమిటి — Cash లేదా UPI?',
        'बढ़िया! Cash या UPI?',
        'Great! Payment mode — Cash or UPI?',
      ),
      lines,
      customerName,
      customerMobile,
      paymentMode,
      intent,
      session,
    );
  }

  if (session.stage === 'payment') {
    if (isPaymentUpi(transcript)) paymentMode = 'UPI';
    else if (isPaymentCash(transcript)) paymentMode = 'CASH';
    else {
      return reply(
        transcript,
        say(lang, 'Cash లేదా UPI చెప్పండి.', 'Cash या UPI बताएं.', 'Say Cash or UPI.'),
        lines,
        customerName,
        customerMobile,
        paymentMode,
        intent,
        session,
      );
    }
    intent = 'confirm_bill';
    return reply(
      transcript,
      say(
        lang,
        'బిల్ save చేస్తున్నాను. రసీదు print అవుతుంది.',
        'बिल सेव हो रहा है. रसीद प्रिंट.',
        'Saving bill. Printing receipt now.',
      ),
      lines,
      customerName,
      customerMobile,
      paymentMode,
      intent,
      session,
    );
  }

  return reply(
    transcript,
    say(lang, 'మరో ఆర్డర్ కావాలా? Items చెప్పండి.', 'और order?', 'Another order? Tell me items.'),
    lines,
    customerName,
    customerMobile,
    paymentMode,
    'chat',
    defaultSessionState(),
  );
}

function mergeLine(lines: VoiceBillLine[], row: VoiceBillLine): VoiceBillLine[] {
  const idx = lines.findIndex((l) => l.variantId === row.variantId);
  if (idx >= 0) {
    const updated = [...lines];
    updated[idx] = { ...updated[idx], quantity: updated[idx].quantity + row.quantity };
    return updated;
  }
  return [...lines, row];
}

function reply(
  transcript: string,
  assistantReply: string,
  lines: VoiceBillLine[],
  customerName: string,
  customerMobile: string | undefined,
  paymentMode: 'CASH' | 'UPI' | 'CREDIT',
  intent: VoiceBillIntent,
  session: VoiceSessionState,
): ConversationResult {
  return {
    transcript,
    customerName,
    customerMobile,
    paymentMode,
    lines,
    assistantReply,
    intent,
    language: session.language,
    sessionState: session,
  };
}
