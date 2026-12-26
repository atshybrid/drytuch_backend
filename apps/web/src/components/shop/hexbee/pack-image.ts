import { shopMediaUrl } from '@/lib/video';

export type HexBeeKind = 'honey' | 'ghee' | 'oil';

const BASE = '/hexbee/packs';

/** Pack pictures with the product's own name on the label. */
const BY_SLUG: Record<string, string> = {
  'wild-forest-honey-500g': 'honey500',
  'raw-honey-250g': 'honey250',
  'bilona-cow-ghee-500ml': 'ghee500',
  'a2-cow-ghee-1l': 'ghee1000',
  'groundnut-cold-pressed-oil-1l': 'oil_groundnut',
  'sesame-cold-pressed-oil-500ml': 'oil_sesame',
  'coconut-cold-pressed-oil-500ml': 'oil_coconut',
};

/** Unsplash links are stand-ins left from the first catalogue import, not photos of the product. */
const isStandIn = (url: string) => /(^|\.)unsplash\.com$/i.test(hostOf(url));

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

export function packFallback(slug: string | undefined, kind: HexBeeKind = 'honey'): string {
  return `${BASE}/${BY_SLUG[slug ?? ''] ?? `plain_${kind}`}.webp`;
}

/** A photo uploaded in the admin always wins; stand-ins and gaps get the pack picture. */
export function packImage(url: string | null | undefined, slug: string | undefined, kind: HexBeeKind = 'honey'): string {
  const u = url?.trim();
  return u && !isStandIn(u) ? shopMediaUrl(u) : packFallback(slug, kind);
}

export const isPackArt = (src: string) => src.startsWith(BASE);
