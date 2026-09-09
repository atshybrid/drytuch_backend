export function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function istDateRange(from?: string, to?: string) {
  const now = new Date();
  const defaultFrom = new Date(now.getFullYear(), now.getMonth(), 1).toLocaleDateString(
    'en-CA',
    { timeZone: 'Asia/Kolkata' },
  );
  const f = from ?? defaultFrom;
  const t = to ?? now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const start = new Date(`${f}T00:00:00+05:30`);
  const end = new Date(`${t}T23:59:59.999+05:30`);
  return { from: f, to: t, start, end };
}

export function normalizeState(s: string | null | undefined) {
  return (s ?? '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/\s+/g, ' ')
    .trim();
}

/** First two digits of GSTIN → state code */
export function stateCodeFromGstin(gstin: string | null | undefined) {
  const g = (gstin ?? '').trim().toUpperCase();
  if (g.length < 2) return '';
  return g.slice(0, 2);
}

export const GST_STATE_CODE_NAMES: Record<string, string> = {
  '01': 'Jammu & Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra & Nagar Haveli and Daman & Diu',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman & Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
};

export function placeOfSupplyLabel(state: string | null | undefined, gstin?: string | null) {
  const code = stateCodeFromGstin(gstin);
  if (code && GST_STATE_CODE_NAMES[code]) {
    return `${code}-${GST_STATE_CODE_NAMES[code]}`;
  }
  const st = (state ?? '').trim();
  if (!st) return '';
  return st;
}

export function isInterState(
  sellerState: string | null | undefined,
  buyerState: string | null | undefined,
  sellerGstin?: string | null,
  buyerGstin?: string | null,
) {
  const sellerCode = stateCodeFromGstin(sellerGstin);
  const buyerCode = stateCodeFromGstin(buyerGstin);
  if (sellerCode && buyerCode) return sellerCode !== buyerCode;

  const s = normalizeState(sellerState);
  const b = normalizeState(buyerState);
  if (s && b) return s !== b;
  return false;
}

export function splitTaxAmount(
  taxAmount: number,
  interstate: boolean,
): { cgst: number; sgst: number; igst: number } {
  const tax = round2(taxAmount);
  if (tax <= 0) return { cgst: 0, sgst: 0, igst: 0 };
  if (interstate) return { cgst: 0, sgst: 0, igst: tax };
  const half = round2(tax / 2);
  return { cgst: half, sgst: round2(tax - half), igst: 0 };
}

export function csvEscape(value: string | number | null | undefined) {
  const s = value == null ? '' : String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function csvRow(cols: Array<string | number | null | undefined>) {
  return cols.map(csvEscape).join(',');
}

export type GstTaxTotals = {
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  totalTax: number;
  grandTotal: number;
};

export function emptyGstTotals(): GstTaxTotals {
  return {
    taxable: 0,
    cgst: 0,
    sgst: 0,
    igst: 0,
    cess: 0,
    totalTax: 0,
    grandTotal: 0,
  };
}

export function addGstTotals(acc: GstTaxTotals, row: Partial<GstTaxTotals>) {
  acc.taxable += row.taxable ?? 0;
  acc.cgst += row.cgst ?? 0;
  acc.sgst += row.sgst ?? 0;
  acc.igst += row.igst ?? 0;
  acc.cess += row.cess ?? 0;
  acc.totalTax += row.totalTax ?? (row.cgst ?? 0) + (row.sgst ?? 0) + (row.igst ?? 0);
  acc.grandTotal += row.grandTotal ?? 0;
}

export function finalizeGstTotals(acc: GstTaxTotals): GstTaxTotals {
  return {
    taxable: round2(acc.taxable),
    cgst: round2(acc.cgst),
    sgst: round2(acc.sgst),
    igst: round2(acc.igst),
    cess: round2(acc.cess),
    totalTax: round2(acc.totalTax),
    grandTotal: round2(acc.grandTotal),
  };
}

export type CsvFile = {
  contentType: string;
  filename: string;
  body: string;
};
