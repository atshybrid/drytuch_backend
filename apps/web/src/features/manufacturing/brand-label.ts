/** Show tenant brand beside SKU name — avoids mixing Tamil / Karnataka / plant SKUs. */

export type MfgBrandProduct = {
  name: string;
  code?: string | null;
  tenantBrandId?: string | null;
  tenantBrandName?: string | null;
};

export function formatProductWithBrand(
  product: MfgBrandProduct | null | undefined,
  opts?: { includeCode?: boolean },
): string {
  if (!product?.name) return '—';
  const brand = product.tenantBrandName?.trim();
  const prefix = brand ? `[${brand}] ` : '';
  const code =
    opts?.includeCode && product.code ? ` (${product.code})` : '';
  return `${prefix}${product.name}${code}`;
}

export function collectBrandGroups<T>(
  items: T[],
  getProduct: (row: T) => MfgBrandProduct | null | undefined,
): Array<{ brandId: string; brandName: string; items: T[] }> {
  const map = new Map<string, { brandName: string; items: T[] }>();
  for (const row of items) {
    const p = getProduct(row);
    const brandId = p?.tenantBrandId ?? '__plant__';
    const brandName =
      brandId === '__plant__' ? 'Plant / shared' : p?.tenantBrandName?.trim() || 'Brand';
    const bucket = map.get(brandId) ?? { brandName, items: [] };
    bucket.items.push(row);
    map.set(brandId, bucket);
  }
  return [...map.entries()]
    .map(([brandId, v]) => ({ brandId, brandName: v.brandName, items: v.items }))
    .sort((a, b) => a.brandName.localeCompare(b.brandName));
}
