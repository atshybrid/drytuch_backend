import { API_ORIGIN } from '../config';

/** Cafe menu uploads, static /uploads/* paths from API */
export function resolvePublicUrl(url: string | null | undefined): string | undefined {
  if (!url?.trim()) return undefined;
  const u = url.trim();
  if (/^https?:\/\//i.test(u)) return u;
  const base = API_ORIGIN.replace(/\/$/, '');
  if (!base) return undefined;
  return u.startsWith('/') ? `${base}${u}` : `${base}/${u}`;
}

/** React Native Image requires http(s) URI — never pass path-only `/uploads/...`. */
export function imageSourceUri(...candidates: Array<string | null | undefined>): string | undefined {
  for (const c of candidates) {
    const resolved = resolvePublicUrl(c);
    if (resolved && /^https?:\/\//i.test(resolved)) return resolved;
  }
  return undefined;
}
