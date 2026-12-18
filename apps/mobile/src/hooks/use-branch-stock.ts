import { useCallback, useEffect, useState } from 'react';
import { manufacturingApi } from '../lib/api';
import { imageSourceUri } from '../lib/media-url';
import { unwrapData } from '../lib/unwrap';
import type { BranchStockItem, BranchStockSummary } from '../screens/manufacturing/stock/stock-types';
import type { MfgGstTreatment } from '../lib/mfg-gst-treatment';
import { parseOutletLotsFromApi } from '../lib/parse-outlet-lots';

type ApiStockRow = Record<string, unknown> & {
  fifoLot?: {
    lotNo?: string;
    expiryDate?: string;
    batchNo?: string;
    productionBatchId?: string | null;
  } | null;
};

function mapStockRow(row: ApiStockRow, threshold: number): BranchStockItem {
  const fifo = row.fifoLot as ApiStockRow['fifoLot'];
  const qty = Number(row.quantity ?? 0);
  const mrp = row.mrp != null ? Number(row.mrp) : null;
  const sellingPrice = row.sellingPrice != null ? Number(row.sellingPrice) : null;
  let discountPercent = row.discountPercent != null ? Number(row.discountPercent) : null;
  if (discountPercent == null && mrp != null && sellingPrice != null && mrp > 0 && sellingPrice < mrp) {
    discountPercent = Math.round(((mrp - sellingPrice) / mrp) * 1000) / 10;
  }
  return {
    variantId: String(row.variantId),
    productId: row.productId ? String(row.productId) : undefined,
    productName: String(row.productName ?? 'Product'),
    variantName: row.variantName ? String(row.variantName) : undefined,
    sku: row.sku ? String(row.sku) : undefined,
    brandName: row.brandName ? String(row.brandName) : undefined,
    quantity: qty,
    outletQuantity: row.outletQuantity != null ? Number(row.outletQuantity) : qty,
    factoryQuantity: row.factoryQuantity != null ? Number(row.factoryQuantity) : undefined,
    uom: row.uom ? String(row.uom) : undefined,
    lowStock:
      Boolean(row.lowStock) ||
      (row.outletQuantity != null ? Number(row.outletQuantity) : qty) < threshold,
    imageUrl: imageSourceUri(
      row.imageUrl ? String(row.imageUrl) : undefined,
      row.variantImageUrl ? String(row.variantImageUrl) : undefined,
      row.productImageUrl ? String(row.productImageUrl) : undefined,
    ),
    mrp,
    sellingPrice,
    discountPercent,
    lotNo: row.lotNo
      ? String(row.lotNo)
      : fifo?.lotNo
        ? String(fifo.lotNo)
        : null,
    outletLots: parseOutletLotsFromApi(row.outletLots, {
      counterQty: row.outletQuantity != null ? Number(row.outletQuantity) : qty,
      fifoLot: fifo
        ? {
            productionBatchId: fifo.productionBatchId ?? null,
            batchNo: fifo.batchNo ?? null,
            lotNo: fifo.lotNo ?? null,
            expiryDate: fifo.expiryDate ?? null,
          }
        : null,
      lotNo: row.lotNo ? String(row.lotNo) : null,
      batchNo: row.batchNo ? String(row.batchNo) : null,
      expiryDate: row.expiryDate ? String(row.expiryDate) : null,
    }),
    batchNo: row.batchNo ? String(row.batchNo) : fifo?.batchNo ? String(fifo.batchNo) : null,
    expiryDate: row.expiryDate
      ? String(row.expiryDate)
      : fifo?.expiryDate
        ? String(fifo.expiryDate)
        : null,
    productKind: row.productKind ? String(row.productKind) : undefined,
    gstPercent: row.gstPercent != null ? Number(row.gstPercent) : undefined,
  };
}

export function useBranchStock(branchId: string | undefined) {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<BranchStockItem[]>([]);
  const [summary, setSummary] = useState<BranchStockSummary>({
    skuCount: 0,
    totalQuantity: 0,
    lowSkuCount: 0,
    lowStockThreshold: 10,
  });
  const [error, setError] = useState<string | null>(null);
  const [transferHint, setTransferHint] = useState<string | null>(null);
  const [catalogHint, setCatalogHint] = useState<string | null>(null);
  const [saleGstTreatment, setSaleGstTreatment] = useState<MfgGstTreatment | null>(null);

  const load = useCallback(async () => {
    if (!branchId) {
      setItems([]);
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await manufacturingApi.branchStock(branchId);
      const data = unwrapData<{
        items?: ApiStockRow[];
        summary?: Record<string, number>;
        lowStockThreshold?: number;
        transferHint?: string | null;
        catalogHint?: string | null;
        saleGstTreatment?: MfgGstTreatment;
      }>(res.data);
      const treatment = data.saleGstTreatment;
      setSaleGstTreatment(
        treatment === 'INCLUSIVE' || treatment === 'EXCLUSIVE' ? treatment : null,
      );
      setTransferHint(data.transferHint ? String(data.transferHint) : null);
      setCatalogHint(data.catalogHint ? String(data.catalogHint) : null);
      const threshold = Number(data.lowStockThreshold ?? 10);
      const mapped = (data.items ?? []).map((r) => mapStockRow(r, threshold));
      mapped.sort((a, b) => {
        if (a.lowStock !== b.lowStock) return a.lowStock ? -1 : 1;
        const aq = a.outletQuantity ?? a.quantity;
        const bq = b.outletQuantity ?? b.quantity;
        return bq - aq;
      });
      setItems(mapped);
      setSummary({
        skuCount: Number(data.summary?.skuCount ?? mapped.length),
        totalQuantity: Number(data.summary?.totalQuantity ?? data.summary?.totalQty ?? 0),
        outletTotalQuantity: Number(
          data.summary?.outletTotalQuantity ?? data.summary?.totalQuantity ?? data.summary?.totalQty ?? 0,
        ),
        factoryTotalQuantity: data.summary?.factoryTotalQuantity != null
          ? Number(data.summary.factoryTotalQuantity)
          : undefined,
        lowSkuCount: Number(data.summary?.lowSkuCount ?? mapped.filter((i) => i.lowStock).length),
        lowStockThreshold: threshold,
      });
    } catch (e) {
      setItems([]);
      setSaleGstTreatment(null);
      setTransferHint(null);
      setCatalogHint(null);
      setError(e instanceof Error ? e.message : 'Could not load stock');
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    void load();
  }, [load]);

  return { items, summary, loading, error, transferHint, catalogHint, saleGstTreatment, reload: load };
}
