import { FREE_SHIPPING_MIN, SHIPPING_FEE } from '../storefront.constants';

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-');
}

export function generateOrderNumber(): string {
  const part1 = Date.now().toString(36).toUpperCase().slice(-5);
  const part2 = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `DT-${part1}-${part2}`;
}

export function calculateShippingFee(subtotal: number): number {
  return subtotal >= FREE_SHIPPING_MIN ? 0 : SHIPPING_FEE;
}

export function mapProduct(p: {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price: unknown;
  compareAt: unknown;
  weight: unknown;
  unit: string | null;
  stock: number;
  image: string | null;
  featured: boolean;
  active: boolean;
  category: { name: string; slug: string };
}) {
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    description: p.description,
    price: Number(p.price),
    compareAt: p.compareAt != null ? Number(p.compareAt) : null,
    weight: p.weight != null ? Number(p.weight) : null,
    unit: p.unit,
    stock: p.stock,
    image: p.image,
    featured: p.featured,
    active: p.active,
    category: { name: p.category.name, slug: p.category.slug },
  };
}
