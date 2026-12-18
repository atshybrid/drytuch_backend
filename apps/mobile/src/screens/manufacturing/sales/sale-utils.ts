import { resolvePublicUrl } from '../../../lib/media-url';
import { parseOutletLotsFromApi } from '../../../lib/parse-outlet-lots';
import { formatLotExpirySubtitle as formatLotExpirySubtitleShared } from '../../../lib/stock-lot-labels';
import type { BranchStockItem } from '../stock/stock-types';
import type { MfgGstTreatment } from '../../../lib/mfg-gst-treatment';
import type { CartLine, CatalogProduct } from './sale-types';

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function formatLotExpirySubtitle(
  batchOrLotNo?: string | null,
  expiryDate?: string | null,
  qty?: number,
) {
  return formatLotExpirySubtitleShared(batchOrLotNo, expiryDate, qty);
}

function productImageUrl(...candidates: Array<string | null | undefined>): string | undefined {
  for (const c of candidates) {
    const resolved = resolvePublicUrl(c);
    if (resolved) return resolved;
  }
  return undefined;
}

export function lineGross(line: CartLine) {
  return round2(line.qty * line.rate);
}

/** Taxable value (ex-GST) per line */
export function lineSubtotal(line: CartLine, gstTreatment: MfgGstTreatment = 'INCLUSIVE') {
  const gross = lineGross(line);
  if (gstTreatment === 'INCLUSIVE' && line.gst > 0) {
    return round2(gross / (1 + line.gst / 100));
  }
  return gross;
}

export function lineTax(line: CartLine, gstTreatment: MfgGstTreatment = 'INCLUSIVE') {
  const gross = lineGross(line);
  if (gstTreatment === 'INCLUSIVE' && line.gst > 0) {
    return round2(gross - lineSubtotal(line, gstTreatment));
  }
  return round2(lineSubtotal(line, gstTreatment) * (line.gst / 100));
}

export function lineTotal(line: CartLine, gstTreatment: MfgGstTreatment = 'INCLUSIVE') {
  if (gstTreatment === 'INCLUSIVE') return lineGross(line);
  return round2(lineSubtotal(line, gstTreatment) + lineTax(line, gstTreatment));
}

export function cartTotals(
  lines: CartLine[],
  discount: number | { mode: 'percent'; value: number } | { mode: 'amount'; value: number } = 0,
  gstTreatment: MfgGstTreatment = 'INCLUSIVE',
) {
  const subtotal = lines.reduce((s, l) => s + lineSubtotal(l, gstTreatment), 0);
  const tax = lines.reduce((s, l) => s + lineTax(l, gstTreatment), 0);
  const gross = gstTreatment === 'INCLUSIVE' ? subtotal + tax : subtotal + tax;
  let discountAmt = 0;
  if (typeof discount === 'number') {
    discountAmt = gross * (Math.max(0, Math.min(100, discount)) / 100);
  } else if (discount.mode === 'percent') {
    discountAmt = gross * (Math.max(0, Math.min(100, discount.value)) / 100);
  } else {
    discountAmt = Math.min(gross, Math.max(0, discount.value));
  }
  return {
    subtotal: round2(subtotal),
    tax: round2(tax),
    gross: round2(gross),
    discount: round2(discountAmt),
    grandTotal: Math.max(0, round2(gross - discountAmt)),
    itemCount: lines.reduce((s, l) => s + l.qty, 0),
    gstTreatment,
  };
}

/** Same branch stock rows as the Stock tab — keeps Sales catalog in sync. */
/** Van / field warehouse stock rows from manufacturingApi.warehouseStock */
export function catalogFromVanStock(items: Array<Record<string, unknown>>): CatalogProduct[] {
  return items.map((l) => {
    const rate =
      l.sellingPrice != null
        ? Number(l.sellingPrice)
        : l.mrp != null
          ? Number(l.mrp)
          : l.rate != null
            ? Number(l.rate)
            : 0;
    const mrpVal = l.mrp != null ? Number(l.mrp) : undefined;
    return {
      variantId: String(l.tenantProductVariantId ?? l.variantId),
      name: String(l.productName ?? l.name ?? 'Item'),
      productKind: String(l.productKind ?? 'FINISHED_GOOD'),
      rate,
      mrp: mrpVal != null && mrpVal > rate ? mrpVal : undefined,
      gst: l.gstPercent != null ? Number(l.gstPercent) : 18,
      stock: Number(l.quantityOnHand ?? l.quantity ?? l.qty ?? 0),
      sku: l.sku != null ? String(l.sku) : undefined,
      barcode: l.barcode != null ? String(l.barcode) : undefined,
    };
  });
}

export function catalogFromBranchStock(items: BranchStockItem[]): CatalogProduct[] {
  return items.map((item) => {
    const selling = item.sellingPrice != null ? Number(item.sellingPrice) : null;
    const mrpVal = item.mrp != null ? Number(item.mrp) : null;
    const rate = selling ?? mrpVal ?? 0;
    return {
      variantId: item.variantId,
      name: `${item.productName}${item.variantName ? ` — ${item.variantName}` : ''}`,
      productKind: item.productKind ?? 'GENERAL',
      rate,
      mrp: mrpVal != null && mrpVal > rate ? mrpVal : undefined,
      gst: item.gstPercent ?? 18,
      stock: item.outletQuantity ?? item.quantity,
      factoryStock: item.factoryQuantity,
      imageUrl: productImageUrl(item.imageUrl),
      sku: item.sku,
      lotNo: item.lotNo ?? null,
      expiryDate: item.expiryDate ?? null,
      outletLots: item.outletLots,
    };
  });
}

/** Branch FG list — names/prices from products API, counter & factory qty from branch stock. */
export function catalogFromFgProducts(
  products: Array<Record<string, unknown>>,
  stockItems: BranchStockItem[] = [],
): import('./sale-types').CatalogProduct[] {
  const stockByVariant = new Map(stockItems.map((s) => [s.variantId, s]));
  const rows: import('./sale-types').CatalogProduct[] = [];

  for (const p of products) {
    const baseName = String(p.name ?? 'Product');
    const productKind = String(p.productKind ?? 'FINISHED_GOOD');
    const variants = (p.variants as Array<Record<string, unknown>>) ?? [];
    for (const v of variants) {
      const variantId = String(v.id ?? '');
      if (!variantId) continue;
      const stock = stockByVariant.get(variantId);
      const outletQty = stock
        ? Number(stock.outletQuantity ?? stock.quantity ?? 0)
        : Number(v.stockOnHand ?? v.stock ?? 0);
      const selling = stock?.sellingPrice ?? (v.sellingPrice != null ? Number(v.sellingPrice) : null);
      const mrpVal = stock?.mrp ?? (v.mrp != null ? Number(v.mrp) : null);
      const rate = selling ?? mrpVal ?? 0;
      const variantName = String(v.variantName ?? '');
      rows.push({
        variantId,
        name: variantName ? `${baseName} — ${variantName}` : baseName,
        productKind,
        rate,
        mrp: mrpVal != null && mrpVal > rate ? mrpVal : undefined,
        gst: Number(stock?.gstPercent ?? v.gstPercent ?? 18),
        stock: outletQty,
        factoryStock: stock?.factoryQuantity,
        imageUrl: productImageUrl(
          stock?.imageUrl,
          v.imageUrl ? String(v.imageUrl) : undefined,
          p.imageUrl ? String(p.imageUrl) : undefined,
        ),
        barcode: v.barcode ? String(v.barcode) : undefined,
        sku: stock?.sku ?? (v.sku ? String(v.sku) : undefined),
        lotNo: stock?.lotNo ?? null,
        expiryDate: stock?.expiryDate ?? null,
        outletLots: stock?.outletLots,
      });
    }
  }

  return rows;
}

export function mergeCatalog(
  stockItems: Array<Record<string, unknown>>,
  products: Array<Record<string, unknown>>,
): import('./sale-types').CatalogProduct[] {
  const barcodeByVariant = new Map<string, { barcode?: string; imageUrl?: string; sku?: string }>();
  for (const p of products) {
    const variants = (p.variants as Array<Record<string, unknown>>) ?? [];
    for (const v of variants) {
      const id = String(v.id ?? '');
      if (!id) continue;
      barcodeByVariant.set(id, {
        barcode: v.barcode ? String(v.barcode) : undefined,
        imageUrl: (v.imageUrl ?? p.imageUrl) ? String(v.imageUrl ?? p.imageUrl) : undefined,
        sku: v.sku ? String(v.sku) : undefined,
      });
    }
  }

  const mapped = stockItems.map((item) => {
    const variantId = String(item.variantId);
    const extra = barcodeByVariant.get(variantId);
    const imageUrl = productImageUrl(
      item.imageUrl ? String(item.imageUrl) : undefined,
      item.productImageUrl ? String(item.productImageUrl) : undefined,
      item.variantImageUrl ? String(item.variantImageUrl) : undefined,
      extra?.imageUrl,
    );
    const sellingPrice = item.sellingPrice != null ? Number(item.sellingPrice) : null;
    const mrp = item.mrp != null ? Number(item.mrp) : null;
    const rate = sellingPrice ?? mrp ?? Number(item.unitCost ?? 0);
    const outletQty = Number(item.outletQuantity ?? item.quantity ?? 0);
    const fifo = item.fifoLot as
      | {
          productionBatchId?: string | null;
          batchNo?: string | null;
          lotNo?: string | null;
          expiryDate?: string | null;
        }
      | null
      | undefined;
    const lotNo =
      item.lotNo != null
        ? String(item.lotNo)
        : fifo?.lotNo
          ? String(fifo.lotNo)
          : null;
    const expiryDate =
      item.expiryDate != null
        ? String(item.expiryDate)
        : fifo?.expiryDate
          ? String(fifo.expiryDate)
          : null;
    return {
      variantId,
      name: `${item.productName}${item.variantName ? ` — ${item.variantName}` : ''}`,
      productKind: String(item.productKind ?? 'GENERAL'),
      rate,
      mrp: mrp != null && mrp > rate ? mrp : undefined,
      gst: Number(item.gstPercent ?? 18),
      stock: outletQty,
      factoryStock: item.factoryQuantity != null ? Number(item.factoryQuantity) : undefined,
      imageUrl,
      barcode: extra?.barcode,
      sku: extra?.sku ?? (item.sku ? String(item.sku) : undefined),
      lotNo,
      expiryDate,
      outletLots: parseOutletLotsFromApi(item.outletLots, {
        counterQty: outletQty,
        fifoLot: fifo ?? null,
        lotNo: item.lotNo != null ? String(item.lotNo) : null,
        batchNo: item.batchNo != null ? String(item.batchNo) : null,
        expiryDate: expiryDate,
      }),
    };
  });
  if (mapped.length) return mapped;
  return catalogFromFgProducts(products);
}
