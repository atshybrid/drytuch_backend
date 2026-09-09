import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import * as path from 'path';
import { optimizeProductImage } from '../storefront/utils/image-optimize.util';

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_PAYMENT_DOCS = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_DOC_BYTES = 10 * 1024 * 1024;

@Injectable()
export class ManufacturingUploadService {
  constructor(private readonly config: ConfigService) {}

  getUploadRoot(): string {
    return this.config.get<string>('WORKSPACE_UPLOAD_DIR') || path.join(process.cwd(), 'uploads');
  }

  async saveInvoiceAssets(
    files: Express.Multer.File[] | undefined,
    tenantId: string,
  ): Promise<{ urls: string[] }> {
    if (!files?.length) throw new BadRequestException('No files uploaded');
    if (files.length > 3) throw new BadRequestException('Max 3 images per upload');

    const dir = path.join(this.getUploadRoot(), 'manufacturing', tenantId, 'invoice-assets');
    await fs.mkdir(dir, { recursive: true });

    const urls: string[] = [];
    for (const file of files) {
      if (!ALLOWED.has(file.mimetype)) {
        throw new BadRequestException(`Unsupported type: ${file.mimetype}`);
      }
      if (file.size > MAX_BYTES) throw new BadRequestException('Each image must be under 5MB');
      const optimized = await optimizeProductImage(file.buffer, file.mimetype);
      const name = `${randomUUID()}${optimized.ext}`;
      await fs.writeFile(path.join(dir, name), optimized.buffer);
      urls.push(`/uploads/manufacturing/${tenantId}/invoice-assets/${name}`);
    }
    return { urls };
  }

  async savePaymentProof(
    file: Express.Multer.File | undefined,
    tenantId: string,
  ): Promise<{ url: string; fileName: string }> {
    if (!file) throw new BadRequestException('No file uploaded');
    if (!ALLOWED_PAYMENT_DOCS.has(file.mimetype)) {
      throw new BadRequestException('Upload PDF, JPEG, PNG, or WebP');
    }
    if (file.size > MAX_DOC_BYTES) {
      throw new BadRequestException('File must be under 10MB');
    }

    const dir = path.join(this.getUploadRoot(), 'manufacturing', tenantId, 'payment-proofs');
    await fs.mkdir(dir, { recursive: true });

    const isImage = file.mimetype.startsWith('image/');
    const ext = isImage
      ? (await optimizeProductImage(file.buffer, file.mimetype)).ext
      : path.extname(file.originalname).toLowerCase() || '.pdf';
    const buffer = isImage
      ? (await optimizeProductImage(file.buffer, file.mimetype)).buffer
      : file.buffer;
    const name = `${randomUUID()}${ext}`;
    await fs.writeFile(path.join(dir, name), buffer);

    return {
      url: `/uploads/manufacturing/${tenantId}/payment-proofs/${name}`,
      fileName: file.originalname,
    };
  }
}
