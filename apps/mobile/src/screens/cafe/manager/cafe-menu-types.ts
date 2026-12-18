export type CafeMenuCategoryRow = {
  id: string;
  name: string;
  mealSlot: string | null;
  sortOrder: number;
  isActive: boolean;
  itemCount: number;
};

export type CafeMenuItemRow = {
  id: string;
  categoryId: string;
  categoryName: string;
  name: string;
  price: number;
  isVeg: boolean;
  kotStation: string;
  passEligible: boolean;
  passGroup: string | null;
  mealSize: string | null;
  imageUrl: string | null;
  isActive: boolean;
};

export function parseMenuManage(data: {
  categories?: Array<{
    id: string;
    name: string;
    mealSlot?: string | null;
    sortOrder?: number;
    isActive?: boolean;
    items?: Array<Record<string, unknown>>;
  }>;
}): { categories: CafeMenuCategoryRow[]; items: CafeMenuItemRow[] } {
  const categories: CafeMenuCategoryRow[] = [];
  const items: CafeMenuItemRow[] = [];
  for (const c of data.categories ?? []) {
    const catItems = c.items ?? [];
    categories.push({
      id: c.id,
      name: c.name,
      mealSlot: c.mealSlot ?? null,
      sortOrder: Number(c.sortOrder ?? 0),
      isActive: c.isActive !== false,
      itemCount: catItems.length,
    });
    for (const it of catItems) {
      items.push({
        id: String(it.id),
        categoryId: c.id,
        categoryName: c.name,
        name: String(it.name ?? ''),
        price: Number(it.price ?? 0),
        isVeg: it.isVeg !== false,
        kotStation: String(it.kotStation ?? 'KITCHEN'),
        passEligible: it.passEligible !== false,
        passGroup: it.passGroup != null ? String(it.passGroup) : null,
        mealSize: it.mealSize != null ? String(it.mealSize) : null,
        imageUrl: it.imageUrl != null ? String(it.imageUrl) : null,
        isActive: it.isActive !== false,
      });
    }
  }
  return { categories, items };
}
