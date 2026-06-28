import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiCapabilities } from '@gumasta/types';

@Injectable()
export class AiClientService {
  private readonly logger = new Logger(AiClientService.name);
  private readonly baseUrl: string;

  constructor(private readonly configService: ConfigService) {
    this.baseUrl = this.configService.get<string>('AI_SERVICE_URL', 'http://localhost:8000');
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  async getCapabilities(): Promise<AiCapabilities> {
    try {
      const res = await fetch(`${this.baseUrl}/v1/capabilities`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as Omit<AiCapabilities, 'aiServiceUrl'>;
      return { ...data, aiServiceUrl: this.baseUrl };
    } catch (err) {
      this.logger.warn(`AI service unreachable at ${this.baseUrl}: ${err}`);
      return {
        paddleOcr: false,
        whisper: false,
        gemini: false,
        aiServiceUrl: this.baseUrl,
      };
    }
  }

  async healthCheck(): Promise<{ ok: boolean; engines: Record<string, boolean> }> {
    try {
      const res = await fetch(`${this.baseUrl}/health`);
      if (!res.ok) return { ok: false, engines: {} };
      const data = (await res.json()) as {
        paddle_ocr: boolean;
        whisper: boolean;
        gemini: boolean;
      };
      return {
        ok: true,
        engines: {
          paddleOcr: data.paddle_ocr,
          whisper: data.whisper,
          gemini: data.gemini,
        },
      };
    } catch {
      return { ok: false, engines: {} };
    }
  }

  async postMultipart<T>(
    path: string,
    file: Express.Multer.File,
    fields?: Record<string, string>,
  ): Promise<T> {
    const form = new FormData();
    form.append(
      'file',
      new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }),
      file.originalname,
    );
    if (fields) {
      for (const [key, value] of Object.entries(fields)) {
        form.append(key, value);
      }
    }

    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, { method: 'POST', body: form });
    } catch (err) {
      throw new ServiceUnavailableException(
        `AI service not running at ${this.baseUrl}. Start: cd apps/ai-service && uvicorn main:app --port 8000`,
      );
    }

    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail = (body as { detail?: string }).detail ?? res.statusText;
      throw new ServiceUnavailableException(`AI service error: ${detail}`);
    }
    return body as T;
  }

  async postJson<T>(path: string, payload: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch {
      throw new ServiceUnavailableException(
        `AI service not running at ${this.baseUrl}. Start: cd apps/ai-service && uvicorn main:app --port 8000`,
      );
    }

    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail = (body as { detail?: string }).detail ?? res.statusText;
      throw new ServiceUnavailableException(`AI service error: ${detail}`);
    }
    return body as T;
  }
}
