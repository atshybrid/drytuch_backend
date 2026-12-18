import type { StoreProduct } from '@/lib/api/types';
import type { HexBeeArtKind } from './hexbee-art';

export type HexBeeCatalogProduct = {
  id: string;
  slug: string;
  name: string;
  cat: HexBeeArtKind;
  tag?: string;
  bg: string;
  c: string;
  rating: number;
  reviews: number;
  desc: string;
  hl: string[];
  image: string | null;
  price: number;
  compareAt: number | null;
  stock: number;
  sizeLabel: string;
};

const CAT_BG: Record<HexBeeArtKind, { bg: string; c: string }> = {
  honey: { bg: '#FFE9A8', c: '#E08A08' },
  ghee: { bg: '#FFF4C9', c: '#F2CD5C' },
  oil: { bg: '#EEF4D4', c: '#D9A520' },
};

export function hexbeeCatFromSlug(categorySlug: string): HexBeeArtKind {
  const s = categorySlug.toLowerCase();
  if (s.includes('honey')) return 'honey';
  if (s.includes('ghee')) return 'ghee';
  return 'oil';
}

export function mapStoreProductToHexBee(p: StoreProduct): HexBeeCatalogProduct {
  const cat = hexbeeCatFromSlug(p.category?.slug ?? '');
  const palette = CAT_BG[cat];
  const sizeLabel =
    p.weight && p.unit ? `${p.weight} ${p.unit}` : p.unit ?? 'Standard';
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    cat,
    tag: p.featured ? 'Bestseller' : undefined,
    bg: palette.bg,
    c: palette.c,
    rating: 4.8,
    reviews: 120,
    desc: p.description ?? '',
    hl: p.tags?.length ? p.tags.slice(0, 4) : ['🧪 Lab tested', '🌿 Farm direct'],
    image: p.image,
    price: p.price,
    compareAt: p.compareAt ?? Math.round(p.price * 1.15),
    stock: typeof p.stock === 'number' && p.stock > 0 ? p.stock : 99,
    sizeLabel,
  };
}
