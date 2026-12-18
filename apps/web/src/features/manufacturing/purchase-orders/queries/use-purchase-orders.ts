'use client';

import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import type { PurchaseOrderRecord } from '../po-form.types';

export function usePurchaseOrders() {
  return useQuery({
    queryKey: ['mfg-po'],
    queryFn: async () => {
      const data = await manufacturingApi.purchaseOrders();
      return (data.purchaseOrders ?? []) as PurchaseOrderRecord[];
    },
    staleTime: 30_000,
  });
}
