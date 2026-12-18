import { resolveInvoiceBatchNo } from '../batch-display';
import { barcodePayloadFromBillNo } from '../invoice-locale';
import type { PaperWidth, ThermalBillReceipt, ThermalPrintMeta } from '../types';
import type { InvoiceData, InvoiceLayoutOptions, InvoicePaperWidth, InvoicePayment } from './types';
import { DEFAULT_INVOICE_LAYOUT_OPTIONS } from './types';
import { buildInvoiceLayout, estimateInvoicePaperMm, invoiceOpsToPlainText } from './layout';
import { encodeInvoiceEscPos, escPosToBase64 } from './escpos-invoice';

function paperToInvoicePaper(w: PaperWidth): InvoicePaperWidth {
  return w === '80mm' ? 80 : 58;
}

function formatBillDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatExpiryShort(iso: string | null | undefined): string | undefined {
  if (!iso) return undefined;
  const d = new Date(String(iso).slice(0, 10));
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  return `${mm}/${yy}`;
}

function splitProductTitle(raw: string): { name: string; variation?: string } {
  const parts = raw.split(' — ').map((p) => p.trim()).filter(Boolean);
  if (parts.length > 1) {
    return { name: parts.slice(0, -1).join(' — '), variation: parts[parts.length - 1] };
  }
  const m = raw.match(/^(.+?)\s+\(([^)]+)\)\s*$/);
  if (m) return { name: m[1].trim(), variation: m[2].trim() };
  return { name: raw.trim() };
}

function mapPaymentMode(raw: string | null | undefined): InvoicePayment['mode'] {
  const u = (raw ?? 'Cash').toUpperCase();
  if (u.includes('UPI')) return 'UPI';
  if (u.includes('CARD') || u.includes('BANK')) return 'Card';
  if (u.includes('CREDIT')) return 'Credit';
  return 'Cash';
}

function paymentsFromBill(bill: ThermalBillReceipt): InvoicePayment[] {
  const mode = mapPaymentMode(bill.paymentMode);
  return [{ mode, amount: bill.grandTotal }];
}

export function invoiceDataFromThermalBill(
  meta: ThermalPrintMeta,
  bill: ThermalBillReceipt,
): InvoiceData {
  const branchName = meta.displayName || meta.businessName || 'Branch';
  const inclusive = (bill.gstTreatment ?? 'INCLUSIVE').toUpperCase() !== 'EXCLUSIVE';
  const items = bill.lines.map((l) => {
    const { name, variation } = splitProductTitle(l.productName);
    const batch = resolveInvoiceBatchNo(l.batchNo, l.lotNo);
    const qty = l.quantity;
    const lineTotal =
      l.lineTotal != null && l.lineTotal > 0 ? l.lineTotal : qty * l.rate;
    const unitPrice = qty > 0 ? Math.round((lineTotal / qty) * 100) / 100 : l.rate;
    const shelfRate = inclusive ? unitPrice : l.rate;
    const gross = inclusive ? lineTotal : qty * l.rate;
    const discount =
      !inclusive && gross > lineTotal + 0.001
        ? Math.round((gross - lineTotal) * 100) / 100
        : undefined;
    return {
      name,
      variation,
      qty,
      unit: 'pcs',
      mrp: shelfRate,
      discount,
      gstRate: l.gstPercent != null && l.gstPercent > 0 ? l.gstPercent : 5,
      batch,
      expiry: formatExpiryShort(l.expiryDate),
    };
  });

  const billDiscount =
    bill.couponDiscountAmount && bill.couponDiscountAmount > 0
      ? {
          label: (bill.couponDiscountLabel ?? 'Retail discount').trim(),
          amount: bill.couponDiscountAmount,
        }
      : undefined;

  return {
    invoiceNo: bill.billNo,
    barcodeValue: barcodePayloadFromBillNo(bill.billNo),
    dateTime: formatBillDateTime(bill.billDate),
    biller:
      bill.billerName?.trim() ||
      meta.billerName?.trim() ||
      'Counter',
    customer: bill.customerName ? { name: bill.customerName } : undefined,
    seller: {
      legalName: meta.legalEntityName?.trim() || undefined,
      branchName,
      address: meta.address?.trim() || '',
      phone: meta.phone?.trim() || undefined,
      gstin: meta.gstin?.trim() || undefined,
      fssai: meta.foodLicenseNo?.trim() || undefined,
    },
    items,
    payments: paymentsFromBill(bill),
    billDiscount,
    returnPolicy: bill.footerNote?.trim() || undefined,
  };
}

export function invoiceLayoutOptionsForPaper(
  paper: PaperWidth,
  patch?: Partial<InvoiceLayoutOptions>,
): InvoiceLayoutOptions {
  return {
    ...DEFAULT_INVOICE_LAYOUT_OPTIONS,
    paper: paperToInvoicePaper(paper),
    ...patch,
  };
}

export function buildInvoiceOpsFromBill(
  meta: ThermalPrintMeta,
  bill: ThermalBillReceipt,
  paper: PaperWidth,
  patch?: Partial<InvoiceLayoutOptions>,
) {
  const data = invoiceDataFromThermalBill(meta, bill);
  const options = invoiceLayoutOptionsForPaper(paper, patch);
  const ops = buildInvoiceLayout(data, options);
  return { data, options, ops };
}

export function buildThermalReceiptPlainTextFromInvoice(
  meta: ThermalPrintMeta,
  bill: ThermalBillReceipt,
  paper: PaperWidth,
): string {
  const { ops } = buildInvoiceOpsFromBill(meta, bill, paper);
  return invoiceOpsToPlainText(ops);
}

export function buildThermalReceiptEscPosFromInvoice(
  meta: ThermalPrintMeta,
  bill: ThermalBillReceipt,
  paper: PaperWidth,
  patch?: Partial<InvoiceLayoutOptions>,
): Uint8Array {
  const { ops, options } = buildInvoiceOpsFromBill(meta, bill, paper, patch);
  return encodeInvoiceEscPos(ops, options.paper);
}

export function buildThermalReceiptEscPosBase64(
  meta: ThermalPrintMeta,
  bill: ThermalBillReceipt,
  paper: PaperWidth,
): string {
  return escPosToBase64(buildThermalReceiptEscPosFromInvoice(meta, bill, paper));
}

export function estimateReceiptPaperMm(
  meta: ThermalPrintMeta,
  bill: ThermalBillReceipt,
  paper: PaperWidth,
): number {
  const { ops, options } = buildInvoiceOpsFromBill(meta, bill, paper);
  return estimateInvoicePaperMm(ops, options.paper);
}

export { encodeInvoiceEscPos, escPosToBase64, estimateInvoicePaperMm, invoiceOpsToPlainText };
