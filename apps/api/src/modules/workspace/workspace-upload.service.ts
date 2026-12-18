import {
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import * as path from 'path';
import { optimizeProductImage } from '../storefront/utils/image-optimize.util';
import { saveMedia, mimeFromExt } from '../../common/media/media-storage.util';

const ALLOWED_DOCS = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const ALLOWED_BRAND = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);
const MAX_DOC_BYTES = 10 * 1024 * 1024;
const MAX_BRAND_BYTES = 5 * 1024 * 1024;
const MAX_GALLERY_FILES = 12;

@Injectable()
export class WorkspaceUploadService {
  constructor(private readonly config: ConfigService) {}

  getUploadRoot(): string {
    return (
      this.config.get<string>('WORKSPACE_UPLOAD_DIR') ||
      path.join(process.cwd(), 'uploads')
    );
  }

  async saveLeaseDocument(
    file: Express.Multer.File | undefined,
    tenantId: string,
    publicBaseUrl: string,
  ): Promise<{ url: string; fileName: string; mimeType: string; fileSize: number }> {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    if (!ALLOWED_DOCS.has(file.mimetype)) {
      throw new BadRequestException(
        'Unsupported file type. Upload PDF, JPEG, PNG, or WebP.',
      );
    }
    if (file.size > MAX_DOC_BYTES) {
      throw new BadRequestException('File must be under 10MB');
    }

    const dir = path.join(this.getUploadRoot(), 'workspace', tenantId, 'leases');
    await fs.mkdir(dir, { recursive: true });

    const ext = path.extname(file.originalname).toLowerCase() || '.pdf';
    const name = `${randomUUID()}${ext}`;
    await fs.writeFile(path.join(dir, name), file.buffer);

    const base = publicBaseUrl.replace(/\/$/, '');
    return {
      url: `${base}/uploads/workspace/${tenantId}/leases/${name}`,
      fileName: file.originalname,
      mimeType: file.mimetype,
      fileSize: file.size,
    };
  }

  /** Logo, favicon, gallery — relative /uploads URLs (same-origin on custom domain). */
  async saveBrandingImages(
    files: Express.Multer.File[] | undefined,
    tenantId: string,
  ): Promise<{ urls: string[] }> {
    if (!files?.length) {
      throw new BadRequestException('No files uploaded');
    }
    if (files.length > MAX_GALLERY_FILES) {
      throw new BadRequestException(`Max ${MAX_GALLERY_FILES} images per upload`);
    }

    const urls: string[] = [];

    for (const file of files) {
      if (!ALLOWED_BRAND.has(file.mimetype)) {
        throw new BadRequestException(
          `Unsupported type: ${file.mimetype}. Use JPEG, PNG, WebP, GIF, or ICO.`,
        );
      }
      if (file.size > MAX_BRAND_BYTES) {
        throw new BadRequestException('Each image must be under 5MB');
      }

      const isIco =
        file.mimetype.includes('icon') || file.originalname.toLowerCase().endsWith('.ico');
      let buffer = file.buffer;
      let ext = path.extname(file.originalname).toLowerCase();

      if (!isIco && file.mimetype.startsWith('image/')) {
        const optimized = await optimizeProductImage(file.buffer, file.mimetype);
        buffer = optimized.buffer;
        ext = optimized.ext;
      } else if (!ext) {
        ext = '.png';
      }

      const name = `${randomUUID()}${ext}`;
      urls.push(
        await saveMedia({
          relPath: `workspace/${tenantId}/brand/${name}`,
          buffer,
          contentType: isIco ? 'image/x-icon' : mimeFromExt(ext, file.mimetype),
          localRoot: this.getUploadRoot(),
          localUrl: `/uploads/workspace/${tenantId}/brand/${name}`,
        }),
      );
    }

    return { urls };
  }

  /** Office unit photos — relative /uploads URLs */
  async saveUnitImages(
    files: Express.Multer.File[] | undefined,
    tenantId: string,
  ): Promise<{ urls: string[] }> {
    if (!files?.length) {
      throw new BadRequestException('No files uploaded');
    }
    if (files.length > 8) {
      throw new BadRequestException('Max 8 photos per upload');
    }

    const urls: string[] = [];

    for (const file of files) {
      if (!ALLOWED_BRAND.has(file.mimetype)) {
        throw new BadRequestException(
          `Unsupported type: ${file.mimetype}. Use JPEG, PNG, or WebP.`,
        );
      }
      if (file.size > MAX_BRAND_BYTES) {
        throw new BadRequestException('Each image must be under 5MB');
      }

      const optimized = await optimizeProductImage(file.buffer, file.mimetype);
      const name = `${randomUUID()}${optimized.ext}`;
      urls.push(
        await saveMedia({
          relPath: `workspace/${tenantId}/units/${name}`,
          buffer: optimized.buffer,
          contentType: mimeFromExt(optimized.ext),
          localRoot: this.getUploadRoot(),
          localUrl: `/uploads/workspace/${tenantId}/units/${name}`,
        }),
      );
    }

    return { urls };
  }

  /** Invoice signature & stamp images — kept LOCAL on purpose (public CDN would let anyone copy them). */
  async saveInvoiceSignImages(
    files: Express.Multer.File[] | undefined,
    tenantId: string,
  ): Promise<{ urls: string[] }> {
    if (!files?.length) {
      throw new BadRequestException('No files uploaded');
    }
    if (files.length > 2) {
      throw new BadRequestException('Max 2 images per upload');
    }

    const dir = path.join(this.getUploadRoot(), 'workspace', tenantId, 'invoice-signs');
    await fs.mkdir(dir, { recursive: true });

    const urls: string[] = [];

    for (const file of files) {
      if (!ALLOWED_BRAND.has(file.mimetype)) {
        throw new BadRequestException(
          `Unsupported type: ${file.mimetype}. Use JPEG, PNG, or WebP.`,
        );
      }
      if (file.size > MAX_BRAND_BYTES) {
        throw new BadRequestException('Each image must be under 5MB');
      }

      const optimized = await optimizeProductImage(file.buffer, file.mimetype);
      const name = `${randomUUID()}${optimized.ext}`;
      await fs.writeFile(path.join(dir, name), optimized.buffer);
      urls.push(`/uploads/workspace/${tenantId}/invoice-signs/${name}`);
    }

    return { urls };
  }
}
