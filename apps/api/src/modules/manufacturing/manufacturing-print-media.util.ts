import { existsSync, readFileSync } from 'fs';
import { extname, join } from 'path';
import type { MfgPrintBranding } from './manufacturing-invoice-config.util';
import { resolvePrintMediaUrl } from './manufacturing-invoice-config.util';

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
};

function uploadRoot(): string {
  return process.env.STORE_UPLOAD_DIR || join(process.cwd(), 'uploads');
}

function localPathFromUrl(url: string): string | null {
  let pathPart = url.trim();
  if (/^https?:\/\//i.test(pathPart)) {
    try {
      pathPart = new URL(pathPart).pathname;
    } catch {
      return null;
    }
  }
  if (!pathPart.startsWith('/uploads/')) return null;
  return join(uploadRoot(), pathPart.replace(/^\/uploads\//, ''));
}

function toDataUrl(filePath: string): string | null {
  if (!existsSync(filePath)) return null;
  const ext = extname(filePath).toLowerCase();
  const mime = MIME[ext] || 'application/octet-stream';
  const buf = readFileSync(filePath);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

function embedUrl(url: string | null | undefined): string | null {
  if (!url?.trim()) return null;
  const resolved = resolvePrintMediaUrl(url) ?? url.trim();
  const local = localPathFromUrl(resolved);
  if (local) {
    const data = toDataUrl(local);
    if (data) return data;
  }
  return resolved;
}

/** Resolve upload path to data URL or absolute URL for offline PDF/HTML print. */
export function embedPrintAssetUrl(url: string | null | undefined): string | undefined {
  const out = embedUrl(url);
  return out ?? undefined;
}

/** Embed logo/stamp/signature as data URLs so print preview works in about:blank windows. */
export function embedBrandingMedia(branding: MfgPrintBranding): MfgPrintBranding {
  return {
    ...branding,
    logoUrl: embedUrl(branding.logoUrl),
    stampUrl: embedUrl(branding.stampUrl),
    signatureUrl: embedUrl(branding.signatureUrl),
  };
}
