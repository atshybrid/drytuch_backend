import type { StoreProduct } from '@/lib/api/types';
import { packImage, type HexBeeKind } from './pack-image';

export type HexBeeCatalogProduct = {
  id: string;
  slug: string;
  name: string;
  cat: HexBeeKind;
  featured: boolean;
  desc: string;
  /** The shop's own photo when it has one, else our pack picture. */
  image: string;
  price: number;
  /** Real MRP from the admin, only when it is above the price. */
  compareAt: number | null;
  off: number;
  stock: number;
  sizeLabel: string;
};

export function hexbeeCatFromSlug(categorySlug: string): HexBeeKind {
  const s = categorySlug.toLowerCase();
  if (s.includes('honey')) return 'honey';
  if (s.includes('ghee')) return 'ghee';
  return 'oil';
}

function sizeText(p: StoreProduct): string {
  const w = Number(p.weight);
  const unit = p.unit?.trim() ?? '';
  if (!w) return unit;
  if (w >= 1000 && /^ml$/i.test(unit)) return `${w / 1000} L`;
  if (w >= 1000 && /^g$/i.test(unit)) return `${w / 1000} kg`;
  return `${w} ${unit}`.trim();
}

export function mapStoreProductToHexBee(p: StoreProduct): HexBeeCatalogProduct {
  const cat = hexbeeCatFromSlug(p.category?.slug ?? '');
  const price = Number(p.price) || 0;
  const mrp = Number(p.compareAt) || 0;
  const compareAt = mrp > price ? mrp : null;
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    cat,
    featured: Boolean(p.featured),
    desc: p.description ?? '',
    image: packImage(p.image, p.slug, cat),
    price,
    compareAt,
    off: compareAt ? Math.round((1 - price / compareAt) * 100) : 0,
    stock: Math.max(0, Number(p.stock) || 0),
    sizeLabel: sizeText(p),
  };
}
