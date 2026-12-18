'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import type { SelectOption } from '@/lib/forms/form-types';
import type { SalesCatalogItem } from '../sales-form.types';

export function useSalesFormCatalog(opts?: { retailBranchId?: string }) {
  const partnersQ = useQuery({
    queryKey: ['mfg-partners', 'customers'],
    queryFn: () => manufacturingApi.partners({ group: 'customers', activeOnly: true }),
  });
  const invQ = useQuery({
    queryKey: ['mfg-inv-fg'],
    queryFn: () => manufacturingApi.inventory({ kind: 'FINISHED_GOOD' }),
  });
  const productsQ = useQuery({
    queryKey: ['mfg-products-fg', opts?.retailBranchId ?? 'all'],
    queryFn: () =>
      manufacturingApi.products({
        kind: 'FINISHED_GOOD',
        ...(opts?.retailBranchId ? { retailBranchId: opts.retailBranchId } : {}),
      }),
  });
  const whQ = useQuery({
    queryKey: ['mfg-warehouses'],
    queryFn: manufacturingApi.warehouses,
  });

  const customers = (partnersQ.data?.partners ?? []) as Array<{
    id: string;
    displayName: string;
    partnerKind?: string;
    paymentTermsDays?: number;
  }>;

  const customerOptions: SelectOption[] = customers.map((c) => ({
    value: c.id,
    label: c.displayName,
    description: c.partnerKind?.replace(/_/g, ' '),
  }));

  const catalog = useMemo(() => {
    const inv = (invQ.data as { items?: unknown[] })?.items ?? [];
    const products = (productsQ.data as { products?: unknown[] })?.products ?? [];
    const gstByVariant = new Map<string, number>();
    for (const p of products) {
      const prod = p as { gstPercent?: number; variants?: Array<{ id: string }> };
      for (const v of prod.variants ?? []) {
        gstByVariant.set(v.id, Number(prod.gstPercent ?? 5));
      }
    }

    const rows: SalesCatalogItem[] = [];
    for (const row of inv) {
      const item = row as {
        productId: string;
        code: string;
        name: string;
        hsnCode?: string | null;
        unitsPerCase?: number;
        variants?: Array<{
          variantId: string;
          variantName: string;
          sku: string | null;
          sellingPrice: number | null;
          stockOnHand: number;
          unitsPerCase?: number;
        }>;
      };
      for (const v of item.variants ?? []) {
        if ((v.stockOnHand ?? 0) <= 0) continue;
        rows.push({
          variantId: v.variantId,
          productId: item.productId,
          productCode: item.code,
          productName: item.name,
          variantName: v.variantName,
          sku: v.sku ?? item.code,
          hsnCode: item.hsnCode ?? '',
          gstPercent: gstByVariant.get(v.variantId) ?? 5,
          rate: Number(v.sellingPrice ?? 0),
          stockOnHand: v.stockOnHand ?? 0,
          unitsPerCase:
            v.unitsPerCase && v.unitsPerCase > 0
              ? v.unitsPerCase
              : item.unitsPerCase && item.unitsPerCase > 0
                ? item.unitsPerCase
                : 12,
          label: `${item.name} ${v.variantName} · ${v.sku ?? item.code}`,
        });
      }
    }
    return rows;
  }, [invQ.data, productsQ.data]);

  const productOptions: SelectOption[] = catalog.map((c) => ({
    value: c.variantId,
    label: c.label,
    description: `Stock ${c.stockOnHand} · ₹${c.rate}`,
  }));

  const warehouses = whQ.data?.warehouses ?? [];
  const warehouseOptions: SelectOption[] = warehouses.map((w: { id: string; name: string }) => ({
    value: w.id,
    label: w.name,
  }));

  return {
    customers,
    customerOptions,
    catalog,
    productOptions,
    warehouseOptions,
    isLoading: partnersQ.isLoading || invQ.isLoading || productsQ.isLoading,
  };
}
