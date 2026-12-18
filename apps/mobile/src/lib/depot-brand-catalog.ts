import { manufacturingApi } from './api';
import { unwrapData } from './unwrap';

export type DepotCatalogItem = {
  variantId: string;
  productName: string;
  variantName?: string;
  sku?: string | null;
  imageUrl?: string;
  /** Units on hand at company depot */
  onHand: number;
  lowStock?: boolean;
};

export async function fetchDepotBrandCatalog(legalEntityId: string): Promise<DepotCatalogItem[]> {
  const res = await manufacturingApi.products({ kind: 'FINISHED_GOOD', legalEntityId });
  const data = unwrapData<{ products?: Array<Record<string, unknown>> }>(res.data);
  const rows: DepotCatalogItem[] = [];
  for (const p of data.products ?? []) {
    const productName = String(p.name ?? 'Product');
    const variants = (p.variants as Array<Record<string, unknown>> | undefined) ?? [];
    for (const v of variants) {
      const variantName = String(v.variantName ?? '').trim() || undefined;
      rows.push({
        variantId: String(v.id),
        productName,
        variantName,
        sku: (v.sku as string | null | undefined) ?? null,
        imageUrl: (v.imageUrl as string | undefined) ?? (p.imageUrl as string | undefined),
        onHand: 0,
      });
    }
  }
  return rows;
}

export function mergeDepotOnHand(
  catalog: DepotCatalogItem[],
  stockItems: Array<{ variantId: string; quantity: number; lowStock?: boolean }>,
): DepotCatalogItem[] {
  const byId = new Map(stockItems.map((s) => [s.variantId, s]));
  return catalog.map((c) => {
    const hit = byId.get(c.variantId);
    if (!hit) return c;
    return { ...c, onHand: hit.quantity, lowStock: hit.lowStock };
  });
}

export function catalogLabel(item: DepotCatalogItem): string {
  return item.variantName ? `${item.productName} — ${item.variantName}` : item.productName;
}
