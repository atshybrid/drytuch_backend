import { parseFgLabelBarcode } from '@gumasta/thermal-print';
import type { CatalogProduct, OutletLotOption } from './sale-types';

export function resolveSaleFromFgLabelScan(
  catalog: CatalogProduct[],
  scanned: string,
): { product: CatalogProduct; lot?: OutletLotOption } | null {
  const parsed = parseFgLabelBarcode(scanned);
  if (!parsed) return null;

  if (parsed.kind === 'batch') {
    for (const product of catalog) {
      const lot = product.outletLots?.find((l) => l.productionBatchId === parsed.productionBatchId);
      if (lot) return { product, lot };
    }
    return null;
  }

  if (parsed.kind === 'batchNo') {
    const key = parsed.batchNo.trim().toLowerCase();
    for (const product of catalog) {
      const lot = product.outletLots?.find((l) => {
        const batch = l.batchNo?.trim().toLowerCase() ?? '';
        const lotNo = l.lotNo?.trim().toLowerCase() ?? '';
        return batch === key || lotNo === key;
      });
      if (lot) return { product, lot };
      const fifoBatch = product.lotNo?.trim().toLowerCase();
      if (fifoBatch === key && product.stock > 0) return { product };
    }
    return null;
  }

  const product = catalog.find((p) => p.variantId === parsed.variantId);
  if (!product) return null;

  const key = parsed.batchNo.trim().toLowerCase();
  const lot = product.outletLots?.find((l) => {
    const batch = l.batchNo?.trim().toLowerCase() ?? '';
    const lotNo = l.lotNo?.trim().toLowerCase() ?? '';
    return batch === key || lotNo === key;
  });

  return { product, lot };
}
