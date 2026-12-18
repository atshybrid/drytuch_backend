import { API_ORIGIN } from '../../../config';

/** Store admin returns shop-relative `/uploads/...` — mobile needs absolute URLs. */
export function resolveStoreMediaUrl(raw: unknown): string | undefined {
  if (raw == null) return undefined;
  const t = String(raw).trim();
  if (!t) return undefined;
  if (t.startsWith('http://') || t.startsWith('https://')) return t;
  if (t.startsWith('/')) {
    let path = t;
    if (path.startsWith('/uploads/') && path.endsWith('.png')) {
      path = `${path.slice(0, -4)}.webp`;
    }
    return `${API_ORIGIN}${path}`;
  }
  return t;
}
