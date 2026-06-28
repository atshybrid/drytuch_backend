export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '_')
    .replace(/^-+|-+$/g, '');
}

export function parsePagination(page?: number, limit?: number) {
  const parsedPage = Math.max(1, page ?? 1);
  const parsedLimit = Math.min(100, Math.max(1, limit ?? 20));
  const skip = (parsedPage - 1) * parsedLimit;
  return { page: parsedPage, limit: parsedLimit, skip };
}

export function normalizeSearchText(text: string): string {
  return text.toLowerCase().trim();
}

export function buildCategoryTree<T extends { id: string; parentId: string | null }>(
  items: T[],
  parentId: string | null = null,
): Array<T & { children: ReturnType<typeof buildCategoryTree<T>> }> {
  return items
    .filter((item) => item.parentId === parentId)
    .map((item) => ({
      ...item,
      children: buildCategoryTree(items, item.id),
    }));
}
