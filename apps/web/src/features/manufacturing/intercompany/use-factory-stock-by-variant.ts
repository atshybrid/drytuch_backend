'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';

export type FactoryHintBatch = {
  productionBatchId: string;
  batchNo: string;
  lotNo: string;
  expiryDate: string | null;
  quantityRemaining: number;
};

export function factoryStockTone(qty: number): 'ok' | 'low' | 'out' {
  if (qty <= 0) return 'out';
  if (qty < 24) return 'low';
  return 'ok';
}

/** Plant factory on-hand mapped to catalog variant ids (child SKU clones included). */
export function useFactoryStockByVariant(variantIds: string[], opts?: { enabled?: boolean }) {
  const unique = useMemo(
    () => [...new Set(variantIds.filter(Boolean))],
    [variantIds],
  );
  const enabled = opts?.enabled !== false && unique.length > 0;

  const q = useQuery({
    queryKey: ['mfg-factory-stock-hints', unique.join('|')],
    queryFn: () => manufacturingApi.tradeDepotDeskFactoryStockHints(unique),
    enabled,
    staleTime: 45_000,
  });

  const byVariantId = useMemo(() => {
    const map = new Map<string, number>();
    const hints = q.data?.hints ?? {};
    for (const [id, raw] of Object.entries(hints)) {
      map.set(id, Number(raw) || 0);
    }
    return map;
  }, [q.data?.hints]);

  const batchesByVariantId = useMemo(() => {
    const map = new Map<string, FactoryHintBatch[]>();
    const batches = q.data?.batches ?? {};
    for (const [id, rows] of Object.entries(batches)) {
      map.set(id, (rows as FactoryHintBatch[]) ?? []);
    }
    return map;
  }, [q.data?.batches]);

  return {
    byVariantId,
    batchesByVariantId,
    isLoading: q.isLoading,
    refetch: q.refetch,
  };
}