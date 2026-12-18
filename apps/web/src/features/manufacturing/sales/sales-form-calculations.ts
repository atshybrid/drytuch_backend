import type { GstTreatment, SalesDraftLine } from './sales-form.types';

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function lineQty(line: SalesDraftLine) {
  return Number(line.qty) || 0;
}

export function lineGross(line: SalesDraftLine) {
  return round2(lineQty(line) * (Number(line.rate) || 0));
}

export function lineTaxable(line: SalesDraftLine, gstTreatment: GstTreatment) {
  const gross = lineGross(line);
  if (gstTreatment === 'INCLUSIVE' && line.gstPercent > 0) {
    return round2(gross / (1 + line.gstPercent / 100));
  }
  return gross;
}

export function lineGst(line: SalesDraftLine, gstTreatment: GstTreatment) {
  const gross = lineGross(line);
  if (gstTreatment === 'INCLUSIVE' && line.gstPercent > 0) {
    return round2(gross - lineTaxable(line, gstTreatment));
  }
  return round2((lineTaxable(line, gstTreatment) * line.gstPercent) / 100);
}

export function lineTotal(line: SalesDraftLine, gstTreatment: GstTreatment) {
  if (gstTreatment === 'INCLUSIVE') return lineGross(line);
  return round2(lineTaxable(line, gstTreatment) + lineGst(line, gstTreatment));
}

export function summarizeSale(lines: SalesDraftLine[], gstTreatment: GstTreatment) {
  const valid = lines.filter((l) => l.variantId && lineQty(l) > 0 && Number(l.rate) >= 0);
  const taxable = valid.reduce((s, l) => s + lineTaxable(l, gstTreatment), 0);
  const gst = valid.reduce((s, l) => s + lineGst(l, gstTreatment), 0);
  const grand = valid.reduce((s, l) => s + lineTotal(l, gstTreatment), 0);
  return { valid, taxable: round2(taxable), gst: round2(gst), grand: round2(grand) };
}

export function newSalesLine(): SalesDraftLine {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    variantId: '',
    productName: '',
    variantName: '',
    sku: '',
    hsnCode: '',
    gstPercent: 5,
    stockOnHand: 0,
    unitsPerCase: 12,
    billingUnit: 'PCS',
    qty: '',
    rate: '',
  };
}

export function salesLineFromCatalog(item: {
  variantId: string;
  productName: string;
  variantName: string;
  sku: string;
  hsnCode: string;
  gstPercent: number;
  stockOnHand: number;
  unitsPerCase: number;
  rate: number;
}, qty = '1'): SalesDraftLine {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    variantId: item.variantId,
    productName: item.productName,
    variantName: item.variantName,
    sku: item.sku,
    hsnCode: item.hsnCode,
    gstPercent: item.gstPercent,
    stockOnHand: item.stockOnHand,
    unitsPerCase: item.unitsPerCase,
    billingUnit: 'PCS',
    qty,
    rate: String(item.rate),
  };
}
