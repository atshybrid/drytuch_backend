import { resolveSaleFromFgLabelScan } from '../../screens/manufacturing/sales/fg-label-sale-scan';
import type { CatalogProduct } from '../../screens/manufacturing/sales/sale-types';
import type { Item } from './store';

export function normalizeBarcodeScan(raw: string): string {
  return raw.replace(/[\x00-\x1f\x7f]/g, '').trim();
}

function barcodeMatchesCode(barcode: string | undefined, code: string, lower: string): boolean {
  const bc = barcode?.trim();
  if (!bc) return false;
  const bLower = bc.toLowerCase();
  if (bc === code || bLower === lower) return true;
  if (/^\d+$/.test(code) && /^\d+$/.test(bc)) {
    const a = code.replace(/^0+/, '') || '0';
    const b = bc.replace(/^0+/, '') || '0';
    if (a === b) return true;
  }
  return bLower.includes(lower) || lower.includes(bLower);
}

function barcodeMatches(item: Item, code: string, lower: string): boolean {
  return barcodeMatchesCode(item.barcode, code, lower);
}

function skuMatchesText(sku: string | undefined, lower: string): boolean {
  const s = sku?.trim().toLowerCase() ?? '';
  if (!s) return false;
  return s === lower || s.includes(lower) || lower.includes(s);
}

function skuMatches(item: Item, lower: string): boolean {
  return skuMatchesText(item.searchSku ?? item.z, lower);
}

function catalogProductForScan(catalog: CatalogProduct[], code: string, lower: string): CatalogProduct | null {
  for (const p of catalog) {
    if (barcodeMatchesCode(p.barcode, code, lower)) return p;
    if (skuMatchesText(p.sku, lower)) return p;
  }
  return null;
}

export type ScanResolveResult = {
  variantId: string;
  /** When set, batch sheet can highlight this batch (still opens sheet if multi-batch). */
  preferredBatchId?: string;
  shelfItem?: Item;
};

/** Resolve scan → variant (FG label, item barcode/SKU, or catalog barcode/SKU). */
export function resolveVariantForScan(
  catalog: CatalogProduct[],
  items: Item[],
  scanned: string,
): ScanResolveResult | null {
  const code = normalizeBarcodeScan(scanned);
  if (!code) return null;
  const lower = code.toLowerCase();

  const fg = resolveSaleFromFgLabelScan(catalog, code);
  if (fg?.product) {
    return {
      variantId: fg.product.variantId,
      preferredBatchId: fg.lot?.productionBatchId,
    };
  }

  const hit = findPosItemForScan(catalog, items, code);
  if (hit && hit.q > 0) {
    return {
      variantId: hit.variantId,
      preferredBatchId: hit.catalogHidden ? hit.productionBatchId : undefined,
      shelfItem: hit,
    };
  }

  const product = catalogProductForScan(catalog, code, lower);
  if (product && product.stock > 0) {
    return { variantId: product.variantId };
  }

  return null;
}

/** Resolve a scan to a POS line (batch-aware when FG label encodes batch). */
export function findPosItemForScan(
  catalog: CatalogProduct[],
  items: Item[],
  scanned: string,
): Item | null {
  const code = normalizeBarcodeScan(scanned);
  if (!code) return null;
  const lower = code.toLowerCase();

  const fg = resolveSaleFromFgLabelScan(catalog, code);
  if (fg) {
    const batchId = fg.lot?.productionBatchId ?? undefined;
    if (batchId) {
      const batchHit = items.find(
        (i) => i.variantId === fg.product.variantId && i.productionBatchId === batchId,
      );
      if (batchHit) return batchHit;
    }
    const variantHits = items.filter((i) => i.variantId === fg.product.variantId);
    const shelf = variantHits.find((i) => !i.catalogHidden);
    const inStock = variantHits.find((i) => i.q > 0 && !i.catalogHidden) ?? variantHits.find((i) => i.q > 0);
    return shelf ?? inStock ?? variantHits[0] ?? null;
  }

  const exact = items.find(
    (i) => !i.catalogHidden && (barcodeMatches(i, code, lower) || skuMatches(i, lower)),
  );
  if (exact) return exact;

  const product = catalogProductForScan(catalog, code, lower);
  if (product) {
    return items.find((i) => i.variantId === product.variantId && !i.catalogHidden) ?? null;
  }

  return null;
}
