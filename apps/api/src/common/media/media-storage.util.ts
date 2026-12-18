import { promises as fs } from 'fs';
import * as path from 'path';

/**
 * Single place where uploaded IMAGES and VIDEOS are stored.
 * - Bunny configured  → PUT to Bunny Storage under `<BUNNY_PATH_PREFIX>/<relPath>`, returns the CDN URL.
 * - Not configured    → written under the local upload root, returns `localUrl` (old behaviour).
 * Private documents (payment proofs, KYC, leases) must NOT use this: Bunny URLs are public.
 */

type BunnyConfig = { zone: string; accessKey: string; cdnHost: string; prefix: string; storageHost: string };

function env(...names: string[]): string {
  for (const n of names) {
    const v = (process.env[n] ?? '').trim();
    if (v) return v;
  }
  return '';
}

export function bunnyConfig(): BunnyConfig | null {
  const zone = env('BUNNY_STORAGE_ZONE', 'BUNNY_STORAGE_ZONE_NAME');
  const accessKey = env('BUNNY_STORAGE_API_KEY');
  const cdnHost = env('BUNNY_CDN_HOSTNAME', 'BUNNY_STORAGE_PUBLIC_BASE_URL')
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
  if (!zone || !accessKey || !cdnHost) return null;
  if ((process.env.MEDIA_STORAGE ?? '').trim().toLowerCase() === 'local') return null;
  const prefix = (process.env.BUNNY_PATH_PREFIX ?? 'gumasta').trim().replace(/^\/+|\/+$/g, '');
  // Regional endpoint, e.g. sg.storage.bunnycdn.com; default Falkenstein.
  const storageHost = env('BUNNY_STORAGE_HOSTNAME') || 'storage.bunnycdn.com';
  return { zone, accessKey, cdnHost, prefix, storageHost };
}

export async function uploadToBunny(
  cfg: BunnyConfig,
  relPath: string,
  buffer: Buffer,
  contentType: string,
): Promise<string> {
  const objectPath = [cfg.prefix, relPath.replace(/^\/+/, '')].filter(Boolean).join('/');
  const encoded = objectPath.split('/').map(encodeURIComponent).join('/');
  const res = await fetch(`https://${cfg.storageHost}/${cfg.zone}/${encoded}`, {
    method: 'PUT',
    headers: { AccessKey: cfg.accessKey, 'Content-Type': contentType || 'application/octet-stream' },
    body: buffer,
  });
  if (!res.ok) {
    throw new Error(`Bunny upload failed (${res.status}) for ${objectPath}`);
  }
  return `https://${cfg.cdnHost}/${encoded}`;
}

/**
 * Store an image/video. `relPath` is relative to the upload root, e.g. `store/<tenantId>/<file>.webp`.
 * `localUrl` is what callers returned before (relative `/uploads/...` or absolute) and is used only as fallback.
 */
export async function saveMedia(opts: {
  relPath: string;
  buffer: Buffer;
  contentType: string;
  localRoot: string;
  localUrl: string;
}): Promise<string> {
  const cfg = bunnyConfig();
  if (cfg) {
    return uploadToBunny(cfg, opts.relPath, opts.buffer, opts.contentType);
  }
  const full = path.join(opts.localRoot, opts.relPath);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, opts.buffer);
  return opts.localUrl;
}

/** Content type for an extension produced by the optimizers (".webp", ".jpg", ...). */
export function mimeFromExt(ext: string, fallback = 'application/octet-stream'): string {
  const e = ext.toLowerCase().replace(/^\./, '');
  return (
    {
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp',
      gif: 'image/gif',
      svg: 'image/svg+xml',
      mp4: 'video/mp4',
      webm: 'video/webm',
      mov: 'video/quicktime',
    } as Record<string, string>
  )[e] ?? fallback;
}
