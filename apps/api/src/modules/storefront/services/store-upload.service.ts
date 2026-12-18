import {
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import * as path from 'path';
import { StorefrontTenantService } from './storefront-tenant.service';
import { optimizeProductImage } from '../utils/image-optimize.util';
import { saveMedia, mimeFromExt } from '../../../common/media/media-storage.util';

const ALLOWED_IMAGES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const ALLOWED_VIDEOS = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const MAX_FILES = 8;

@Injectable()
export class StoreUploadService {
  constructor(
    private readonly tenant: StorefrontTenantService,
    private readonly config: ConfigService,
  ) {}

  getUploadRoot(): string {
    return (
      this.config.get<string>('STORE_UPLOAD_DIR') ||
      path.join(process.cwd(), 'uploads')
    );
  }

  async saveImages(
    files: Express.Multer.File[] | undefined,
    _publicBaseUrl: string,
    tenantIdOverride?: string,
  ): Promise<{ urls: string[] }> {
    if (!files?.length) {
      throw new BadRequestException('No files uploaded');
    }
    if (files.length > MAX_FILES) {
      throw new BadRequestException(`Max ${MAX_FILES} images per upload`);
    }

    const tenantId = tenantIdOverride || (await this.tenant.getTenantId());
    const urls: string[] = [];

    for (const file of files) {
      if (!ALLOWED_IMAGES.has(file.mimetype)) {
        throw new BadRequestException(
          `Unsupported type: ${file.mimetype}. Use JPEG, PNG, WebP, or GIF.`,
        );
      }
      if (file.size > MAX_IMAGE_BYTES) {
        throw new BadRequestException('Each image must be under 5MB');
      }

      const optimized = await optimizeProductImage(file.buffer, file.mimetype);
      const name = `${randomUUID()}${optimized.ext}`;
      urls.push(
        await saveMedia({
          relPath: `store/${tenantId}/${name}`,
          buffer: optimized.buffer,
          contentType: mimeFromExt(optimized.ext),
          localRoot: this.getUploadRoot(),
          localUrl: `/uploads/store/${tenantId}/${name}`,
        }),
      );
    }

    return { urls };
  }

  async saveVideo(
    file: Express.Multer.File | undefined,
    _publicBaseUrl: string,
    tenantIdOverride?: string,
  ): Promise<{ url: string }> {
    if (!file) {
      throw new BadRequestException('No video uploaded');
    }
    if (!ALLOWED_VIDEOS.has(file.mimetype)) {
      throw new BadRequestException(
        `Unsupported type: ${file.mimetype}. Use MP4, WebM, or MOV.`,
      );
    }
    if (file.size > MAX_VIDEO_BYTES) {
      throw new BadRequestException('Video must be under 50MB');
    }

    const tenantId = tenantIdOverride || (await this.tenant.getTenantId());
    const ext = this.videoExt(file.mimetype, file.originalname);
    const name = `${randomUUID()}${ext}`;
    const url = await saveMedia({
      relPath: `store/${tenantId}/videos/${name}`,
      buffer: file.buffer,
      contentType: file.mimetype,
      localRoot: this.getUploadRoot(),
      localUrl: `/uploads/store/${tenantId}/videos/${name}`,
    });

    return { url };
  }

  private videoExt(mime: string, original: string): string {
    if (mime === 'video/mp4') return '.mp4';
    if (mime === 'video/webm') return '.webm';
    if (mime === 'video/quicktime') return '.mov';
    const fromName = path.extname(original).toLowerCase();
    return fromName || '.mp4';
  }
}
