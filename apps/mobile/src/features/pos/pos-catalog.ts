import { imageSourceUri } from '../../lib/media-url';
import { resolveLotCode } from '../../lib/stock-lot-labels';
import { splitPosCatalogDisplayName } from '../../lib/stock-display';
import type { CatalogProduct } from '../../screens/manufacturing/sales/sale-types';
import type { Item } from './store';

function hueFromString(s: string): number {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

function categoryLabel(kind: string): string {
  const k = kind.trim().toLowerCase();
  if (!k || k === 'fg' || k === 'finished') return 'Products';
  return kind.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** One shelf row per variant; hidden rows per batch for cart + API. */
export function catalogToPosItems(products: CatalogProduct[]): Item[] {
  const out: Item[] = [];
  let id = 1;
  for (const p of products) {
    const lots = (p.outletLots ?? []).filter((l) => l.quantityRemaining > 0);
    const { title, packLabel } = splitPosCatalogDisplayName(p.name);
    const searchSku = p.sku?.trim() || undefined;
    const imageUrl = imageSourceUri(p.imageUrl);
    const c = categoryLabel(p.productKind);
    const h = hueFromString(p.variantId);

    if (lots.length > 1) {
      const totalStock = lots.reduce((s, l) => s + Math.max(0, Math.floor(l.quantityRemaining)), 0);
      out.push({
        id: id++,
        variantId: p.variantId,
        n: title,
        packLabel,
        z: packLabel ?? 'PCS',
        searchSku,
        barcode: p.barcode?.trim() || undefined,
        p: p.rate,
        q: totalStock,
        c,
        h,
        imageUrl,
      });
      for (const lot of lots) {
        const batchLabel = resolveLotCode(lot.batchNo, lot.lotNo);
        out.push({
          id: id++,
          variantId: p.variantId,
          productionBatchId: lot.productionBatchId,
          catalogHidden: true,
          batchLabel: batchLabel || undefined,
          n: title,
          packLabel,
          z: packLabel ?? 'PCS',
          searchSku,
          barcode: p.barcode?.trim() || undefined,
          p: p.rate,
          q: Math.max(0, Math.floor(lot.quantityRemaining)),
          c,
          h,
          imageUrl,
        });
      }
      continue;
    }

    if (lots.length === 1) {
      const lot = lots[0];
      const batchLabel = resolveLotCode(lot.batchNo, lot.lotNo);
      out.push({
        id: id++,
        variantId: p.variantId,
        productionBatchId: lot.productionBatchId,
        batchLabel: batchLabel || undefined,
        n: title,
        packLabel,
        z: packLabel ?? 'PCS',
        searchSku,
        barcode: p.barcode?.trim() || undefined,
        p: p.rate,
        q: Math.max(0, Math.floor(lot.quantityRemaining)),
        c,
        h,
        imageUrl,
      });
      continue;
    }

    out.push({
      id: id++,
      variantId: p.variantId,
      n: title,
      packLabel,
      z: packLabel ?? 'PCS',
      searchSku,
      barcode: p.barcode?.trim() || undefined,
      p: p.rate,
      q: Math.max(0, Math.floor(p.stock)),
      c,
      h,
      imageUrl,
    });
  }
  return out;
}

export function posCategories(items: Item[]): string[] {
  const set = new Set(items.filter((i) => !i.catalogHidden).map((i) => i.c));
  return ['All', ...Array.from(set).sort()];
}
