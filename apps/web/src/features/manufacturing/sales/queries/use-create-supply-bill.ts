'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { salesFormToApiBody } from '../sales-form-schema';
import type { SalesFormValues } from '../sales-form.types';

export function useCreateSupplyBill(successHref = '/manufacturing/sales') {
  const qc = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: (values: SalesFormValues) =>
      manufacturingApi.createSupplyBill(salesFormToApiBody(values)),
    onSuccess: () => {
      toast.success('Supply bill created');
      qc.invalidateQueries({ queryKey: ['mfg-sales-dash'] });
      qc.invalidateQueries({ queryKey: ['mfg-supply-bills'] });
      qc.invalidateQueries({ queryKey: ['mfg-inv-fg'] });
      router.push(successHref);
    },
    onError: (e) => {
      toast.error(e instanceof ApiError ? e.message : 'Sale failed');
    },
  });
}
