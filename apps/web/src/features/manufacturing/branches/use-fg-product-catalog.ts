'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { getMfgLegalEntityId, isMfgLegalEntityScopeLocked } from '@/lib/mfg-permissions';
import { formatProductWithBrand } from '@/features/manufacturing/brand-label';

export type FgCatalogItem = {
  variantId: string;
  productId: string;
  productName: string;
  variantName: string;
  label: string;
  sku: string | null;
  tenantBrandId?: string | null;
  tenantBrandName?: string | null;
};

/** `branch-company` = FG for the retail branch's GST company brands only (default). */
export type FgCatalogScope = 'branch-company' | 'all-group';

/** Finished-good variants — scoped to branch company brands unless `all-group`. */
export function useFgProductCatalog(
  retailBranchId?: string,
  opts?: { scope?: FgCatalogScope },
) {
  const scope = opts?.scope ?? 'branch-company';
  const lockedEntity = isMfgLegalEntityScopeLocked() ? getMfgLegalEntityId() : undefined;
  const branchScoped = scope === 'branch-company' && Boolean(retailBranchId);

  const q = useQuery({
    queryKey: ['mfg-products-fg-catalog', retailBranchId ?? 'none', scope, lockedEntity ?? ''],
    queryFn: () =>
      manufacturingApi.products({
        kind: 'FINISHED_GOOD',
        ...(branchScoped && retailBranchId ? { retailBranchId } : {}),
        ...(!branchScoped && lockedEntity ? { legalEntityId: lockedEntity } : {}),
      }),
    staleTime: 60_000,
  });

  const catalog = useMemo(() => {
    const products = (q.data?.products ?? []) as Array<{
      id?: string;
      name?: string;
      code?: string;
      defaultVariantId?: string | null;
      tenantBrandId?: string | null;
      tenantBrandName?: string | null;
      variants?: Array<{ id: string; variantName?: string; sku?: string | null }>;
    }>;
    const rows: FgCatalogItem[] = [];
    for (const p of products) {
      const baseName = String(p.name ?? 'Product');
      const productId = String(p.id ?? '');
      const tenantBrandId = p.tenantBrandId ?? null;
      const tenantBrandName = p.tenantBrandName ?? null;
      const variants = p.variants ?? [];
      if (variants.length === 0 && p.defaultVariantId) {
        rows.push({
          variantId: p.defaultVariantId,
          productId,
          productName: baseName,
          variantName: '',
          sku: p.code ?? null,
          tenantBrandId,
          tenantBrandName,
          label: formatProductWithBrand(
            { name: baseName, code: p.code ?? null, tenantBrandId, tenantBrandName },
            { includeCode: Boolean(p.code) },
          ),
        });
        continue;
      }
      for (const v of variants) {
        const variantName = String(v.variantName ?? '');
        const sku = v.sku ?? p.code ?? null;
        const coreName = variantName
          ? `${baseName} — ${variantName}`
          : baseName;
        rows.push({
          variantId: v.id,
          productId,
          productName: baseName,
          variantName,
          sku,
          tenantBrandId,
          tenantBrandName,
          label: formatProductWithBrand(
            {
              name: coreName,
              code: sku,
              tenantBrandId,
              tenantBrandName,
            },
            { includeCode: Boolean(sku) && !variantName },
          ),
        });
      }
    }
    return rows;
  }, [q.data]);

  return { catalog, isLoading: q.isLoading, isError: q.isError };
}
