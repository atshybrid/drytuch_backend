import type { BranchStockItem } from '../screens/manufacturing/stock/stock-types';
import type { OutletLotOption } from '../screens/manufacturing/sales/sale-types';
import { isTankTraceLot, resolveLotCode } from './stock-lot-labels';

type ApiLotRow = Record<string, unknown>;

export function parseOutletLotsFromApi(
  raw: unknown,
  opts?: {
    counterQty?: number;
    fifoLot?: {
      productionBatchId?: string | null;
      batchNo?: string | null;
      lotNo?: string | null;
      expiryDate?: string | null;
    } | null;
    lotNo?: string | null;
    batchNo?: string | null;
    expiryDate?: string | null;
  },
): OutletLotOption[] | undefined {
  const parsed: OutletLotOption[] = [];
  if (Array.isArray(raw)) {
    for (const l of raw as ApiLotRow[]) {
      const productionBatchId = String(l.productionBatchId ?? '').trim();
      const batchNoRaw = String(l.batchNo ?? '').trim();
      const lotNoRaw = String(l.lotNo ?? '').trim();
      const quantityRemaining = Number(l.quantityRemaining ?? 0);
      const displayBatch = resolveLotCode(batchNoRaw, lotNoRaw);
      if (!productionBatchId || quantityRemaining <= 0) continue;
      parsed.push({
        productionBatchId,
        batchNo: displayBatch,
        lotNo: lotNoRaw || (isTankTraceLot(batchNoRaw) ? batchNoRaw : ''),
        expiryDate: l.expiryDate != null ? String(l.expiryDate) : null,
        quantityRemaining,
      });
    }
  }

  const merged = new Map<string, OutletLotOption>();
  for (const lot of parsed) {
    const prev = merged.get(lot.productionBatchId);
    if (!prev) merged.set(lot.productionBatchId, { ...lot });
    else prev.quantityRemaining += lot.quantityRemaining;
  }
  let lots = merged.size ? [...merged.values()] : [];

  if (!lots.length && (opts?.counterQty ?? 0) > 0) {
    const fifo = opts?.fifoLot;
    const displayBatch = resolveLotCode(
      fifo?.batchNo ?? opts?.batchNo,
      fifo?.lotNo ?? opts?.lotNo,
    );
    const productionBatchId = fifo?.productionBatchId?.trim();
    if (productionBatchId && displayBatch) {
      const lotNoRaw = String(fifo?.lotNo ?? opts?.lotNo ?? '').trim();
      const batchNoRaw = String(fifo?.batchNo ?? opts?.batchNo ?? '').trim();
      lots = [
        {
          productionBatchId,
          batchNo: displayBatch,
          lotNo: lotNoRaw || (isTankTraceLot(batchNoRaw) ? batchNoRaw : displayBatch),
          expiryDate: fifo?.expiryDate ?? opts?.expiryDate ?? null,
          quantityRemaining: opts!.counterQty!,
        },
      ];
    }
  }

  const counter = opts?.counterQty;
  if (counter != null && counter >= 0 && lots.length) {
    const sum = lots.reduce((s, l) => s + l.quantityRemaining, 0);
    if (sum > counter + 0.0001) {
      let remaining = counter;
      const capped: OutletLotOption[] = [];
      for (const lot of lots) {
        if (remaining <= 0) break;
        const take = Math.min(remaining, lot.quantityRemaining);
        if (take <= 0) continue;
        capped.push({ ...lot, quantityRemaining: take });
        remaining -= take;
      }
      lots = capped;
    }
  }

  return lots.length ? lots : undefined;
}

export function outletLotsForBranchItem(item: BranchStockItem): OutletLotOption[] {
  return (
    parseOutletLotsFromApi(item.outletLots, {
      counterQty: item.outletQuantity ?? item.quantity,
      lotNo: item.lotNo,
      batchNo: item.batchNo,
      expiryDate: item.expiryDate,
    }) ?? []
  );
}
