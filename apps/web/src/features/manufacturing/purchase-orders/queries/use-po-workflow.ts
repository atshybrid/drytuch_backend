'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';

function usePoMutation(action: (id: string) => Promise<unknown>, successMessage: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: () => {
      toast.success(successMessage);
      qc.invalidateQueries({ queryKey: ['mfg-po'] });
      qc.invalidateQueries({ queryKey: ['mfg-dashboard'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Action failed'),
  });
}

export function useSubmitPurchaseOrder() {
  return usePoMutation(manufacturingApi.submitPurchaseOrder, 'Submitted for L1 approval');
}

export function useApprovePurchaseOrderL1() {
  return usePoMutation(manufacturingApi.approvePurchaseOrderL1, 'L1 approved — awaiting L2');
}

export function useApprovePurchaseOrderL2() {
  return usePoMutation(manufacturingApi.approvePurchaseOrderL2, 'PO fully approved — ready for receiving');
}
