import {
  detectLanguage,
  type CatalogItem,
  type ConversationResult,
  type VoiceBillIntent,
  type VoiceBillLine,
  type VoiceLang,
  type VoiceSessionState,
  matchProduct,
  defaultSessionState,
} from './manufacturing-voice-agent.util';

export type ExtractedItemAction = 'add' | 'remove' | 'update';

export type ExtractedTurn = {
  items: Array<{ spokenName: string; quantity: number | null; action: ExtractedItemAction }>;
  customerSpokenName: string | null;
  customerMobile: string | null;
  paymentMode: 'CASH' | 'UPI' | null;
  wantsFinalize: boolean;
  unclear: boolean;
};

function say(lang: VoiceLang, te: string, hi: string, en: string) {
  return lang === 'te' ? te : lang === 'hi' ? hi : en;
}

function formatCartSummary(lines: VoiceBillLine[], lang: VoiceLang): string {
  if (!lines.length) {
    return say(lang, 'Cart ఖాళీ.', 'कार्ट खाली.', 'Cart is empty.');
  }
  const items = lines.map((l) => `${l.productName} x${l.quantity}`).join(', ');
  return say(lang, `మీ cart: ${items}.`, `कार्ट: ${items}.`, `Your cart: ${items}.`);
}

function hasCustomer(customerName: string, customerMobile?: string): boolean {
  return Boolean(customerMobile) || (Boolean(customerName) && customerName !== 'Walk-in customer');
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

function matchCatalogItem(spokenName: string, catalog: CatalogItem[]): CatalogItem | null {
  const hit = matchProduct(spokenName.trim(), catalog, new Set());
  return hit?.item ?? null;
}

function normalizeMobile(raw: string | null): string | undefined {
  if (!raw) return undefined;
  const m = raw.replace(/\s/g, '').match(/[6-9]\d{9}/);
  return m ? m[0] : undefined;
}

export function buildTurnExtractionPrompt(
  transcript: string,
  cart: VoiceBillLine[],
  catalogLabels: string[],
  session: VoiceSessionState,
  sessionHistory: Array<{ role: 'user' | 'assistant'; text: string }> = [],
): string {
  const cartJson = JSON.stringify(
    cart.map((l) => ({ productName: l.productName, quantity: l.quantity, variantId: l.variantId })),
  );
  const sessionJson = JSON.stringify({
    customerName: session.customerName ?? null,
    customerMobile: session.customerMobile ?? null,
    stage: session.stage,
  });
  const historyBlock = sessionHistory.length
    ? `\nRECENT CONVERSATION:\n${sessionHistory
        .slice(-6)
        .map((t) => `${t.role}: ${t.text}`)
        .join('\n')}\n`
    : '';

  return `You are a billing assistant extracting structured intent from Telugu/English/Hindi mixed speech at an Indian shop counter.

CURRENT CART: ${cartJson}
SESSION: ${sessionJson}
CATALOG ITEMS (fuzzy match later — use spoken names as heard): ${catalogLabels.slice(0, 200).join(', ')}
${historyBlock}
USER SAID (this turn): "${transcript}"

Extract intent regardless of word order or phrasing. Handle:
- Quantity before OR after item name ("2 kg sugar" / "sugar rendu kilo")
- Multiple items in one sentence ("rendu bellam mariyu okka kilo sugar")
- Item with no quantity: set quantity to null — do NOT guess
- Customer name or mobile in any sentence
- Corrections: "sugar vaddu" / remove = action remove; quantity change = action update
- Payment: cash / upi / phonepe / gpay
- Finalize: "bill chey", "done", "confirm", "print"

Return ONLY valid JSON (no markdown):
{
  "items": [{"spokenName": "string", "quantity": number|null, "action": "add"|"remove"|"update"}],
  "customerSpokenName": "string|null",
  "customerMobile": "string|null",
  "paymentMode": "CASH"|"UPI"|null,
  "wantsFinalize": boolean,
  "unclear": boolean
}`;
}

export function stripCodeFences(text: string): string {
  let cleaned = text.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  }
  return cleaned.trim();
}

export function parseGeminiExtractionJson(raw: string): ExtractedTurn | null {
  try {
    const parsed = JSON.parse(stripCodeFences(raw)) as Partial<ExtractedTurn>;
    if (typeof parsed.unclear !== 'boolean') parsed.unclear = false;
    if (typeof parsed.wantsFinalize !== 'boolean') parsed.wantsFinalize = false;
    if (!Array.isArray(parsed.items)) parsed.items = [];

    const items = parsed.items
      .filter((i) => i && typeof i.spokenName === 'string' && i.spokenName.trim())
      .map((i) => ({
        spokenName: i.spokenName.trim(),
        quantity:
          i.quantity === null || i.quantity === undefined
            ? null
            : Math.max(1, Math.round(Number(i.quantity))),
        action: (['add', 'remove', 'update'].includes(String(i.action))
          ? i.action
          : 'add') as ExtractedItemAction,
      }));

    let paymentMode: 'CASH' | 'UPI' | null = null;
    const pm = String(parsed.paymentMode ?? '').toUpperCase();
    if (pm === 'UPI') paymentMode = 'UPI';
    if (pm === 'CASH') paymentMode = 'CASH';

    return {
      items,
      customerSpokenName:
        typeof parsed.customerSpokenName === 'string' && parsed.customerSpokenName.trim()
          ? parsed.customerSpokenName.trim()
          : null,
      customerMobile:
        typeof parsed.customerMobile === 'string' && parsed.customerMobile.trim()
          ? parsed.customerMobile.trim()
          : null,
      paymentMode,
      wantsFinalize: Boolean(parsed.wantsFinalize),
      unclear: Boolean(parsed.unclear),
    };
  } catch {
    return null;
  }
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

/** Slot-filling turn processor — LLM extracts, deterministic catalog match validates. */
export function processVoiceTurn(
  transcript: string,
  extracted: ExtractedTurn,
  state: VoiceSessionState,
  currentLines: VoiceBillLine[],
  catalog: CatalogItem[],
): ConversationResult {
  const lang = detectLanguage(transcript, state.language);
  let session: VoiceSessionState = {
    ...state,
    language: lang,
    pendingVariantId: undefined,
    pendingProductName: undefined,
    stage: 'items',
  };
  let lines = [...currentLines];
  let customerName = state.customerName ?? 'Walk-in customer';
  let customerMobile = state.customerMobile;
  let paymentMode: 'CASH' | 'UPI' | 'CREDIT' = 'CASH';
  let intent: VoiceBillIntent = 'chat';

  if (extracted.unclear) {
    return reply(
      transcript,
      say(lang, 'అర్థం కాలేదు, మళ్ళీ చెప్పండి.', 'समझ नहीं आया, फिर बोलें।', "Didn't catch that — please repeat."),
      lines,
      customerName,
      customerMobile,
      paymentMode,
      intent,
      session,
    );
  }

  const unmatchedItems: string[] = [];
  let pendingQtyAsk: { label: string; variantId: string } | null = null;

  for (const item of extracted.items) {
    const cat = matchCatalogItem(item.spokenName, catalog);
    if (!cat) {
      unmatchedItems.push(item.spokenName);
      continue;
    }

    if (item.action === 'remove') {
      lines = lines.filter((l) => l.variantId !== cat.variantId);
      continue;
    }

    if (item.action === 'update') {
      if (item.quantity == null) {
        pendingQtyAsk = { label: cat.label, variantId: cat.variantId };
        session = { ...session, stage: 'qty', pendingVariantId: cat.variantId, pendingProductName: cat.label };
        continue;
      }
      lines = lines.map((l) =>
        l.variantId === cat.variantId ? { ...l, quantity: item.quantity! } : l,
      );
      if (!lines.some((l) => l.variantId === cat.variantId)) {
        lines = mergeLine(lines, {
          variantId: cat.variantId,
          productName: cat.label,
          quantity: item.quantity!,
          rate: cat.rate,
          uom: 'PCS',
        });
      }
      continue;
    }

    // add
    if (item.quantity == null) {
      pendingQtyAsk = { label: cat.label, variantId: cat.variantId };
      session = { ...session, stage: 'qty', pendingVariantId: cat.variantId, pendingProductName: cat.label };
      continue;
    }
    lines = mergeLine(lines, {
      variantId: cat.variantId,
      productName: cat.label,
      quantity: item.quantity,
      rate: cat.rate,
      uom: 'PCS',
    });
  }

  if (extracted.customerMobile) {
    customerMobile = normalizeMobile(extracted.customerMobile) ?? customerMobile;
  }
  if (extracted.customerSpokenName) {
    customerName = extracted.customerSpokenName;
  }
  session = { ...session, customerName, customerMobile };

  if (extracted.paymentMode) {
    paymentMode = extracted.paymentMode;
  } else if (/upi|phonepe|gpay|google pay|paytm/i.test(transcript)) {
    paymentMode = 'UPI';
  } else if (/cash|nakudu|నగదు|నకదు/i.test(transcript)) {
    paymentMode = 'CASH';
  }

  const finalizeNow =
    extracted.wantsFinalize ||
    (state.stage === 'payment' && (extracted.paymentMode !== null || /cash|upi|phonepe|gpay/i.test(transcript)));

  if (unmatchedItems.length) {
    const names = unmatchedItems.join(', ');
    return reply(
      transcript,
      say(
        lang,
        `'${names}' stock lo దొరకలేదు. మళ్ళీ cheppandi లేదా spelling.`,
        `'${names}' स्टॉक में नहीं मिला।`,
        `'${names}' not found in stock. Try again or spell it out.`,
      ),
      lines,
      customerName,
      customerMobile,
      paymentMode,
      intent,
      { ...session, stage: lines.length ? 'items' : 'items' },
    );
  }

  if (pendingQtyAsk && !finalizeNow) {
    return reply(
      transcript,
      say(
        lang,
        `${pendingQtyAsk.label} — ఎంత quantity? సంఖ్య చెప్పండి.`,
        `${pendingQtyAsk.label} — quantity?`,
        `How many ${pendingQtyAsk.label}? Say a number.`,
      ),
      lines,
      customerName,
      customerMobile,
      paymentMode,
      intent,
      session,
    );
  }

  if (finalizeNow) {
    if (!lines.length) {
      return reply(
        transcript,
        say(lang, 'Cart ఖాళీగా ఉంది — item చెప్పండి ముందు.', 'कार्ट खाली है।', 'Cart is empty — add items first.'),
        lines,
        customerName,
        customerMobile,
        paymentMode,
        intent,
        { ...session, stage: 'items' },
      );
    }
    if (!hasCustomer(customerName, customerMobile)) {
      return reply(
        transcript,
        say(
          lang,
          `${formatCartSummary(lines, lang)} Customer పేరు లేదా mobile number చెప్పండి.`,
          `${formatCartSummary(lines, lang)} ग्राहक नाम या मोबाइल?`,
          `${formatCartSummary(lines, lang)} Customer name or mobile?`,
        ),
        lines,
        customerName,
        customerMobile,
        paymentMode,
        intent,
        { ...session, stage: 'customer' },
      );
    }
    const hasPaymentHint =
      extracted.paymentMode !== null || /cash|upi|phonepe|gpay|nakudu|నగదు/i.test(transcript);
    if (!hasPaymentHint) {
      return reply(
        transcript,
        say(
          lang,
          `${formatCartSummary(lines, lang)} Payment mode — Cash లేదా UPI?`,
          `${formatCartSummary(lines, lang)} Cash या UPI?`,
          `${formatCartSummary(lines, lang)} Payment — Cash or UPI?`,
        ),
        lines,
        customerName,
        customerMobile,
        paymentMode,
        intent,
        { ...session, stage: 'payment' },
      );
    }
    intent = 'confirm_bill';
    return reply(
      transcript,
      say(
        lang,
        'బిల్ save చేస్తున్నాను. రసీదు print అవుతుంది.',
        'बिल सेव हो रहा है.',
        'Saving bill. Printing receipt now.',
      ),
      lines,
      customerName,
      customerMobile,
      paymentMode,
      intent,
      { ...session, stage: 'payment' },
    );
  }

  const summary = formatCartSummary(lines, lang);
  const nextAsk = !hasCustomer(customerName, customerMobile)
    ? say(lang, 'మరో item లేదా customer పేరు చెప్పండి.', 'और item या ग्राहक नाम।', 'Another item or customer name.')
    : say(lang, "మరో item చెప్పండి, లేదా 'bill chey' అనండి.", "और item या 'bill chey'।", "Another item, or say 'bill chey'.");

  if (extracted.items.length || extracted.customerSpokenName || extracted.customerMobile) {
    intent = 'add_items';
  }

  return reply(
    transcript,
    say(lang, `${summary} ${nextAsk}`, `${summary} ${nextAsk}`, `${summary} ${nextAsk}`),
    lines,
    customerName,
    customerMobile,
    paymentMode,
    intent,
    { ...session, stage: hasCustomer(customerName, customerMobile) ? 'items' : 'customer' },
  );
}

export { defaultSessionState };
