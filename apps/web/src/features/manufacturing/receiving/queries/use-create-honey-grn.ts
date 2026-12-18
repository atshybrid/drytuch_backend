'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import type { HoneyCanDraft, ReceivingPurchaseOrder } from '../receiving.types';
import { effectiveNetKg, receivingErrorMessage } from '../receiving.utils';

export function useCreateHoneyGrn() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({
      po,
      receivedDate,
      cans,
    }: {
      po: ReceivingPurchaseOrder;
      receivedDate: string;
      cans: HoneyCanDraft[];
    }) =>
      manufacturingApi.createHoneyGrn({
        purchaseOrderId: po.id,
        supplierId: po.supplierId,
        supplierName: po.supplierName,
        warehouseId: po.warehouseId,
        receivedDate,
        cans: cans.map((c) => ({
          variantId: c.variantId,
          honeyTypeName: c.productName,
          grossWeightKg: c.grossWeightKg ? Number(c.grossWeightKg) : undefined,
          tareWeightKg: c.tareWeightKg ? Number(c.tareWeightKg) : undefined,
          netWeightKg: effectiveNetKg(c),
          ratePerKg: Number(c.ratePerKg),
        })),
      }),
    onSuccess: (data) => {
      const res = data as { grn?: { grnNo: string }; cans?: unknown[] };
      toast.success(`Honey GRN ${res.grn?.grnNo ?? ''} — moved to quarantine`);
      qc.invalidateQueries({ queryKey: ['mfg-grns'] });
      qc.invalidateQueries({ queryKey: ['mfg-po'] });
      qc.invalidateQueries({ queryKey: ['mfg-honey-cans'] });
      qc.invalidateQueries({ queryKey: ['mfg-dashboard'] });
    },
    onError: (e) => toast.error(receivingErrorMessage(e instanceof ApiError ? e : e)),
  });
}
