import { formatFgBatchNoDisplay } from '@/features/manufacturing/fg-batch-label';

export type OutletLotOption = {
  productionBatchId: string;
  batchNo: string;
  /** Tank TL trace (optional subtitle). */
  lotNo?: string | null;
  expiryDate: string | null;
  quantityRemaining: number;
};

export type ReleasedBatchRow = {
  productionBatchId: string;
  batchNo: string;
  warehouseId?: string;
  lotNo?: string | null;
  expiryDate?: string | null;
  quantityRemaining: number;
};

export function parseReleasedBatches(
  rows: ReleasedBatchRow[] | undefined,
  warehouseId?: string,
): OutletLotOption[] {
  const list = (rows ?? [])
    .map((l) => ({
      productionBatchId: String(l.productionBatchId ?? '').trim(),
      batchNo: String(l.batchNo ?? '').trim(),
      lotNo: l.lotNo?.trim() || null,
      expiryDate: l.expiryDate != null ? String(l.expiryDate).slice(0, 10) : null,
      quantityRemaining: Number(l.quantityRemaining ?? 0),
    }))
    .filter((l) => l.productionBatchId && l.batchNo && l.quantityRemaining > 0)
    .filter((l) => {
      if (!warehouseId) return true;
      const wh = rows?.find((r) => r.productionBatchId === l.productionBatchId)?.warehouseId;
      return wh === warehouseId;
    });

  const merged = new Map<string, OutletLotOption>();
  for (const row of list) {
    const prev = merged.get(row.productionBatchId);
    if (!prev) merged.set(row.productionBatchId, { ...row });
    else prev.quantityRemaining += row.quantityRemaining;
  }
  return [...merged.values()];
}

export function parseOutletLots(item: Record<string, unknown>): OutletLotOption[] {
  if (!Array.isArray(item.outletLots)) return [];
  const parsed = (item.outletLots as Array<Record<string, unknown>>)
    .map((l) => {
      const productionBatchId = String(l.productionBatchId ?? '').trim();
      const batchNo = String(l.batchNo ?? l.lotNo ?? '').trim();
      const tankLot = l.lotNo != null && l.batchNo != null ? String(l.lotNo).trim() : null;
      return {
        productionBatchId,
        batchNo,
        lotNo: tankLot || (l.batchNo == null ? String(l.lotNo ?? '').trim() || null : String(l.lotNo ?? '').trim() || null),
        expiryDate: l.expiryDate != null ? String(l.expiryDate).slice(0, 10) : null,
        quantityRemaining: Number(l.quantityRemaining ?? 0),
      };
    })
    .filter((l) => l.productionBatchId && l.batchNo && l.quantityRemaining > 0);

  const merged = new Map<string, OutletLotOption>();
  for (const row of parsed) {
    const prev = merged.get(row.productionBatchId);
    if (!prev) merged.set(row.productionBatchId, { ...row });
    else prev.quantityRemaining += row.quantityRemaining;
  }
  return [...merged.values()];
}

export function branchSaleLineKey(variantId: string, productionBatchId?: string | null) {
  return `${variantId}:${productionBatchId ?? ''}`;
}

/** FG batch picker label (sales, stock transfer, branch requests). */
export function formatOutletLotLabel(lot: OutletLotOption) {
  const batch = formatFgBatchNoDisplay(lot.batchNo);
  const exp = lot.expiryDate
    ? new Date(lot.expiryDate).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '';
  const tank = lot.lotNo?.trim();
  const tankPart = tank && tank !== lot.batchNo ? ` · TL ${tank}` : '';
  return `Batch ${batch}${exp ? ` · Exp ${exp}` : ''} · ${lot.quantityRemaining} pcs${tankPart}`;
}

/** Value stored on bill / transfer line `lotNo` field (FG batch for print). */
export function outletLotDocumentNo(lot: OutletLotOption) {
  return lot.batchNo.trim();
}
