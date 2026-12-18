export const CATEGORY_PLANES = [
  {
    slug: 'dry-vegetables',
    short: 'Vegetables',
    title: 'Dry Vegetables',
    blurb: 'Sun-dried greens & kitchen staples',
    accent: 'from-emerald-900 via-forest to-leaf',
    tint: 'bg-emerald-950',
    cover: '/categories/dry-vegetables.jpg',
  },
  {
    slug: 'dry-fruits',
    short: 'Fruits & Nuts',
    title: 'Dry Fruits',
    blurb: 'Premium nuts, raisins & dried fruit',
    accent: 'from-forest-deep via-forest-soft to-leaf-soft',
    tint: 'bg-forest-deep',
    cover: '/categories/dry-fruits.jpg',
  },
  {
    slug: 'dry-meat',
    short: 'Meat',
    title: 'Dry Meat',
    blurb: 'Traditional jerky & coastal sukka',
    accent: 'from-green-950 via-forest to-emerald-700',
    tint: 'bg-green-950',
    cover: '/categories/dry-meat.jpg',
  },
] as const;

export type CategoryPlaneSlug = (typeof CATEGORY_PLANES)[number]['slug'];

export function planeForSlug(slug?: string | null) {
  return CATEGORY_PLANES.find((c) => c.slug === slug) ?? null;
}

/** Admin category image → first product in aisle → static cover. */
export function categoryCoverSrc(
  plane: (typeof CATEGORY_PLANES)[number],
  opts?: { adminImage?: string | null; productImage?: string | null },
) {
  return opts?.adminImage?.trim() || opts?.productImage?.trim() || plane.cover;
}
