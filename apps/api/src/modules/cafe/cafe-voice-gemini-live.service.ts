import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI, Modality, type Session } from '@google/genai';
import { buildCafeVoiceLiveTranscribeInstruction } from './cafe-voice-industry-prompt.util';
import type { CafeVoiceIndustryContext } from './cafe-voice-industry-prompt.util';

export type GeminiLiveCallbacks = {
  onPartialTranscript?: (text: string) => void;
};

/** One Gemini Live session per counter mic — streams PCM 16kHz mono for input transcription. */
@Injectable()
export class CafeVoiceGeminiLiveService {
  private readonly logger = new Logger(CafeVoiceGeminiLiveService.name);

  constructor(private readonly config: ConfigService) {}

  isEnabled(): boolean {
    const flag = this.config.get<string>('CAFE_VOICE_LIVE_STREAM');
    if (flag === 'false' || flag === '0') return false;
    return Boolean(this.config.get<string>('GEMINI_API_KEY')?.trim());
  }

  async openSession(
    menuHint: string,
    callbacks: GeminiLiveCallbacks,
    industryCtx?: CafeVoiceIndustryContext | null,
  ): Promise<GeminiLiveSession> {
    const apiKey = this.config.get<string>('GEMINI_API_KEY')?.trim();
    if (!apiKey) throw new Error('GEMINI_API_KEY not configured');

    const model =
      this.config.get<string>('GEMINI_LIVE_MODEL')?.trim() ||
      'gemini-2.0-flash-live-001';

    const liveInstruction = buildCafeVoiceLiveTranscribeInstruction(
      industryCtx ?? null,
      menuHint,
    );
    const ai = new GoogleGenAI({ apiKey });

    const liveSession = new GeminiLiveSession();
    let lastPartial = '';
    const session = await ai.live.connect({
      model,
      config: {
        responseModalities: [Modality.TEXT],
        inputAudioTranscription: {},
        systemInstruction: {
          parts: [{ text: liveInstruction }],
        },
      },
      callbacks: {
        onmessage: (msg) => {
          const t = msg.serverContent?.inputTranscription?.text?.trim();
          if (t && t !== lastPartial) {
            lastPartial = t;
            liveSession.notePartial(t);
            callbacks.onPartialTranscript?.(t);
          }
        },
        onerror: (e) => {
          this.logger.warn(`Gemini live error: ${e?.message ?? e}`);
        },
      },
    });

    liveSession.attach(session);
    return liveSession;
  }
}

export class GeminiLiveSession {
  private closed = false;
  private finalText = '';
  private session: Session | null = null;

  attach(session: Session) {
    this.session = session;
  }

  pushPcmBase64(pcmBase64: string) {
    if (this.closed || !pcmBase64 || !this.session) return;
    this.session.sendRealtimeInput({
      audio: {
        data: pcmBase64,
        mimeType: 'audio/pcm;rate=16000',
      },
    });
  }

  notePartial(text: string) {
    if (text.trim()) this.finalText = text.trim();
  }

  async finish(): Promise<string> {
    if (this.closed) return this.finalText;
    if (!this.session) return this.finalText;
    this.session.sendRealtimeInput({ audioStreamEnd: true });
    await new Promise((r) => setTimeout(r, 450));
    this.closed = true;
    try {
      this.session.close();
    } catch {
      // ignore
    }
    return this.finalText;
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    try {
      this.session?.close();
    } catch {
      // ignore
    }
  }
}
