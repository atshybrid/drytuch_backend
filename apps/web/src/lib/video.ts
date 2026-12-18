/** Detect YouTube / Vimeo / direct video for product media. */

export function youtubeIdFromUrl(url: string): string | null {
  try {
    const u = new URL(url.trim());
    if (u.hostname.includes('youtu.be')) {
      return u.pathname.replace(/^\//, '').split('/')[0] || null;
    }
    if (u.hostname.includes('youtube.com')) {
      if (u.pathname.startsWith('/embed/')) {
        return u.pathname.split('/')[2] || null;
      }
      if (u.pathname.startsWith('/shorts/')) {
        return u.pathname.split('/')[2] || null;
      }
      return u.searchParams.get('v');
    }
  } catch {
    return null;
  }
  return null;
}

export function vimeoIdFromUrl(url: string): string | null {
  try {
    const u = new URL(url.trim());
    if (!u.hostname.includes('vimeo.com')) return null;
    const parts = u.pathname.split('/').filter(Boolean);
    const id = parts.find((p) => /^\d+$/.test(p));
    return id ?? null;
  } catch {
    return null;
  }
}

/** Prefer same-origin /uploads on tenant shops (Traefik → API). */
export function shopMediaUrl(url: string): string {
  if (!url?.trim()) return url;
  const trimmed = url.trim();
  let out = trimmed;
  if (out.startsWith('/uploads/')) {
    /* already relative */
  } else {
    try {
      const u = new URL(trimmed);
      if (u.pathname.startsWith('/uploads/')) {
        out = `${u.pathname}${u.search}`;
      }
    } catch {
      /* keep out as trimmed */
    }
  }
  if (out.startsWith('/uploads/') && out.endsWith('.png')) {
    return `${out.slice(0, -4)}.webp`;
  }
  return out;
}

export function embedUrlForVideo(url: string): {
  kind: 'youtube' | 'vimeo' | 'file';
  src: string;
} {
  const yt = youtubeIdFromUrl(url);
  if (yt) {
    return {
      kind: 'youtube',
      src: `https://www.youtube.com/embed/${yt}`,
    };
  }
  const vm = vimeoIdFromUrl(url);
  if (vm) {
    return {
      kind: 'vimeo',
      src: `https://player.vimeo.com/video/${vm}`,
    };
  }
  return { kind: 'file', src: shopMediaUrl(url) };
}

export function isLikelyVideoUrl(url: string): boolean {
  if (!url?.trim()) return false;
  if (youtubeIdFromUrl(url) || vimeoIdFromUrl(url)) return true;
  return /\.(mp4|webm|mov)(\?|$)/i.test(url);
}
