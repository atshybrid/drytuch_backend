import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import * as path from 'path';
import { PrismaService } from '../../common/prisma/prisma.service';
import { saveMedia, mimeFromExt } from '../../common/media/media-storage.util';

@Injectable()
export class CafeImageService {
  private readonly logger = new Logger(CafeImageService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  get uploadRoot() {
    return (
      this.config.get<string>('STORE_UPLOAD_DIR') ||
      path.join(process.cwd(), 'uploads')
    );
  }

  get publicBase() {
    return (
      this.config.get<string>('PUBLIC_API_URL') ||
      this.config.get<string>('NEXT_PUBLIC_API_URL') ||
      'http://localhost:3000'
    ).replace(/\/$/, '');
  }

  isEnabled() {
    return Boolean(this.config.get<string>('GEMINI_API_KEY')?.trim());
  }

  shouldAutoGenerate(explicit?: boolean) {
    if (explicit != null) return explicit;
    return this.config.get<string>('GEMINI_AUTO_CAFE_IMAGES') === 'true';
  }

  async saveImageBuffer(tenantId: string, buffer: Buffer, ext = '.webp') {
    const name = `${randomUUID()}${ext}`;
    return saveMedia({
      relPath: `cafe/${tenantId}/${name}`,
      buffer,
      contentType: mimeFromExt(ext, 'image/webp'),
      localRoot: this.uploadRoot,
      localUrl: `${this.publicBase}/uploads/cafe/${tenantId}/${name}`,
    });
  }

  buildFoodPrompt(itemName: string, categoryName?: string, isVeg = true) {
    const diet = isVeg ? 'vegetarian Indian' : 'Indian non-veg';
    const cat = categoryName ? ` (${categoryName})` : '';
    return [
      `Professional food photography of ${itemName}${cat}, ${diet} cafe dish.`,
      'Top-down view on a clean white plate, natural lighting, appetizing,',
      'restaurant menu photo style, shallow depth of field, no text, no watermark, no people.',
    ].join(' ');
  }

  async generateImageBytes(prompt: string): Promise<Buffer | null> {
    const apiKey = this.config.get<string>('GEMINI_API_KEY')?.trim();
    if (!apiKey) return null;

    const imageModel =
      this.config.get<string>('GEMINI_IMAGE_MODEL') || 'imagen-4.0-fast-generate-001';

    const fromImagen = await this.tryImagen(apiKey, imageModel, prompt);
    if (fromImagen) return fromImagen;

    const flashModel =
      this.config.get<string>('GEMINI_FLASH_IMAGE_MODEL') || 'gemini-2.0-flash-preview-image-generation';
    return this.tryGeminiFlashImage(apiKey, flashModel, prompt);
  }

  private async tryImagen(apiKey: string, model: string, prompt: string) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:predict?key=${apiKey}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instances: [{ prompt }],
          parameters: { sampleCount: 1, aspectRatio: '1:1' },
        }),
      });
      if (!res.ok) {
        this.logger.warn(`Imagen failed (${model}): ${res.status}`);
        return null;
      }
      const json = (await res.json()) as {
        predictions?: Array<{ bytesBase64Encoded?: string }>;
      };
      const b64 = json.predictions?.[0]?.bytesBase64Encoded;
      if (!b64) return null;
      return Buffer.from(b64, 'base64');
    } catch (e) {
      this.logger.warn(`Imagen error: ${e instanceof Error ? e.message : e}`);
      return null;
    }
  }

  private async tryGeminiFlashImage(apiKey: string, model: string, prompt: string) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
        }),
      });
      if (!res.ok) {
        this.logger.warn(`Gemini image model failed (${model}): ${res.status}`);
        return null;
      }
      const json = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> };
        }>;
      };
      for (const part of json.candidates?.[0]?.content?.parts ?? []) {
        if (part.inlineData?.data) {
          return Buffer.from(part.inlineData.data, 'base64');
        }
      }
      return null;
    } catch (e) {
      this.logger.warn(`Gemini image error: ${e instanceof Error ? e.message : e}`);
      return null;
    }
  }

  async generateForMenuItem(tenantId: string, itemId: string) {
    const item = await this.prisma.cafeMenuItem.findFirst({
      where: { id: itemId, tenantId, deletedAt: null },
      include: { category: true },
    });
    if (!item) throw new NotFoundException('Menu item not found');

    const prompt = this.buildFoodPrompt(item.name, item.category.name, item.isVeg);
    const bytes = await this.generateImageBytes(prompt);
    if (!bytes) {
      return {
        ok: false as const,
        message: 'Image generation unavailable — set GEMINI_API_KEY in .env',
      };
    }

    const imageUrl = await this.saveImageBuffer(tenantId, bytes, '.png');
    const updated = await this.prisma.cafeMenuItem.update({
      where: { id: item.id },
      data: { imageUrl },
    });
    return { ok: true as const, item: updated, imageUrl, source: 'gemini' as const };
  }

  async generateForName(
    tenantId: string,
    name: string,
    categoryName?: string,
    isVeg = true,
  ) {
    const prompt = this.buildFoodPrompt(name, categoryName, isVeg);
    const bytes = await this.generateImageBytes(prompt);
    if (!bytes) {
      return {
        ok: false as const,
        message: 'Image generation unavailable — set GEMINI_API_KEY in .env',
      };
    }
    const imageUrl = await this.saveImageBuffer(tenantId, bytes, '.png');
    return { ok: true as const, imageUrl, source: 'gemini' as const };
  }
}
