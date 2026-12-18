import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isNoiseTranscript } from '../manufacturing/manufacturing-voice-agent.util';
import { extractCafeVoiceIntent } from './cafe-voice-intent.util';
import { CafeVoiceCommandAction } from './dto/cafe-voice.dto';
import type { CafeSttAttempt, CafeSttProvider } from './cafe-voice-stt.types';

export type CafeVoiceIntentResponse = {
  transcript: string;
  ignored: boolean;
  intent?: {
    action: CafeVoiceCommandAction;
    spokenName?: string;
    quantity?: number;
    menuItemId?: string;
    ordinalChoice?: number;
  };
  reason?: string;
};

const GEMINI_STT_MODELS = ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.0-flash'];

@Injectable()
export class CafeVoiceEngineService {
  private readonly logger = new Logger(CafeVoiceEngineService.name);

  constructor(private readonly config: ConfigService) {}

  private geminiSttModels(): string[] {
    const preferred = this.config.get<string>('GEMINI_MODEL')?.trim();
    const models: string[] = [];
    if (preferred) models.push(preferred);
    for (const m of GEMINI_STT_MODELS) {
      if (!models.includes(m)) models.push(m);
    }
    return models;
  }

  async transcribe(body: {
    audioBase64: string;
    mimeType?: string;
    menuHint?: string;
    /** Full STT instruction (venue/industry aware); overrides default when set. */
    transcribePrompt?: string;
  }): Promise<{ transcript: string; ignored: boolean; reason?: string }> {
    const audioBase64 = body.audioBase64?.trim();
    if (!audioBase64) throw new BadRequestException('audioBase64 required');

    const audioSize = Buffer.from(audioBase64, 'base64').length;
    const started = Date.now();
    const outcome = await this.transcribeAudio(
      audioBase64,
      body.mimeType ?? 'audio/mp4',
      body.menuHint ?? '',
      body.transcribePrompt,
    );
    const durationMs = Date.now() - started;

    if (outcome.kind === 'text') {
      const heard = outcome.text;
      if (heard.length < 2 || isNoiseTranscript(heard)) {
        this.logSttDebug(outcome.provider, durationMs, audioSize, 'no_speech');
        return { transcript: heard, ignored: true, reason: 'no_speech' };
      }
      return { transcript: heard, ignored: false };
    }

    if (outcome.kind === 'error') {
      this.logSttDebug(outcome.provider, durationMs, audioSize, 'stt_error', outcome.httpStatus);
      return { transcript: '', ignored: true, reason: 'stt_error' };
    }

    if (outcome.kind === 'unavailable') {
      this.logSttDebug('openai', durationMs, audioSize, 'stt_unavailable');
      return { transcript: '', ignored: true, reason: 'stt_unavailable' };
    }

    this.logSttDebug(outcome.provider, durationMs, audioSize, 'no_speech');
    return { transcript: '', ignored: true, reason: 'no_speech' };
  }

  private logSttDebug(
    provider: CafeSttProvider,
    durationMs: number,
    audioSize: number,
    reason: string,
    httpStatus?: number,
  ) {
    this.logger.warn(
      `STT_DEBUG provider=${provider} httpStatus=${httpStatus ?? '-'} durationMs=${durationMs} audioSize=${audioSize} reason=${reason}`,
    );
  }

  extractIntent(
    transcript: string,
    opts?: { hasPendingCandidates?: boolean },
  ): CafeVoiceIntentResponse {
    const t = transcript.trim();
    if (!t) {
      return { transcript: '', ignored: true, reason: 'empty' };
    }
    const intent = extractCafeVoiceIntent(t, opts);
    if (intent.ignored) {
      return { transcript: t, ignored: true, reason: intent.reason };
    }
    return {
      transcript: t,
      ignored: false,
      intent: {
        action: intent.action!,
        spokenName: intent.spokenName,
        quantity: intent.quantity,
        menuItemId: intent.menuItemId,
        ordinalChoice: intent.ordinalChoice,
      },
    };
  }

  async transcribeAndExtract(
    body: {
      audioBase64?: string;
      mimeType?: string;
      menuHint?: string;
      transcript?: string;
      hasPendingCandidates?: boolean;
    },
  ): Promise<CafeVoiceIntentResponse> {
    let transcript = body.transcript?.trim();
    if (!transcript && body.audioBase64) {
      const tr = await this.transcribe({
        audioBase64: body.audioBase64,
        mimeType: body.mimeType,
        menuHint: body.menuHint,
      });
      if (tr.ignored) {
        return { transcript: tr.transcript, ignored: true, reason: tr.reason ?? 'no_speech' };
      }
      transcript = tr.transcript;
    }
    if (!transcript) throw new BadRequestException('transcript or audioBase64 required');
    return this.extractIntent(transcript, {
      hasPendingCandidates: body.hasPendingCandidates,
    });
  }

  private async transcribeAudio(
    audioBase64: string,
    mimeType: string,
    menuHint: string,
    transcribePrompt?: string,
  ): Promise<CafeSttAttempt> {
    const hasOpenAi = Boolean(this.config.get<string>('OPENAI_API_KEY')?.trim());
    const hasGemini = Boolean(this.config.get<string>('GEMINI_API_KEY')?.trim());
    let sawEmpty = false;
    let lastEmptyProvider: CafeSttProvider = 'openai';
    let lastError: CafeSttAttempt | null = null;

    if (hasOpenAi) {
      const openai = await this.transcribeWithOpenAI(
        audioBase64,
        mimeType,
        menuHint,
        transcribePrompt,
      );
      if (openai.kind === 'text') return openai;
      if (openai.kind === 'error') lastError = openai;
      else {
        sawEmpty = true;
        lastEmptyProvider = 'openai';
      }
    }

    if (hasGemini) {
      const gemini = await this.transcribeWithGemini(
        audioBase64,
        mimeType,
        menuHint,
        transcribePrompt,
      );
      if (gemini.kind === 'text') return gemini;
      if (gemini.kind === 'error') lastError = gemini;
      else {
        sawEmpty = true;
        lastEmptyProvider = 'gemini';
      }
    }

    const ai = await this.transcribeWithAiService(audioBase64, mimeType);
    if (ai.kind === 'text') return ai;
    if (ai.kind === 'error') lastError = ai;
    else if (ai.kind === 'empty') {
      sawEmpty = true;
      lastEmptyProvider = 'ai_service';
    }

    if (lastError) return lastError;

    if (!hasOpenAi && !hasGemini && ai.kind === 'empty') {
      return { kind: 'unavailable' };
    }

    if (sawEmpty) {
      return { kind: 'empty', provider: lastEmptyProvider };
    }

    return { kind: 'unavailable' };
  }

  private async transcribeWithOpenAI(
    audioBase64: string,
    mimeType: string,
    menuHint: string,
    transcribePrompt?: string,
  ): Promise<CafeSttAttempt> {
    const apiKey = this.config.get<string>('OPENAI_API_KEY')?.trim();
    if (!apiKey) return { kind: 'empty', provider: 'openai' };

    const buffer = Buffer.from(audioBase64, 'base64');
    const ext = mimeType.includes('wav')
      ? 'wav'
      : mimeType.includes('webm')
        ? 'webm'
        : 'm4a';

    const form = new FormData();
    form.append('file', new Blob([buffer], { type: mimeType }), `voice.${ext}`);
    form.append('model', 'whisper-1');
    const promptText =
      transcribePrompt?.slice(0, 800) ||
      (() => {
        const hint = menuHint ? ` Menu: ${menuHint.slice(0, 480)}.` : '';
        return `Hotel restaurant billing counter. Telugu and English mixed.${hint} Items, quantities, add, remove, undo.`;
      })();
    form.append('prompt', promptText);

    try {
      const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
      });
      const raw = await res.text();
      if (!res.ok) {
        this.logger.warn(`OpenAI whisper: HTTP ${res.status} ${raw.slice(0, 120)}`);
        return { kind: 'error', provider: 'openai', httpStatus: res.status };
      }
      const json = JSON.parse(raw) as { text?: string };
      const text = json.text?.trim() || '';
      if (!text) return { kind: 'empty', provider: 'openai' };
      return { kind: 'text', text, provider: 'openai' };
    } catch (e) {
      this.logger.warn(`OpenAI whisper error: ${String(e)}`);
      return { kind: 'error', provider: 'openai' };
    }
  }

  /** Gemini multimodal STT (batch, not Live API) — Telugu/English cafe orders. */
  private async transcribeWithGemini(
    audioBase64: string,
    mimeType: string,
    menuHint: string,
    transcribePrompt?: string,
  ): Promise<CafeSttAttempt> {
    const apiKey = this.config.get<string>('GEMINI_API_KEY')?.trim();
    if (!apiKey) return { kind: 'empty', provider: 'gemini' };

    const prompt =
      transcribePrompt ||
      (() => {
        const hint = menuHint ? ` Menu items: ${menuHint.slice(0, 480)}.` : '';
        return `Transcribe this hotel/cafe billing counter voice order in India.
The speaker may use Telugu (తెలుగు), English, or a mix. Transcribe in the same language/script spoken.
Include item names and quantities exactly as spoken (e.g. "2 idli 1 vada").${hint}
Return ONLY plain transcription text — no JSON, no translation, no commentary.`;
      })();

    for (const model of this.geminiSttModels()) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  { inlineData: { mimeType, data: audioBase64 } },
                ],
              },
            ],
            generationConfig: { temperature: 0.1, maxOutputTokens: 512 },
          }),
        });
        const raw = await res.text();
        if (!res.ok) {
          this.logger.warn(`Gemini STT ${model}: HTTP ${res.status} ${raw.slice(0, 120)}`);
          if (res.status === 401 || res.status === 403) {
            return { kind: 'error', provider: 'gemini', httpStatus: res.status };
          }
          continue;
        }
        const json = JSON.parse(raw) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
        if (!text) continue;
        return { kind: 'text', text, provider: 'gemini' };
      } catch (e) {
        this.logger.warn(`Gemini STT ${model} error: ${String(e)}`);
      }
    }
    return { kind: 'empty', provider: 'gemini' };
  }

  private async transcribeWithAiService(
    audioBase64: string,
    mimeType: string,
  ): Promise<CafeSttAttempt> {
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
      if (!res.ok) {
        return { kind: 'error', provider: 'ai_service', httpStatus: res.status };
      }
      const json = (await res.json()) as { text?: string };
      const text = json.text?.trim() || '';
      if (!text) return { kind: 'empty', provider: 'ai_service' };
      return { kind: 'text', text, provider: 'ai_service' };
    } catch {
      return { kind: 'error', provider: 'ai_service' };
    }
  }
}
