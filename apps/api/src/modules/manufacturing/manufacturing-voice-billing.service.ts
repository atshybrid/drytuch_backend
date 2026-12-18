import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ManufactureProductKind } from '@prisma/client';
import { ManufacturingWarehouseService } from './manufacturing-warehouse.service';
import {
  defaultSessionState,
  isNoiseTranscript,
  runBillingConversation,
  type VoiceBillIntent,
  type VoiceBillLine,
  type VoiceLang,
  type VoiceSessionState,
  type CatalogItem,
} from './manufacturing-voice-agent.util';
import {
  buildTurnExtractionPrompt,
  parseGeminiExtractionJson,
  processVoiceTurn,
} from './manufacturing-voice-slot.util';

export type { VoiceBillIntent, VoiceBillLine } from './manufacturing-voice-agent.util';
export type { VoiceLang, VoiceSessionState } from './manufacturing-voice-agent.util';

export type VoiceChatTurn = { role: 'user' | 'assistant'; text: string };

export type VoiceBillParseResult = {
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
  source: 'gemini' | 'fallback' | 'whisper';
};

const GEMINI_MODEL_FALLBACKS = ['gemini-2.5-flash-lite', 'gemini-2.5-flash'];
const RETIRED_GEMINI_MODELS = new Set([
  'gemini-2.0-flash',
  'gemini-2.0-flash-001',
  'gemini-2.0-flash-lite',
  'gemini-2.0-flash-lite-001',
]);

@Injectable()
export class ManufacturingVoiceBillingService {
  private readonly logger = new Logger(ManufacturingVoiceBillingService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly warehouse: ManufacturingWarehouseService,
  ) {}

  private geminiModels(): string[] {
    const preferred = this.config.get<string>('GEMINI_MODEL')?.trim();
    const models: string[] = [];
    if (preferred && !RETIRED_GEMINI_MODELS.has(preferred)) {
      models.push(preferred);
    }
    for (const model of GEMINI_MODEL_FALLBACKS) {
      if (!models.includes(model)) models.push(model);
    }
    return models.length ? models : GEMINI_MODEL_FALLBACKS;
  }

  private isLikelyValidGeminiKey(apiKey: string): boolean {
    return apiKey.startsWith('AIza');
  }

  async geminiHealthCheck(): Promise<{
    ok: boolean;
    configured: boolean;
    geminiOk?: boolean;
    whisperOk?: boolean;
    model?: string;
    message: string;
  }> {
    const apiKey = this.config.get<string>('GEMINI_API_KEY')?.trim();
    const openaiKey = this.config.get<string>('OPENAI_API_KEY')?.trim();
    const whisperOk = Boolean(openaiKey) || await this.aiServiceWhisperReachable();

    if (!apiKey) {
      if (whisperOk) {
        return {
          ok: true,
          configured: Boolean(openaiKey),
          geminiOk: false,
          whisperOk: true,
          message: 'Voice ready via Whisper — set GEMINI_API_KEY for smart slot-filling billing',
        };
      }
      return {
        ok: false,
        configured: false,
        geminiOk: false,
        whisperOk: false,
        message: 'Set GEMINI_API_KEY or OPENAI_API_KEY in server .env for voice billing',
      };
    }

    if (!this.isLikelyValidGeminiKey(apiKey)) {
      if (whisperOk) {
        return {
          ok: true,
          configured: true,
          geminiOk: false,
          whisperOk: true,
          message:
            'GEMINI_API_KEY format invalid (use Google AI Studio key starting AIzaSy…). Voice uses Whisper.',
        };
      }
      return {
        ok: false,
        configured: true,
        geminiOk: false,
        whisperOk: false,
        message:
          'GEMINI_API_KEY format invalid — get a key from Google AI Studio (starts with AIzaSy…)',
      };
    }

    for (const model of this.geminiModels()) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: 'Reply with exactly: OK' }] }],
            generationConfig: { maxOutputTokens: 8, temperature: 0 },
          }),
        });
        const raw = await res.text();
        if (!res.ok) {
          this.logger.warn(`Gemini health ${model}: HTTP ${res.status} ${raw.slice(0, 120)}`);
          continue;
        }
        const json = JSON.parse(raw) as { error?: { message?: string } };
        if (json.error) {
          this.logger.warn(`Gemini health ${model}: ${json.error.message}`);
          continue;
        }
        return {
          ok: true,
          configured: true,
          geminiOk: true,
          whisperOk,
          model,
          message: `Gemini slot-filling billing ready (${model})`,
        };
      } catch (e) {
        this.logger.warn(`Gemini health ${model} failed: ${String(e)}`);
      }
    }

    if (whisperOk) {
      return {
        ok: true,
        configured: true,
        geminiOk: false,
        whisperOk: true,
        message: 'Gemini unreachable — voice uses Whisper transcription + smart match',
      };
    }

    return {
      ok: false,
      configured: true,
      geminiOk: false,
      whisperOk: false,
      message: 'Gemini API key present but models unreachable — check key quota or network',
    };
  }

  /** Fast path — Whisper only, no catalog fetch (mobile runs billing locally). */
  async transcribeVoiceOnly(body: {
    audioBase64: string;
    mimeType?: string;
    catalogHint?: string;
  }): Promise<{ transcript: string; ignored: boolean }> {
    const audioBase64 = body.audioBase64?.trim();
    if (!audioBase64) {
      throw new BadRequestException('audioBase64 required');
    }
    const heard = await this.transcribeAudio(
      audioBase64,
      body.mimeType ?? 'audio/mp4',
      body.catalogHint ?? '',
    );
    if (!heard || heard.length < 2 || isNoiseTranscript(heard)) {
      return { transcript: heard ?? '', ignored: true };
    }
    return { transcript: heard, ignored: false };
  }

  async parseVoiceOrder(
    tenantId: string,
    body: {
      warehouseId: string;
      transcript?: string;
      audioBase64?: string;
      mimeType?: string;
      sessionHistory?: VoiceChatTurn[];
      currentLines?: VoiceBillLine[];
      sessionState?: VoiceSessionState;
    },
  ): Promise<VoiceBillParseResult> {
    const audioBase64 = body.audioBase64?.trim();
    let transcript = body.transcript?.trim();
    const mimeType = body.mimeType ?? 'audio/mp4';

    if (!transcript && !audioBase64) {
      throw new BadRequestException('Provide transcript or audio recording');
    }

    const stock = await this.warehouse.getWarehouseStock(
      tenantId,
      body.warehouseId,
      ManufactureProductKind.FINISHED_GOOD,
    );
    const catalog = (stock.items ?? []).map((item: Record<string, unknown>) => ({
      variantId: String(item.variantId),
      label: `${item.productName ?? 'Product'}${item.variantName ? ` — ${item.variantName}` : ''}`,
      rate: Number(item.unitCost ?? item.mrp ?? 0),
      stock: Number(item.quantity ?? 0),
    }));
    if (!catalog.length) {
      throw new BadRequestException('No products in branch stock for voice billing');
    }

    if (audioBase64 && !transcript) {
      const catalogHint = catalog.map((c) => c.label).join(', ');
      const heard = await this.transcribeAudio(audioBase64, mimeType, catalogHint);
      if (!heard || heard.length < 2 || isNoiseTranscript(heard)) {
        return this.ignoredResponse(body, 'whisper');
      }
      transcript = heard;
    }

    const session = body.sessionState ?? defaultSessionState();
    if (isNoiseTranscript(transcript!)) {
      return this.ignoredResponse(body, audioBase64 ? 'whisper' : 'fallback', transcript);
    }

    const lines = body.currentLines ?? [];
    const extracted = await this.extractTurnWithGemini(
      transcript!,
      lines,
      catalog,
      session,
      body.sessionHistory ?? [],
    );
    const source: VoiceBillParseResult['source'] = extracted ? 'gemini' : audioBase64 ? 'whisper' : 'fallback';

    const convo = extracted
      ? processVoiceTurn(transcript!, extracted, session, lines, catalog)
      : runBillingConversation(transcript!, catalog, session, lines);

    if (extracted) {
      this.logger.debug(
        `Voice slot turn: items=${extracted.items.length} finalize=${extracted.wantsFinalize} unclear=${extracted.unclear}`,
      );
    }

    return {
      transcript: convo.transcript,
      customerName: convo.customerName,
      customerMobile: convo.customerMobile,
      paymentMode: convo.paymentMode,
      lines: convo.lines,
      assistantReply: convo.assistantReply,
      intent: convo.intent,
      language: convo.language,
      sessionState: convo.sessionState,
      source,
    };
  }

  private async extractTurnWithGemini(
    transcript: string,
    cart: VoiceBillLine[],
    catalog: CatalogItem[],
    session: VoiceSessionState,
    sessionHistory: VoiceChatTurn[] = [],
  ) {
    const apiKey = this.config.get<string>('GEMINI_API_KEY')?.trim();
    if (!apiKey || !this.isLikelyValidGeminiKey(apiKey)) {
      this.logger.warn('Gemini extraction skipped — no valid GEMINI_API_KEY');
      return null;
    }

    const prompt = buildTurnExtractionPrompt(
      transcript,
      cart,
      catalog.map((c) => c.label),
      session,
      sessionHistory,
    );

    for (const model of this.geminiModels()) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 1024,
              responseMimeType: 'application/json',
            },
          }),
        });
        const raw = await res.text();
        if (!res.ok) {
          this.logger.warn(`Gemini extract ${model}: HTTP ${res.status} ${raw.slice(0, 160)}`);
          continue;
        }
        const json = JSON.parse(raw) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          error?: { message?: string };
        };
        if (json.error) {
          this.logger.warn(`Gemini extract ${model}: ${json.error.message}`);
          continue;
        }
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (!text) continue;

        const parsed = parseGeminiExtractionJson(text);
        if (parsed) return parsed;
        this.logger.warn(`Gemini extract ${model}: invalid JSON shape`);
      } catch (e) {
        this.logger.warn(`Gemini extract ${model} failed: ${String(e)}`);
      }
    }
    return null;
  }

  private async transcribeAudio(
    audioBase64: string,
    mimeType: string,
    catalogHint = '',
  ): Promise<string | null> {
    const openai = await this.transcribeWithOpenAI(audioBase64, mimeType, catalogHint);
    if (openai) return openai;
    return this.transcribeWithAiService(audioBase64, mimeType);
  }

  private async transcribeWithOpenAI(
    audioBase64: string,
    mimeType: string,
    catalogHint = '',
  ): Promise<string | null> {
    const apiKey = this.config.get<string>('OPENAI_API_KEY')?.trim();
    if (!apiKey) return null;

    const buffer = Buffer.from(audioBase64, 'base64');
    const ext = mimeType.includes('wav')
      ? 'wav'
      : mimeType.includes('webm')
        ? 'webm'
        : 'm4a';

    const form = new FormData();
    form.append('file', new Blob([buffer], { type: mimeType }), `voice.${ext}`);
    form.append('model', 'whisper-1');
    const productList = catalogHint ? ` Products: ${catalogHint.slice(0, 400)}.` : '';
    form.append(
      'prompt',
      `Indian retail shop billing counter. Telugu Hindi English mixed.${productList} Order items, quantities, customer name, mobile, cash, upi, confirm.`,
    );

    try {
      const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
      });
      const raw = await res.text();
      if (!res.ok) {
        this.logger.warn(`OpenAI whisper failed: HTTP ${res.status} ${raw.slice(0, 160)}`);
        return null;
      }
      const json = JSON.parse(raw) as { text?: string };
      const text = json.text?.trim();
      return text || null;
    } catch (e) {
      this.logger.warn(`OpenAI whisper error: ${String(e)}`);
      return null;
    }
  }

  private async transcribeWithAiService(
    audioBase64: string,
    mimeType: string,
  ): Promise<string | null> {
    const baseUrl = this.config.get<string>('AI_SERVICE_URL', 'http://localhost:8000').replace(
      /\/$/,
      '',
    );
    const buffer = Buffer.from(audioBase64, 'base64');
    const form = new FormData();
    form.append('file', new Blob([buffer], { type: mimeType }), 'voice.m4a');

    try {
      const res = await fetch(`${baseUrl}/v1/voice/transcribe?language=te`, {
        method: 'POST',
        body: form,
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { text?: string };
      return json.text?.trim() || null;
    } catch {
      return null;
    }
  }

  private ignoredResponse(
    body: {
      sessionState?: VoiceSessionState;
      currentLines?: VoiceBillLine[];
    },
    source: 'whisper' | 'fallback',
    transcript = '',
  ): VoiceBillParseResult {
    const session = body.sessionState ?? defaultSessionState();
    return {
      transcript,
      customerName: session.customerName ?? 'Walk-in customer',
      customerMobile: session.customerMobile,
      paymentMode: 'CASH',
      lines: body.currentLines ?? [],
      assistantReply: 'అర్థం కాలేదు — మళ్ళీ చెప్పండి',
      intent: 'chat',
      language: session.language,
      sessionState: session,
      ignored: true,
      source,
    };
  }

  private async aiServiceWhisperReachable(): Promise<boolean> {
    const baseUrl = this.config.get<string>('AI_SERVICE_URL', 'http://localhost:8000').replace(
      /\/$/,
      '',
    );
    try {
      const res = await fetch(`${baseUrl}/v1/capabilities`);
      if (!res.ok) return false;
      const json = (await res.json()) as { whisper?: boolean };
      return Boolean(json.whisper);
    } catch {
      return false;
    }
  }

}
