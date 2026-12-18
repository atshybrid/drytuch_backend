'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import type { ReceivingPurchaseOrder } from '../receiving.types';
import { filterReceivablePos } from '../receiving.utils';
import { useGrns } from './use-grns';

export function useReceivingPos() {
  const grnsQ = useGrns();
  const poQ = useQuery({
    queryKey: ['mfg-po'],
    queryFn: async () => {
      const data = await manufacturingApi.purchaseOrders();
      return (data.purchaseOrders ?? []) as ReceivingPurchaseOrder[];
    },
    staleTime: 20_000,
  });

  const receivable = useMemo(() => {
    const orders = poQ.data ?? [];
    const grns = grnsQ.data ?? [];
    return filterReceivablePos(orders, grns);
  }, [poQ.data, grnsQ.data]);

  return {
    orders: poQ.data ?? [],
    receivable,
    grns: grnsQ.data ?? [],
    isLoading: poQ.isLoading || grnsQ.isLoading,
    isError: poQ.isError || grnsQ.isError,
    refetch: () => {
      poQ.refetch();
      grnsQ.refetch();
    },
  };
}

export function usePurchaseOrderForReceiving(poId?: string) {
  const { orders, grns, isLoading } = useReceivingPos();
  const po = orders.find((o) => o.id === poId) ?? null;
  return { po, grns, isLoading };
}
