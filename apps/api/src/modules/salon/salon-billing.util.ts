/** Invoice WhatsApp message template + phone helpers for salon billing */

export const DEFAULT_WHATSAPP_INVOICE_TEMPLATE = `Hello {{clientName}}, thank you for visiting {{salonName}}!

Invoice: {{invoiceNo}}
Date: {{date}}
Total: ₹{{total}}
CGST: ₹{{cgst}} | SGST: ₹{{sgst}}

{{lines}}

Payment: {{paymentMethod}}`;

export type InvoiceTemplateData = {
  salonName: string;
  clientName: string;
  invoiceNo: string;
  date: string;
  total: string;
  cgst: string;
  sgst: string;
  igst: string;
  paymentMethod: string;
  lines: string;
};

export function renderInvoiceTemplate(
  template: string | null | undefined,
  data: InvoiceTemplateData,
): string {
  const tpl = template?.trim() || DEFAULT_WHATSAPP_INVOICE_TEMPLATE;
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const value = data[key as keyof InvoiceTemplateData];
    return value != null ? String(value) : '';
  });
}

export function formatInvoiceLinesForMessage(
  lines: Array<{
    description: string;
    quantity: number;
    lineTotal: number;
    gstPercent?: number;
  }>,
): string {
  return lines
    .map(
      (l, i) =>
        `${i + 1}. ${l.description} x${l.quantity} — ₹${Math.round(l.lineTotal).toLocaleString('en-IN')}${l.gstPercent != null ? ` (GST ${l.gstPercent}%)` : ''}`,
    )
    .join('\n');
}

/** Normalize Indian mobile to WhatsApp API `to` (country code, no +). */
export function normalizeWhatsAppPhone(mobile: string): string {
  const digits = mobile.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;

  const last10 = digits.length >= 10 ? digits.slice(-10) : digits;
  if (last10.length === 10) {
    // Legacy DB: country prefix stuffed in the 10-char field (e.g. seed 9182859932 → 91+828599932)
    if (last10.startsWith('91')) return `91${last10.slice(2)}`;
    // Standard 10-digit Indian mobile (6–9 …)
    if (/^[6-9]\d{9}$/.test(last10)) return `91${last10}`;
    return `91${last10}`;
  }
  return digits;
}

/** All WhatsApp IDs that may refer to the same handset (legacy 9182859932 DB vs Meta 919182859932). */
export function whatsappPhoneMatchIds(mobile: string): string[] {
  const digits = mobile.replace(/\D/g, '');
  const ids = new Set<string>();
  ids.add(normalizeWhatsAppPhone(mobile));
  ids.add(digits);

  const last10 = digits.length >= 10 ? digits.slice(-10) : digits;
  if (last10.length === 10) {
    ids.add(`91${last10}`);
    if (last10.startsWith('91')) {
      ids.add(`91${last10.slice(2)}`);
    }
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    ids.add(digits);
    const tail = digits.slice(2);
    if (tail.length === 10) ids.add(`91${tail}`);
  }
  return [...ids].filter(Boolean);
}

export function whatsappPhonesMatch(a: string, b: string): boolean {
  const aa = whatsappPhoneMatchIds(a);
  const bb = whatsappPhoneMatchIds(b);
  return aa.some((x) => bb.includes(x));
}

export function maskSecret(value: string | null | undefined, visible = 4): string | null {
  if (!value) return null;
  if (value.length <= visible) return '*'.repeat(value.length);
  return `${'*'.repeat(Math.max(4, value.length - visible))}${value.slice(-visible)}`;
}

export type BillPrintFormat = 'THERMAL' | 'A4' | 'A5';

export function isBillPrintFormat(v: string): v is BillPrintFormat {
  return v === 'THERMAL' || v === 'A4' || v === 'A5';
}
