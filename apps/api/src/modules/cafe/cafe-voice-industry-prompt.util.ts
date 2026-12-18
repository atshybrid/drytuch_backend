import { CafeVenueScale, CafeVenueType } from '@prisma/client';

export type CafeVoiceIndustryContext = {
  venueType: CafeVenueType;
  venueScale: CafeVenueScale;
  industryCode: string;
  industryName: string;
  cafeName: string;
};

function venueLabel(type: CafeVenueType): string {
  switch (type) {
    case CafeVenueType.HOTEL:
      return 'hotel restaurant / room-service counter';
    case CafeVenueType.TIFFIN_CENTER:
      return 'Telugu tiffin center / breakfast counter';
    case CafeVenueType.CAFE:
    default:
      return 'cafe / quick-service counter';
  }
}

function venueSpeechNotes(type: CafeVenueType, scale: CafeVenueScale): string {
  const parts: string[] = [];
  switch (type) {
    case CafeVenueType.HOTEL:
      parts.push(
        'Guests may say table number, room, parcel, plate, combo, buffet items, chai, coffee, south Indian breakfast.',
      );
      break;
    case CafeVenueType.TIFFIN_CENTER:
      parts.push(
        'Counter speech is fast Telugu-English: idli/idly, vada, dosa, pesarattu, upma, puri, tea/chai, plate, parcel, rendu/moodu quantities.',
      );
      break;
    default:
      parts.push(
        'Typical orders: beverages, snacks, short meal names, quantities in Telugu or English.',
      );
  }
  if (scale === CafeVenueScale.LARGE) {
    parts.push('Large venue — more combo names and brand spellings.');
  }
  return parts.join(' ');
}

/** Whisper / Gemini batch STT instruction for this tenant. */
export function buildCafeVoiceTranscribePrompt(
  ctx: CafeVoiceIndustryContext | null,
  menuHint: string,
): string {
  const hint = menuHint ? ` Menu items on screen: ${menuHint.slice(0, 480)}.` : '';
  const venue = ctx
    ? `${venueLabel(ctx.venueType)} (${ctx.cafeName}). ${venueSpeechNotes(ctx.venueType, ctx.venueScale)}`
    : 'Hotel/cafe billing counter in India.';
  return `Transcribe this ${venue}
Speaker uses Telugu (తెలుగు), English, or mixed Tenglish. Keep the same script as spoken.
Include quantities and item names exactly (e.g. "2 idli 1 vada", "రెండు ఇడ్లీ").${hint}
Return ONLY plain transcription — no JSON, translation, or commentary.`;
}

/** System instruction for Gemini Live input transcription. */
export function buildCafeVoiceLiveTranscribeInstruction(
  ctx: CafeVoiceIndustryContext | null,
  menuHint: string,
): string {
  const hint = menuHint ? ` Menu: ${menuHint.slice(0, 480)}.` : '';
  const venue = ctx ? venueLabel(ctx.venueType) : 'cafe counter';
  return (
    `Transcribe customer orders at a ${venue} in India. Telugu and English mixed.${hint} ` +
    'Output only what the customer said — item names and quantities. No assistant reply.'
  );
}

export function buildCafeVoiceAliasSystemPrompt(ctx: CafeVoiceIndustryContext): string {
  const industry =
    ctx.industryName?.trim() || ctx.industryCode || 'food service';
  const venue = venueLabel(ctx.venueType);
  const notes = venueSpeechNotes(ctx.venueType, ctx.venueScale);

  return `You are a voice-billing alias generator for Gumasta ERP (${industry}).
Venue: ${venue} — "${ctx.cafeName}".
${notes}

For each menu item, produce spoken aliases staff/customers use at the counter:
- Telugu script (when common), romanized Telugu/English (idly, idli, vada, dosa), common mis-hearings Whisper might output.
- Do NOT duplicate the exact official menu name (case-insensitive).
- Do NOT invent items not in the list.
- No prices, no quantities in alias text.
- Prefer short 1–3 word phrases.
- Avoid generic words alone ("tea", "coffee") unless the menu name is only that.

Respond with valid JSON only:
{"items":[{"menuItemId":"<uuid>","aliases":["..."]}]}`;
}

export type AliasGenerationMenuRow = {
  menuItemId: string;
  name: string;
  categoryName?: string | null;
};

export function buildCafeVoiceAliasUserPayload(rows: AliasGenerationMenuRow[]): string {
  return JSON.stringify({
    menu: rows.map((r) => ({
      menuItemId: r.menuItemId,
      name: r.name,
      category: r.categoryName ?? undefined,
    })),
  });
}
