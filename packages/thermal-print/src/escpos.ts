import type { PaperWidth, ThermalBillLine, ThermalBillReceipt, ThermalPrintMeta } from './types';
import { resolveDisplayBatchNo } from './batch-display';
import { buildThermalReceiptPlainTextFromInvoice } from './invoice/invoice-bridge';
import { barcodePayloadFromBillNo, thankYouForBranchState } from './invoice-locale';

export { branchMetaFromRecord } from './invoice-header';
export { resolveDisplayBatchNo, isTankTraceLot } from './batch-display';
export { thankYouForBranchState, barcodePayloadFromBillNo } from './invoice-locale';

const ESC = 0x1b;
const GS = 0x1d;

function charsForWidth(width: PaperWidth) {
  return width === '58mm' ? 32 : 48;
}

function sanitize(text: string) {
  return text
    .replace(/₹/g, 'Rs.')
    .replace(/[^\x20-\x7E\n]/g, '')
    .slice(0, 200);
}

/** ESC/POS CODE128 (type 73) for invoice bill number scan at return desk. */
function escposCode128Barcode(data: string): Uint8Array | null {
  const safe = data.replace(/[^\x20-\x7E]/g, '').slice(0, 48);
  if (safe.length < 4) return null;
  const bytes = [...safe].map((ch) => ch.charCodeAt(0));
  return Uint8Array.from([ESC, 0x61, 1, GS, 0x68, 48, GS, 0x77, 2, GS, 0x6b, 73, bytes.length, ...bytes]);
}

function concatBytes(...parts: Uint8Array[]) {
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function cmdInit() {
  return Uint8Array.from([ESC, 0x40]);
}

function cmdAlign(mode: 0 | 1 | 2) {
  return Uint8Array.from([ESC, 0x61, mode]);
}

function cmdBold(on: boolean) {
  return Uint8Array.from([ESC, 0x45, on ? 1 : 0]);
}

function cmdFeed(lines = 3) {
  return Uint8Array.from([ESC, 0x64, Math.min(lines, 10)]);
}

function cmdCut() {
  return Uint8Array.from([GS, 0x56, 0x00]);
}

function textBytes(text: string) {
  const safe = sanitize(text);
  const bytes = new Uint8Array(safe.length + 1);
  for (let i = 0; i < safe.length; i++) bytes[i] = safe.charCodeAt(i);
  bytes[safe.length] = 0x0a;
  return bytes;
}

function divider(width: PaperWidth) {
  return textBytes('-'.repeat(charsForWidth(width)));
}

function centerLine(text: string, width: PaperWidth, bold = false) {
  const max = charsForWidth(width);
  const safe = sanitize(text).slice(0, max);
  const pad = Math.max(0, Math.floor((max - safe.length) / 2));
  const line = ' '.repeat(pad) + safe;
  return concatBytes(cmdAlign(1), cmdBold(bold), textBytes(line), cmdBold(false), cmdAlign(0));
}

function leftRight(left: string, right: string, width: PaperWidth) {
  const max = charsForWidth(width);
  const l = sanitize(left).slice(0, max - 8);
  const r = sanitize(right).slice(0, 8);
  const spaces = Math.max(1, max - l.length - r.length);
  return textBytes(l + ' '.repeat(spaces) + r);
}

function formatInr(n: number) {
  return `Rs.${Math.round(n).toLocaleString('en-IN')}`;
}

function formatExpiryDate(iso: string | null | undefined) {
  if (!iso) return '—';
  const d = new Date(String(iso).slice(0, 10));
  if (Number.isNaN(d.getTime())) return sanitize(String(iso).slice(0, 10));
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function batchNoForLine(line: ThermalBillLine): string {
  const batch = resolveDisplayBatchNo(line.batchNo, line.lotNo);
  return batch ? sanitize(batch) : '';
}

function batchExpiryLines(line: ThermalBillLine): string[] {
  const out: string[] = [];
  const batch = batchNoForLine(line);
  const exp = line.expiryDate ? formatExpiryDate(line.expiryDate) : '';
  if (batch) out.push(`  Batch no: ${batch}`);
  if (exp) out.push(`  Expiry: ${exp}`);
  return out;
}

function legalHeaderLines(meta: ThermalPrintMeta, center: (t: string) => string): string[] {
  const lines: string[] = [];
  if (meta.gstin?.trim()) lines.push(center(`GST No: ${sanitize(meta.gstin.trim())}`));
  if (meta.foodLicenseNo?.trim()) {
    lines.push(center(`FSSAI Lic No: ${sanitize(meta.foodLicenseNo.trim())}`));
  }
  return lines;
}

export function buildThermalReceiptEscPos(
  meta: ThermalPrintMeta,
  bill: ThermalBillReceipt,
  paperWidth: PaperWidth = '58mm',
): Uint8Array {
  const parts: Uint8Array[] = [cmdInit()];
  const name = meta.displayName || meta.businessName;
  parts.push(centerLine(name, paperWidth, true));
  if (meta.address) parts.push(centerLine(meta.address, paperWidth));
  if (meta.gstin?.trim()) parts.push(centerLine(`GST No: ${sanitize(meta.gstin.trim())}`, paperWidth));
  if (meta.foodLicenseNo?.trim()) {
    parts.push(centerLine(`FSSAI Lic No: ${sanitize(meta.foodLicenseNo.trim())}`, paperWidth));
  }
  if (meta.phone) parts.push(centerLine(`Ph: ${meta.phone}`, paperWidth));
  if (meta.branchCode?.trim()) {
    parts.push(centerLine(`Branch no: ${sanitize(meta.branchCode.trim())}`, paperWidth));
  }
  parts.push(divider(paperWidth));
  parts.push(centerLine('TAX INVOICE', paperWidth, true));
  const date = new Date(bill.billDate).toLocaleString('en-IN');
  parts.push(textBytes(`${bill.billNo} · ${date}`));
  parts.push(textBytes(`Customer: ${sanitize(bill.customerName ?? 'Walk-in')}`));
  parts.push(divider(paperWidth));

  for (const line of bill.lines) {
    const total = line.lineTotal ?? line.quantity * line.rate;
    const title = sanitize(line.productName).slice(0, charsForWidth(paperWidth) - 10);
    parts.push(textBytes(title));
    parts.push(
      leftRight(
        `  ${line.quantity} x ${formatInr(line.rate)}`,
        formatInr(total),
        paperWidth,
      ),
    );
    for (const bl of batchExpiryLines(line)) parts.push(textBytes(bl));
  }

  parts.push(divider(paperWidth));
  const cgst = bill.cgstAmount ?? bill.taxAmount / 2;
  const sgst = bill.sgstAmount ?? bill.taxAmount / 2;
  const igst = bill.igstAmount ?? 0;
  parts.push(leftRight('Taxable', formatInr(bill.subtotal), paperWidth));
  if (igst > 0) {
    parts.push(leftRight('IGST', formatInr(igst), paperWidth));
  } else {
    parts.push(leftRight('CGST', formatInr(cgst), paperWidth));
    parts.push(leftRight('SGST', formatInr(sgst), paperWidth));
  }
  if (bill.couponDiscountAmount != null && bill.couponDiscountAmount > 0) {
    parts.push(
      leftRight(
        bill.couponDiscountLabel ?? 'Coupon discount',
        `-${formatInr(bill.couponDiscountAmount)}`,
        paperWidth,
      ),
    );
  }
  parts.push(leftRight('TOTAL', formatInr(bill.grandTotal), paperWidth));
  parts.push(leftRight('Payment', sanitize(bill.paymentMode ?? 'CASH'), paperWidth));
  parts.push(divider(paperWidth));
  const thanks = thankYouForBranchState(meta.state);
  parts.push(centerLine(thanks.primary, paperWidth));
  parts.push(centerLine(thanks.secondary, paperWidth));
  const barPayload = barcodePayloadFromBillNo(bill.billNo);
  const barEsc = escposCode128Barcode(barPayload);
  if (barEsc) parts.push(barEsc);
  parts.push(centerLine(barPayload, paperWidth));
  parts.push(centerLine('Powered by Gumasta', paperWidth));
  parts.push(cmdFeed(2), cmdCut());
  return concatBytes(...parts);
}

/** Base64 for native Bluetooth raw print modules */
export function escPosToBase64(data: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < data.length; i++) binary += String.fromCharCode(data[i]);
  if (typeof btoa !== 'undefined') return btoa(binary);
  // Node fallback
  return Buffer.from(data).toString('base64');
}

/** Footer printed after body (barcode + regional thank-you). */
export function thermalReceiptFooter(meta: ThermalPrintMeta, bill: ThermalBillReceipt) {
  const thanks = thankYouForBranchState(meta.state);
  return {
    thanks,
    barcode: barcodePayloadFromBillNo(bill.billNo),
    footerNote: bill.footerNote?.trim() || null,
  };
}

/** Plain-text receipt for native Bluetooth printText() modules (58mm / 80mm). */
export function buildThermalReceiptPlainText(
  meta: ThermalPrintMeta,
  bill: ThermalBillReceipt,
  paperWidth: PaperWidth = '58mm',
): string {
  return buildThermalReceiptPlainTextFromInvoice(meta, bill, paperWidth);
}

function paymentModeFromBill(bill: Record<string, unknown>): string | null {
  const payRows = ((bill.payments as Array<Record<string, unknown>>) ?? []).filter(
    (p) => Number(p.amount) > 0,
  );
  if (payRows.length > 1) {
    return payRows
      .map((p) => {
        const m = String(p.paymentMode ?? 'CASH').toUpperCase();
        const label = m === 'UPI' ? 'UPI' : m === 'BANK' ? 'Card' : 'Cash';
        return `${label} ${formatInr(Number(p.amount))}`;
      })
      .join(' + ');
  }
  if (payRows.length === 1) {
    const m = String(payRows[0].paymentMode ?? 'CASH').toUpperCase();
    const label = m === 'UPI' ? 'UPI' : m === 'BANK' ? 'Card' : 'Cash';
    return `${label} ${formatInr(Number(payRows[0].amount))}`;
  }
  const mode = bill.paymentMode ? String(bill.paymentMode) : 'CASH';
  if (mode.toUpperCase() === 'BANK') return 'Card';
  if (mode.toUpperCase() === 'SPLIT') return 'Split';
  return mode;
}

function retailCouponFromBill(bill: Record<string, unknown>): {
  amount: number;
  label: string | undefined;
} {
  const cashDiscountTotal = Number(bill.cashDiscountTotal ?? 0);
  const subtotal = Number(bill.subtotal ?? 0);
  const taxAmount = Number(bill.taxAmount ?? 0);
  const grandTotal = Number(bill.grandTotal ?? 0);
  const inferred = round2(Math.max(0, subtotal + taxAmount - grandTotal));
  const notes = (bill.notes != null ? String(bill.notes) : '').trim();

  const flatNote = notes.match(/Retail discount ₹([\d,.]+)\s*\(code\s+([^)]+)\)/i);
  if (flatNote) {
    const fromNote = Number(flatNote[1].replace(/,/g, ''));
    const amount = cashDiscountTotal > 0 ? cashDiscountTotal : fromNote > 0 ? fromNote : inferred;
    return {
      amount,
      label: `Coupon ${flatNote[2].trim()} (-Rs ${Math.round(amount)})`,
    };
  }

  const pctNote = notes.match(/Retail discount ([\d.]+)%\s*\(code\s+([^)]+)\)/i);
  if (pctNote) {
    const amount = cashDiscountTotal > 0 ? cashDiscountTotal : inferred;
    return {
      amount,
      label: `Coupon ${pctNote[2].trim()} (${pctNote[1]}%)`,
    };
  }

  if (cashDiscountTotal > 0) {
    return { amount: cashDiscountTotal, label: 'Retail discount' };
  }
  if (inferred > 0.009) {
    return { amount: inferred, label: 'Discount' };
  }
  return { amount: 0, label: undefined };
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function billFromApiResponse(bill: Record<string, unknown>): ThermalBillReceipt {
  const lines = ((bill.lines as Array<Record<string, unknown>>) ?? []).map((l) => ({
    productName: String(l.productName ?? ''),
    quantity: Number(l.quantity ?? 0),
    rate: Number(l.rate ?? 0),
    lineTotal:
      Number(l.lineTotal ?? 0) ||
      Number(l.taxableAmount ?? 0) + Number(l.taxAmount ?? 0) ||
      Number(l.quantity ?? 0) * Number(l.rate ?? 0),
    lotNo: l.lotNo != null ? String(l.lotNo) : null,
    batchNo:
      l.batchNo != null
        ? String(l.batchNo)
        : null,
    gstPercent: l.gstPercent != null ? Number(l.gstPercent) : undefined,
    expiryDate: l.expiryDate != null ? String(l.expiryDate) : null,
  }));
  const subtotal = Number(bill.subtotal ?? 0);
  const taxAmount = Number(bill.taxAmount ?? 0);
  const grandTotal = Number(bill.grandTotal ?? 0);
  const couponMeta = retailCouponFromBill(bill);
  const couponDiscountAmount = couponMeta.amount > 0 ? couponMeta.amount : undefined;
  return {
    billNo: String(bill.billNo ?? ''),
    billDate: String(bill.billDate ?? new Date().toISOString()),
    customerName: bill.customerName ? String(bill.customerName) : null,
    paymentMode: paymentModeFromBill(bill),
    billerName: bill.billerName != null ? String(bill.billerName) : null,
    gstTreatment: bill.gstTreatment != null ? String(bill.gstTreatment) : 'INCLUSIVE',
    subtotal,
    taxAmount,
    grandTotal,
    couponDiscountAmount,
    couponDiscountLabel: couponDiscountAmount ? couponMeta.label : undefined,
    cgstAmount: bill.cgstAmount != null ? Number(bill.cgstAmount) : undefined,
    sgstAmount: bill.sgstAmount != null ? Number(bill.sgstAmount) : undefined,
    igstAmount: bill.igstAmount != null ? Number(bill.igstAmount) : undefined,
    lines,
  };
}
