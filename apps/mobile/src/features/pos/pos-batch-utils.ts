import type { CatalogProduct, OutletLotOption } from '../../screens/manufacturing/sales/sale-types';
import { resolveLotCode } from '../../lib/stock-lot-labels';
import type { Item } from './store';

/** Picker row — links API lot to hydrated POS cart line id */
export type PosPickerLot = OutletLotOption & { posItemId?: number };

function normBatchLabel(s: string | undefined): string {
  return (s ?? '').trim().toLowerCase().replace(/\s+/g, '');
}

export function outletLotsInStock(product: CatalogProduct | undefined): OutletLotOption[] {
  if (!product) return [];
  return (product.outletLots ?? []).filter(
    (l) => l.quantityRemaining > 0 && Boolean(l.productionBatchId),
  );
}

function lotsFromPosBatchLines(items: Item[], variantId: string): OutletLotOption[] {
  const batchLines = items.filter(
    (i) => i.variantId === variantId && i.catalogHidden && i.q > 0 && i.productionBatchId,
  );
  if (batchLines.length <= 1) return [];
  return batchLines.map((i) => ({
    productionBatchId: i.productionBatchId!,
    batchNo: (i.batchLabel ?? 'Batch').trim(),
    lotNo: i.batchLabel,
    quantityRemaining: i.q,
  }));
}

/** Batches for picker — catalog lots, else one POS row per hidden batch line. */
export function lotsForVariantSelection(
  variantId: string,
  items: Item[],
  catalog: CatalogProduct[],
): OutletLotOption[] {
  const fromCatalog = outletLotsInStock(catalogProductForVariant(catalog, variantId));
  if (fromCatalog.length > 1) return fromCatalog;

  const fromLines = lotsFromPosBatchLines(items, variantId);
  if (fromLines.length > 1) return fromLines;

  if (fromCatalog.length === 1) return fromCatalog;
  return fromLines;
}

export function variantBatchCount(
  catalog: CatalogProduct[],
  variantId: string,
  items: Item[] = [],
): number {
  const n = lotsForVariantSelection(variantId, items, catalog).length;
  if (n > 1) return n;
  const hidden = items.filter(
    (i) => i.variantId === variantId && i.catalogHidden && i.q > 0 && i.productionBatchId,
  ).length;
  return hidden > 1 ? hidden : n;
}

export function catalogProductForVariant(catalog: CatalogProduct[], variantId: string) {
  return catalog.find((p) => p.variantId === variantId);
}

export function shelfItems(items: Item[]): Item[] {
  return items.filter((i) => !i.catalogHidden);
}

export function cartLinesForVariant(
  items: Item[],
  cart: Record<number, number>,
  variantId: string,
): Array<{ item: Item; q: number }> {
  const batchLines = items.filter(
    (i) => i.variantId === variantId && i.catalogHidden && (cart[i.id] ?? 0) > 0,
  );
  if (batchLines.length) {
    return batchLines.map((item) => ({ item, q: cart[item.id] ?? 0 }));
  }
  const shelf = items.find((i) => i.variantId === variantId && !i.catalogHidden);
  if (shelf && (cart[shelf.id] ?? 0) > 0) return [{ item: shelf, q: cart[shelf.id] ?? 0 }];
  return [];
}

export function cartQtyForVariant(
  items: Item[],
  cart: Record<number, number>,
  variantId: string,
): number {
  return cartLinesForVariant(items, cart, variantId).reduce((s, l) => s + l.q, 0);
}

export function findPosLineForBatch(
  items: Item[],
  variantId: string,
  productionBatchId: string,
  batchLabel?: string,
): Item | undefined {
  const pid = String(productionBatchId);
  const hasHidden = items.some((x) => x.variantId === variantId && x.catalogHidden);
  const byId = items.find(
    (i) =>
      i.variantId === variantId &&
      i.productionBatchId != null &&
      String(i.productionBatchId) === pid &&
      (!hasHidden || i.catalogHidden),
  );
  if (byId) return byId;

  const key = (batchLabel ?? '').trim().toLowerCase();
  if (key) {
    const byLabel = items.find(
      (i) =>
        i.variantId === variantId &&
        i.catalogHidden &&
        (i.batchLabel ?? '').trim().toLowerCase() === key,
    );
    if (byLabel) return byLabel;
  }

  if (!hasHidden) {
    return items.find((i) => i.variantId === variantId && !i.catalogHidden);
  }
  return undefined;
}

export function resolvePosItemForLot(
  items: Item[],
  variantId: string,
  lot: PosPickerLot,
): Item | undefined {
  if (lot.posItemId != null) {
    const byCartId = items.find((i) => i.id === lot.posItemId);
    if (byCartId) return byCartId;
  }
  return findPosLineForBatch(
    items,
    variantId,
    lot.productionBatchId,
    resolveLotCode(lot.batchNo, lot.lotNo),
  );
}

export function enrichLotsWithPosItems(
  items: Item[],
  variantId: string,
  lots: OutletLotOption[],
): PosPickerLot[] {
  const hidden = items
    .filter((i) => i.variantId === variantId && i.catalogHidden && i.q > 0)
    .sort((a, b) => a.id - b.id);

  return lots.map((lot, index) => {
    let line = findPosLineForBatch(
      items,
      variantId,
      lot.productionBatchId,
      resolveLotCode(lot.batchNo, lot.lotNo),
    );
    if (!line) {
      const key = normBatchLabel(resolveLotCode(lot.batchNo, lot.lotNo));
      line = hidden.find((h) => normBatchLabel(h.batchLabel) === key);
    }
    if (!line && hidden.length === lots.length && index < hidden.length) {
      line = hidden[index];
    }
    return {
      ...lot,
      quantityRemaining: line ? line.q : lot.quantityRemaining,
      posItemId: line?.id,
    };
  });
}

export function stockCapForLot(items: Item[], variantId: string, lot: PosPickerLot): number {
  const line = resolvePosItemForLot(items, variantId, lot);
  if (line) return Math.max(0, Math.floor(line.q));
  return Math.max(0, Math.floor(lot.quantityRemaining));
}

export function hasMultipleBatches(
  variantId: string,
  items: Item[],
  catalog: CatalogProduct[],
): boolean {
  return lotsForVariantSelection(variantId, items, catalog).length > 1;
}
