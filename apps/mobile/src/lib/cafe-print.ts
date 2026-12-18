import type { PaperWidth, ThermalBillReceipt, ThermalPrintMeta } from '@gumasta/thermal-print';

export type CafeCartLine = {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
};

export type CafeKotPrintRow = {
  kotNo: string;
  station: string;
  itemsJson: Array<{ name: string; qty: number; notes?: string }>;
};

function charsForWidth(width: PaperWidth) {
  return width === '58mm' ? 32 : 48;
}

function sanitize(text: string) {
  return text
    .replace(/₹/g, 'Rs.')
    .replace(/[^\x20-\x7E\n]/g, '')
    .slice(0, 200);
}

export function cafeMetaFromSettings(settings: Record<string, unknown>): ThermalPrintMeta {
  const name = String(settings.cafeName ?? 'Cafe');
  return {
    businessName: name,
    displayName: name,
    address: settings.address ? String(settings.address) : null,
    gstin: settings.gstin ? String(settings.gstin) : null,
    foodLicenseNo: settings.fssaiNo ? String(settings.fssaiNo) : null,
    phone: settings.phone ? String(settings.phone) : null,
  };
}

export function cafeBillFromSettle(
  bill: Record<string, unknown>,
  cart: CafeCartLine[],
  payMethod: string,
  tokenNo?: string | null,
): ThermalBillReceipt {
  const subtotal = Number(bill.subtotal ?? 0);
  const taxAmount = Number(bill.taxAmount ?? 0);
  const grandTotal = Number(bill.total ?? subtotal + taxAmount);
  const lines = cart.map((c) => ({
    productName: c.name,
    quantity: c.quantity,
    rate: c.price,
    lineTotal: Math.round(c.price * c.quantity * 100) / 100,
  }));
  const tokenLabel = tokenNo ? `Token ${tokenNo}` : 'Walk-in';
  return {
    billNo: String(bill.billNo ?? ''),
    billDate: new Date().toISOString(),
    customerName: tokenLabel,
    paymentMode: payMethod,
    subtotal,
    taxAmount,
    grandTotal,
    lines,
    footerNote: 'Thank you — visit again!',
  };
}

export function buildCafeKotPlainText(
  cafeName: string,
  kot: CafeKotPrintRow,
  tokenNo?: string | null,
  tableNo?: string | null,
  paperWidth: PaperWidth = '58mm',
): string {
  const width = charsForWidth(paperWidth);
  const center = (text: string) => {
    const safe = sanitize(text).slice(0, width);
    const pad = Math.max(0, Math.floor((width - safe.length) / 2));
    return ' '.repeat(pad) + safe;
  };
  const label = tokenNo
    ? `Token ${tokenNo}`
    : tableNo
      ? `Table ${tableNo}`
      : 'Counter';
  const time = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  const lines: string[] = [];
  lines.push(center(cafeName));
  lines.push(center('** KITCHEN ORDER **'));
  lines.push('-'.repeat(width));
  lines.push(`KOT ${kot.kotNo} · ${kot.station}`);
  lines.push(`${label} · ${time}`);
  lines.push('-'.repeat(width));
  for (const item of kot.itemsJson) {
    const qty = Number(item.qty ?? 0);
    const name = sanitize(item.name);
    lines.push(`${qty}x ${name}`.slice(0, width));
    if (item.notes?.trim()) {
      lines.push(`  > ${sanitize(item.notes)}`.slice(0, width));
    }
  }
  lines.push('-'.repeat(width));
  lines.push(center('Prepare'));
  lines.push('', '');
  return lines.join('\n');
}

export function parseCafeKots(rows: Array<Record<string, unknown>>): CafeKotPrintRow[] {
  return rows.map((k) => ({
    kotNo: String(k.kotNo ?? ''),
    station: String(k.station ?? 'KITCHEN'),
    itemsJson: (k.itemsJson as CafeKotPrintRow['itemsJson']) ?? [],
  }));
}
