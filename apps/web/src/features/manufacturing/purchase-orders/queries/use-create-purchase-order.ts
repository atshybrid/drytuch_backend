'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { poFormToApiBody } from '../po-form-schema';
import type { PoFormValues } from '../po-form.types';

export function useCreatePurchaseOrder(successHref = '/manufacturing/purchase-orders') {
  const qc = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: (values: PoFormValues) =>
      manufacturingApi.createPurchaseOrder(poFormToApiBody(values)),
    onSuccess: () => {
      toast.success('Purchase order saved — submit for approval from the PO list');
      qc.invalidateQueries({ queryKey: ['mfg-po'] });
      qc.invalidateQueries({ queryKey: ['mfg-dashboard'] });
      router.push(successHref);
    },
    onError: (e) => {
      const message = e instanceof ApiError ? e.message : 'Unable to save purchase order. Please try again.';
      toast.error(message);
    },
  });
}
