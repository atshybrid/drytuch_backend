import type { PrismaService } from '../../common/prisma/prisma.service';

/** Default menu categories for new / empty cafe tenants. */
export const DEFAULT_CAFE_MENU_CATEGORIES: Array<{
  name: string;
  slug: string;
  mealSlot: string;
  sortOrder: number;
}> = [
  { name: 'Breakfast', slug: 'breakfast', mealSlot: 'BREAKFAST', sortOrder: 1 },
  { name: 'Lunch', slug: 'lunch', mealSlot: 'LUNCH', sortOrder: 2 },
  { name: 'Snacks', slug: 'snacks', mealSlot: 'SNACK', sortOrder: 3 },
  { name: 'Beverages', slug: 'beverages', mealSlot: 'ANY', sortOrder: 4 },
];

export async function ensureDefaultCafeMenuCategories(
  prisma: PrismaService,
  tenantId: string,
): Promise<void> {
  const count = await prisma.cafeMenuCategory.count({
    where: { tenantId, deletedAt: null },
  });
  if (count > 0) return;

  for (const c of DEFAULT_CAFE_MENU_CATEGORIES) {
    const existing = await prisma.cafeMenuCategory.findFirst({
      where: { tenantId, slug: c.slug, deletedAt: null },
    });
    if (existing) continue;
    await prisma.cafeMenuCategory.create({
      data: {
        tenantId,
        name: c.name,
        slug: c.slug,
        mealSlot: c.mealSlot,
        sortOrder: c.sortOrder,
        isActive: true,
      },
    });
  }
}
