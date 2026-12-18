import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import * as path from 'path';
import { optimizeProductImage } from '../storefront/utils/image-optimize.util';
import { saveMedia, mimeFromExt } from '../../common/media/media-storage.util';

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

    const urls: string[] = [];
    for (const file of files) {
      if (!ALLOWED.has(file.mimetype)) {
        throw new BadRequestException(`Unsupported type: ${file.mimetype}`);
      }
      if (file.size > MAX_BYTES) throw new BadRequestException('Each image must be under 5MB');
      const optimized = await optimizeProductImage(file.buffer, file.mimetype);
      const name = `${randomUUID()}${optimized.ext}`;
      urls.push(
        await saveMedia({
          relPath: `manufacturing/${tenantId}/invoice-assets/${name}`,
          buffer: optimized.buffer,
          contentType: mimeFromExt(optimized.ext),
          localRoot: this.getUploadRoot(),
          localUrl: `/uploads/manufacturing/${tenantId}/invoice-assets/${name}`,
        }),
      );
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

  async saveExpenseReceipt(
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

    const dir = path.join(this.getUploadRoot(), 'manufacturing', tenantId, 'expense-receipts');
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
      url: `/uploads/manufacturing/${tenantId}/expense-receipts/${name}`,
      fileName: file.originalname,
    };
  }

  async saveEmployeeDocument(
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

    const dir = path.join(this.getUploadRoot(), 'manufacturing', tenantId, 'hrm-documents');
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
      url: `/uploads/manufacturing/${tenantId}/hrm-documents/${name}`,
      fileName: file.originalname,
    };
  }

  async saveProductImage(
    file: Express.Multer.File | undefined,
    tenantId: string,
  ): Promise<{ url: string; fileName: string }> {
    if (!file) throw new BadRequestException('No file uploaded');
    if (!ALLOWED.has(file.mimetype)) {
      throw new BadRequestException('Upload JPEG, PNG, or WebP image');
    }
    if (file.size > MAX_BYTES) {
      throw new BadRequestException('Image must be under 5MB');
    }

    const optimized = await optimizeProductImage(file.buffer, file.mimetype);
    const name = `${randomUUID()}${optimized.ext}`;
    const url = await saveMedia({
      relPath: `manufacturing/${tenantId}/product-images/${name}`,
      buffer: optimized.buffer,
      contentType: mimeFromExt(optimized.ext),
      localRoot: this.getUploadRoot(),
      localUrl: `/uploads/manufacturing/${tenantId}/product-images/${name}`,
    });

    return {
      url,
      fileName: file.originalname,
    };
  }

  async saveBranchLogo(
    file: Express.Multer.File | undefined,
    tenantId: string,
  ): Promise<{ url: string; fileName: string }> {
    if (!file) throw new BadRequestException('No file uploaded');
    if (!ALLOWED.has(file.mimetype)) {
      throw new BadRequestException('Upload JPEG, PNG, or WebP logo');
    }
    if (file.size > MAX_BYTES) {
      throw new BadRequestException('Logo must be under 5MB');
    }

    const optimized = await optimizeProductImage(file.buffer, file.mimetype);
    const name = `${randomUUID()}${optimized.ext}`;
    const url = await saveMedia({
      relPath: `manufacturing/${tenantId}/branch-logos/${name}`,
      buffer: optimized.buffer,
      contentType: mimeFromExt(optimized.ext),
      localRoot: this.getUploadRoot(),
      localUrl: `/uploads/manufacturing/${tenantId}/branch-logos/${name}`,
    });

    return {
      url,
      fileName: file.originalname,
    };
  }

  async saveBranchDocument(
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

    const dir = path.join(this.getUploadRoot(), 'manufacturing', tenantId, 'branch-documents');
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
      url: `/uploads/manufacturing/${tenantId}/branch-documents/${name}`,
      fileName: file.originalname,
    };
  }

  async saveFleetVehicleDocument(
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

    const dir = path.join(this.getUploadRoot(), 'manufacturing', tenantId, 'fleet-vehicle-docs');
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
      url: `/uploads/manufacturing/${tenantId}/fleet-vehicle-docs/${name}`,
      fileName: file.originalname,
    };
  }

  async saveFleetVehiclePhoto(
    file: Express.Multer.File | undefined,
    tenantId: string,
  ): Promise<{ url: string; fileName: string }> {
    if (!file) throw new BadRequestException('No file uploaded');
    if (!ALLOWED.has(file.mimetype)) {
      throw new BadRequestException('Upload JPEG, PNG, or WebP photo');
    }
    if (file.size > MAX_BYTES) {
      throw new BadRequestException('Photo must be under 5MB');
    }

    const optimized = await optimizeProductImage(file.buffer, file.mimetype);
    const name = `${randomUUID()}${optimized.ext}`;
    const url = await saveMedia({
      relPath: `manufacturing/${tenantId}/fleet-vehicles/${name}`,
      buffer: optimized.buffer,
      contentType: mimeFromExt(optimized.ext),
      localRoot: this.getUploadRoot(),
      localUrl: `/uploads/manufacturing/${tenantId}/fleet-vehicles/${name}`,
    });

    return {
      url,
      fileName: file.originalname,
    };
  }

  async saveFleetOdometerPhoto(
    file: Express.Multer.File | undefined,
    tenantId: string,
  ): Promise<{ url: string; fileName: string }> {
    if (!file) throw new BadRequestException('No file uploaded');
    if (!ALLOWED.has(file.mimetype)) {
      throw new BadRequestException('Upload JPEG, PNG, or WebP photo');
    }
    if (file.size > MAX_BYTES) {
      throw new BadRequestException('Photo must be under 5MB');
    }

    const optimized = await optimizeProductImage(file.buffer, file.mimetype);
    const name = `${randomUUID()}${optimized.ext}`;
    const url = await saveMedia({
      relPath: `manufacturing/${tenantId}/fleet-odometer/${name}`,
      buffer: optimized.buffer,
      contentType: mimeFromExt(optimized.ext),
      localRoot: this.getUploadRoot(),
      localUrl: `/uploads/manufacturing/${tenantId}/fleet-odometer/${name}`,
    });

    return {
      url,
      fileName: file.originalname,
    };
  }

  async saveGateExitPhoto(
    file: Express.Multer.File | undefined,
    tenantId: string,
  ): Promise<{ url: string; fileName: string }> {
    if (!file) throw new BadRequestException('No file uploaded');
    if (!ALLOWED.has(file.mimetype)) {
      throw new BadRequestException('Upload JPEG, PNG, or WebP photo');
    }
    if (file.size > MAX_BYTES) {
      throw new BadRequestException('Photo must be under 5MB');
    }

    const optimized = await optimizeProductImage(file.buffer, file.mimetype);
    const name = `${randomUUID()}${optimized.ext}`;
    const url = await saveMedia({
      relPath: `manufacturing/${tenantId}/gate-exit/${name}`,
      buffer: optimized.buffer,
      contentType: mimeFromExt(optimized.ext),
      localRoot: this.getUploadRoot(),
      localUrl: `/uploads/manufacturing/${tenantId}/gate-exit/${name}`,
    });

    return {
      url,
      fileName: file.originalname,
    };
  }
}
