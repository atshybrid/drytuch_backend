import { useCallback, useEffect, useMemo, useState } from 'react';
import { manufacturingApi } from './api';
import { unwrapData } from './unwrap';

export type FgCatalogItem = {
  variantId: string;
  productName: string;
  variantName: string;
  label: string;
  sku: string | null;
};

export function useFgCatalog(retailBranchId?: string) {
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<Array<Record<string, unknown>>>([]);

  const load = useCallback(async () => {
    if (!retailBranchId) {
      setProducts([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await manufacturingApi.products({
        kind: 'FINISHED_GOOD',
        retailBranchId,
      });
      const data = unwrapData<{ products?: Array<Record<string, unknown>> }>(res.data);
      setProducts(data.products ?? []);
    } catch {
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [retailBranchId]);

  useEffect(() => {
    void load();
  }, [load]);

  const catalog = useMemo(() => {
    const rows: FgCatalogItem[] = [];
    for (const p of products) {
      const baseName = String(p.name ?? 'Product');
      const variants = (p.variants as Array<Record<string, unknown>> | undefined) ?? [];
      for (const v of variants) {
        const variantName = String(v.variantName ?? '');
        rows.push({
          variantId: String(v.id),
          productName: baseName,
          variantName,
          label: variantName ? `${baseName} — ${variantName}` : baseName,
          sku: v.sku ? String(v.sku) : p.code ? String(p.code) : null,
        });
      }
    }
    return rows;
  }, [products]);

  return { catalog, products, loading, refresh: load };
}
