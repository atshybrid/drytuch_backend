import * as FileSystem from 'expo-file-system';
import { resolvePublicUrl } from './media-url';
import { storage } from './api';

function cacheNameFromUrl(url: string): string {
  const safe = url.replace(/[^a-zA-Z0-9]+/g, '_').slice(-80);
  return `doc-preview-${safe}`;
}

/** Load upload URL into a local file:// URI (optional Bearer for protected hosts). */
export async function loadViewableDocumentUri(
  fileUrl: string,
  fileName?: string | null,
): Promise<string> {
  const absolute = resolvePublicUrl(fileUrl) ?? fileUrl;
  if (!absolute.startsWith('http')) return absolute;

  const extHint = `${fileName ?? ''} ${absolute}`.toLowerCase();
  const ext = extHint.includes('.pdf')
    ? '.pdf'
    : extHint.includes('.png')
      ? '.png'
      : extHint.includes('.webp')
        ? '.webp'
        : '.jpg';

  const dest = `${FileSystem.cacheDirectory ?? ''}${cacheNameFromUrl(absolute)}${ext}`;
  const token = await storage.getAccessToken();
  const tenantId = await storage.getSelectedTenantId();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (tenantId) headers['x-tenant-id'] = tenantId;

  const result = await FileSystem.downloadAsync(absolute, dest, { headers });
  if (result.status >= 400) {
    throw new Error(`Could not download document (${result.status})`);
  }
  return result.uri;
}
