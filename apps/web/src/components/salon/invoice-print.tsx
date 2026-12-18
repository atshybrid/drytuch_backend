import { formatInr } from '@/lib/utils';

export type BillPrintFormat = 'THERMAL' | 'A4' | 'A5';

export type SalonInvoicePrintData = {
  invoiceNo: string;
  createdAt: string;
  status: string;
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  total: number;
  paymentMethod?: string | null;
  client?: { name?: string; mobile?: string };
  lines?: Array<{
    description: string;
    sacCode?: string | null;
    quantity: number;
    unitPrice: number;
    gstPercent: number;
    taxable: number;
    cgst: number;
    sgst: number;
    lineTotal: number;
  }>;
};

export type SalonPrintMeta = {
  salonName: string;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  gstin?: string | null;
  phone?: string | null;
};

function esc(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildInvoiceHtml(
  invoice: SalonInvoicePrintData,
  salon: SalonPrintMeta,
  format: BillPrintFormat,
) {
  const date = new Date(invoice.createdAt).toLocaleString('en-IN');
  const lines = (invoice.lines ?? [])
    .map(
      (l) => `
      <tr>
        <td>${esc(l.description)}${l.sacCode ? `<br><small>SAC ${esc(l.sacCode)}</small>` : ''}</td>
        <td class="num">${l.quantity}</td>
        <td class="num">${formatInr(l.unitPrice)}</td>
        <td class="num">${l.gstPercent}%</td>
        <td class="num">${formatInr(l.lineTotal)}</td>
      </tr>`,
    )
    .join('');

  const isThermal = format === 'THERMAL';
  const pageSize =
    format === 'A5' ? '148mm 210mm' : format === 'A4' ? 'A4' : '80mm auto';
  const width = isThermal ? '72mm' : format === 'A5' ? '128mm' : '180mm';
  const fontSize = isThermal ? '11px' : '13px';
  const titleSize = isThermal ? '14px' : '22px';

  const address = [salon.address, salon.city, salon.state].filter(Boolean).join(', ');

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"/><title>${esc(invoice.invoiceNo)}</title>
<style>
  @page { size: ${pageSize}; margin: ${isThermal ? '4mm' : '12mm'}; }
  * { box-sizing: border-box; }
  body { font-family: ${isThermal ? 'ui-monospace, monospace' : 'system-ui, sans-serif'}; font-size: ${fontSize}; color: #111; margin: 0; padding: ${isThermal ? '4mm' : '0'}; }
  .wrap { width: ${width}; margin: 0 auto; }
  h1 { font-size: ${titleSize}; margin: 0 0 4px; color: #1F4D3A; }
  .muted { color: #555; font-size: ${isThermal ? '10px' : '12px'}; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  th, td { border-bottom: 1px dashed #ccc; padding: ${isThermal ? '3px 2px' : '6px 4px'}; text-align: left; vertical-align: top; }
  th { font-size: ${isThermal ? '9px' : '11px'}; text-transform: uppercase; letter-spacing: 0.04em; }
  .num { text-align: right; white-space: nowrap; }
  .totals { margin-top: 10px; }
  .totals div { display: flex; justify-content: space-between; padding: 2px 0; }
  .grand { font-weight: 700; font-size: ${isThermal ? '13px' : '16px'}; border-top: 2px solid #1F4D3A; margin-top: 6px; padding-top: 6px; }
  .footer { margin-top: 14px; text-align: center; font-size: ${isThermal ? '9px' : '11px'}; color: #666; }
</style></head><body onload="window.print()">
<div class="wrap">
  <h1>${esc(salon.salonName)}</h1>
  ${address ? `<p class="muted">${esc(address)}</p>` : ''}
  ${salon.gstin ? `<p class="muted">GSTIN: ${esc(salon.gstin)}</p>` : ''}
  ${salon.phone ? `<p class="muted">Ph: ${esc(salon.phone)}</p>` : ''}
  <hr/>
  <p><strong>TAX INVOICE</strong><br/>${esc(invoice.invoiceNo)} · ${esc(date)}</p>
  <p class="muted">Bill to: ${esc(invoice.client?.name ?? '')} · ${esc(invoice.client?.mobile ?? '')}</p>
  <table>
    <thead><tr><th>Service</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">GST</th><th class="num">Amount</th></tr></thead>
    <tbody>${lines}</tbody>
  </table>
  <div class="totals">
    <div><span>Subtotal</span><span>${formatInr(invoice.subtotal)}</span></div>
    ${invoice.discountAmount > 0 ? `<div><span>Discount</span><span>-${formatInr(invoice.discountAmount)}</span></div>` : ''}
    <div><span>Taxable</span><span>${formatInr(invoice.taxableAmount)}</span></div>
    <div><span>CGST</span><span>${formatInr(invoice.cgstAmount)}</span></div>
    <div><span>SGST</span><span>${formatInr(invoice.sgstAmount)}</span></div>
    ${invoice.igstAmount > 0 ? `<div><span>IGST</span><span>${formatInr(invoice.igstAmount)}</span></div>` : ''}
    <div class="grand"><span>Total</span><span>${formatInr(invoice.total)}</span></div>
    <div><span>Payment</span><span>${esc(invoice.paymentMethod ?? '—')}</span></div>
  </div>
  <p class="footer">Thank you · ${esc(salon.salonName)}</p>
</div>
</body></html>`;
}

export function printSalonInvoice(
  invoice: SalonInvoicePrintData,
  salon: SalonPrintMeta,
  format: BillPrintFormat,
) {
  const html = buildInvoiceHtml(invoice, salon, format);
  const win = window.open('', '_blank', 'width=480,height=720');
  if (!win) {
    throw new Error('Pop-up blocked — allow pop-ups to print');
  }
  win.document.write(html);
  win.document.close();
}

export function formatLabel(fmt: BillPrintFormat) {
  if (fmt === 'THERMAL') return 'Thermal 80mm';
  if (fmt === 'A5') return 'A5';
  return 'A4';
}
