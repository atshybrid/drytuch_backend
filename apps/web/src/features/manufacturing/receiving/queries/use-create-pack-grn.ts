'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import type { PackReceiveLine, ReceivingPurchaseOrder } from '../receiving.types';
import { receivingErrorMessage } from '../receiving.utils';

export function useCreatePackGrn() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({
      po,
      receivedDate,
      lines,
    }: {
      po: ReceivingPurchaseOrder;
      receivedDate: string;
      lines: PackReceiveLine[];
    }) => {
      const active = lines.filter((l) => Number(l.receiveNow || l.acceptedQty) > 0);
      return manufacturingApi.createGrn({
        purchaseOrderId: po.id,
        supplierId: po.supplierId,
        supplierName: po.supplierName,
        warehouseId: po.warehouseId,
        receivedDate,
        lines: active.map((l) => {
          const accepted = Number(l.receiveNow || l.acceptedQty);
          return {
            tenantProductVariantId: l.tenantProductVariantId,
            productName: l.productName,
            declaredQty: accepted,
            acceptedQty: accepted,
            rejectedQty: Number(l.rejectedQty || 0),
            rate: Number(l.rate),
            supplierLotNo: l.supplierLotNo || undefined,
          };
        }),
      });
    },
    onSuccess: () => {
      toast.success('Packaging GRN created — post to quarantine when ready');
      qc.invalidateQueries({ queryKey: ['mfg-grns'] });
      qc.invalidateQueries({ queryKey: ['mfg-po'] });
      qc.invalidateQueries({ queryKey: ['mfg-lots-quarantine'] });
      qc.invalidateQueries({ queryKey: ['mfg-dashboard'] });
    },
    onError: (e) => toast.error(receivingErrorMessage(e instanceof ApiError ? e : e)),
  });
}
