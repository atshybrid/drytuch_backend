import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import * as path from 'path';
import { bunnyConfig, uploadToBunny } from '../../common/media/media-storage.util';

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_BYTES = 5 * 1024 * 1024;

@Injectable()
export class CafeUploadService {
  constructor(private readonly config: ConfigService) {}

  get uploadRoot() {
    return this.config.get<string>('STORE_UPLOAD_DIR') || path.join(process.cwd(), 'uploads');
  }

  /** Shared Bunny upload (images); null when Bunny is not configured → callers fall back to local disk. */
  private async tryBunnyUpload(
    objectPath: string,
    buffer: Buffer,
    contentType: string,
  ): Promise<string | null> {
    const cfg = bunnyConfig();
    if (!cfg) return null;
    try {
      return await uploadToBunny(cfg, objectPath, buffer, contentType);
    } catch (e) {
      throw new BadRequestException(e instanceof Error ? e.message : 'Bunny upload failed');
    }
  }

  async saveMenuImage(tenantId: string, file: Express.Multer.File, publicBase: string) {
    if (!file) throw new BadRequestException('No file uploaded');
    if (!ALLOWED.has(file.mimetype)) {
      throw new BadRequestException('Use JPEG, PNG, WebP or GIF');
    }
    if (file.size > MAX_BYTES) throw new BadRequestException('Image must be under 5MB');

    const ext =
      file.mimetype === 'image/jpeg'
        ? '.jpg'
        : file.mimetype === 'image/png'
          ? '.png'
          : file.mimetype === 'image/webp'
            ? '.webp'
            : '.gif';
    const name = `${randomUUID()}${ext}`;
    const bunnyPath = `cafe/${tenantId}/menu/${name}`;

    const bunnyUrl = await this.tryBunnyUpload(bunnyPath, file.buffer, file.mimetype);
    if (bunnyUrl) return { url: bunnyUrl };

    const dir = path.join(this.uploadRoot, 'cafe', tenantId, 'menu');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, name), file.buffer);

    const base = publicBase.replace(/\/$/, '');
    return { url: `${base}/uploads/cafe/${tenantId}/menu/${name}` };
  }

  async saveBrandingLogo(tenantId: string, file: Express.Multer.File, publicBase: string) {
    if (!file) throw new BadRequestException('No file uploaded');
    if (!ALLOWED.has(file.mimetype)) {
      throw new BadRequestException('Use JPEG, PNG, WebP or GIF');
    }
    if (file.size > MAX_BYTES) throw new BadRequestException('Image must be under 5MB');

    const ext =
      file.mimetype === 'image/jpeg'
        ? '.jpg'
        : file.mimetype === 'image/png'
          ? '.png'
          : file.mimetype === 'image/webp'
            ? '.webp'
            : '.gif';
    const name = `logo-${randomUUID()}${ext}`;
    const bunnyPath = `cafe/${tenantId}/brand/${name}`;

    const bunnyUrl = await this.tryBunnyUpload(bunnyPath, file.buffer, file.mimetype);
    if (bunnyUrl) return { url: bunnyUrl };

    const dir = path.join(this.uploadRoot, 'cafe', tenantId, 'brand');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, name), file.buffer);

    const base = publicBase.replace(/\/$/, '');
    return { url: `${base}/uploads/cafe/${tenantId}/brand/${name}` };
  }

  async saveStaffPhoto(tenantId: string, staffId: string, file: Express.Multer.File, publicBase: string) {
    if (!file) throw new BadRequestException('No file uploaded');
    const mime = file.mimetype || 'image/jpeg';
    if (!ALLOWED.has(mime)) {
      throw new BadRequestException('Use JPEG, PNG, WebP or GIF');
    }
    if (file.size > MAX_BYTES) throw new BadRequestException('Image must be under 5MB');
    const { readMulterFileBuffer } = await import('./cafe-multer.util');
    const buffer = await readMulterFileBuffer(file);

    const ext =
      file.mimetype === 'image/jpeg'
        ? '.jpg'
        : file.mimetype === 'image/png'
          ? '.png'
          : file.mimetype === 'image/webp'
            ? '.webp'
            : '.gif';
    const name = `${staffId}-${randomUUID()}${ext}`;
    const bunnyPath = `cafe/${tenantId}/staff/${name}`;

    const bunnyUrl = await this.tryBunnyUpload(bunnyPath, buffer, mime);
    if (bunnyUrl) return { url: bunnyUrl };

    const dir = path.join(this.uploadRoot, 'cafe', tenantId, 'staff');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, name), buffer);

    const base = publicBase.replace(/\/$/, '');
    return { url: `${base}/uploads/cafe/${tenantId}/staff/${name}` };
  }

  async saveStaffPunchPhoto(
    tenantId: string,
    staffId: string,
    file: Express.Multer.File,
    publicBase: string,
  ) {
    return this.saveStaffPhoto(tenantId, `punch-${staffId}`, file, publicBase);
  }
}
