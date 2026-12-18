import { formatInr } from '@/lib/utils';
import { resolveUploadMediaUrl } from '@/lib/api/config';

const THERMAL_PREVIEW_BAR = `
<div class="mfg-preview-bar" style="position:sticky;top:0;z-index:99999;display:flex;align-items:center;gap:10px;padding:10px 14px;background:#1c1917;color:#fafaf9;font-family:system-ui,sans-serif;font-size:14px;box-shadow:0 2px 8px rgba(0,0,0,.15)">
  <strong style="flex:1">80mm receipt preview</strong>
  <button type="button" onclick="window.print()" style="padding:8px 18px;border-radius:10px;border:none;background:#047857;color:#fff;font-weight:600;cursor:pointer">Print</button>
  <button type="button" onclick="window.close()" style="padding:8px 14px;border-radius:10px;border:1px solid #57534e;background:transparent;color:#fafaf9;cursor:pointer">Close</button>
</div>`;

const THERMAL_PREVIEW_SCREEN_CSS = `<style id="mfg-thermal-preview-screen">
@media screen {
  html, body { height: auto !important; min-height: 100% !important; margin: 0 !important; }
  body { background: #57534e !important; padding: 0 !important; }
  .thermal-preview-canvas {
    display: flex;
    justify-content: center;
    padding: 24px 16px 40px;
    min-height: calc(100vh - 52px);
  }
  .thermal-preview-canvas .wrap {
    background: #fff !important;
    box-shadow: 0 10px 40px rgba(0,0,0,.45), 0 0 0 1px rgba(0,0,0,.08) !important;
    padding: 4mm !important;
  }
}
@media print {
  .mfg-preview-bar { display: none !important; }
  .thermal-preview-canvas { display: block !important; padding: 0 !important; background: #fff !important; min-height: 0 !important; }
  .thermal-preview-canvas .wrap { box-shadow: none !important; }
}
</style>`;

export type BranchThermalPrintMeta = {
  name: string;
  displayName?: string;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  gstin?: string | null;
  foodLicenseNo?: string | null;
  logoUrl?: string | null;
  phone?: string | null;
};

export type BranchThermalBillLine = {
  productName: string;
  quantity: number;
  rate: number;
  taxableAmount?: number;
  taxAmount?: number;
  gstPercent?: number;
  lineTotal?: number;
  lotNo?: string | null;
  expiryDate?: string | null;
};

function formatExpiryEnIn(iso: string | null | undefined) {
  if (!iso) return '—';
  const d = new Date(String(iso).slice(0, 10));
  return Number.isNaN(d.getTime()) ? String(iso).slice(0, 10) : d.toLocaleDateString('en-IN');
}

export type BranchThermalBill = {
  billNo: string;
  billDate: string;
  customerName?: string | null;
  paymentMode?: string | null;
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  lines: BranchThermalBillLine[];
};

function esc(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildBranchThermalHtml(branch: BranchThermalPrintMeta, bill: BranchThermalBill) {
  const date = new Date(bill.billDate).toLocaleString('en-IN');
  const address = [branch.address, branch.city, branch.state, branch.pincode].filter(Boolean).join(', ');
  const cgst = bill.cgstAmount ?? bill.taxAmount / 2;
  const sgst = bill.sgstAmount ?? bill.taxAmount / 2;
  const igst = bill.igstAmount ?? 0;

  const lineRows = bill.lines
    .map((l) => {
      const total = l.lineTotal ?? l.quantity * l.rate + (l.taxAmount ?? 0);
      const lot = l.lotNo ? esc(String(l.lotNo)) : '—';
      const exp = esc(formatExpiryEnIn(l.expiryDate));
      const lotRow =
        l.lotNo || l.expiryDate
          ? `<div style="font-size:9px;color:#78716c;margin-top:2px">Lot ${lot} · Exp ${exp}</div>`
          : '';
      return `<tr>
        <td>${esc(l.productName)}${lotRow}</td>
        <td class="num">${l.quantity}</td>
        <td class="num">${formatInr(l.rate)}</td>
        <td class="num">${formatInr(total)}</td>
      </tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"/><title>${esc(bill.billNo)}</title>
<style>
  @page { size: 80mm auto; margin: 4mm; }
  * { box-sizing: border-box; }
  body { font-family: ui-monospace, monospace; font-size: 11px; color: #111; margin: 0; padding: 4mm; }
  .wrap { width: 72mm; margin: 0 auto; }
  .logo { max-width: 48mm; max-height: 18mm; display: block; margin: 0 auto 6px; object-fit: contain; }
  h1 { font-size: 14px; margin: 0 0 2px; text-align: center; color: #1F4D3A; }
  .sub { text-align: center; font-size: 10px; color: #444; margin: 0 0 4px; }
  .muted { color: #555; font-size: 10px; text-align: center; margin: 2px 0; }
  hr { border: none; border-top: 1px dashed #bbb; margin: 6px 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { border-bottom: 1px dashed #ccc; padding: 3px 2px; text-align: left; vertical-align: top; }
  th { font-size: 9px; text-transform: uppercase; }
  .num { text-align: right; white-space: nowrap; }
  .totals div { display: flex; justify-content: space-between; padding: 2px 0; }
  .grand { font-weight: 700; font-size: 13px; border-top: 2px solid #1F4D3A; margin-top: 4px; padding-top: 4px; }
  .footer { margin-top: 12px; text-align: center; font-size: 9px; color: #666; }
</style></head><body>
<div class="wrap">
  ${branch.logoUrl ? `<img class="logo" src="${esc(branch.logoUrl)}" alt=""/>` : ''}
  <h1>${esc(branch.name)}</h1>
  ${branch.displayName && branch.displayName !== branch.name ? `<p class="sub">${esc(branch.displayName)}</p>` : ''}
  ${address ? `<p class="muted">${esc(address)}</p>` : ''}
  ${branch.gstin ? `<p class="muted">GSTIN: ${esc(branch.gstin)}</p>` : ''}
  ${branch.foodLicenseNo ? `<p class="muted">FSSAI: ${esc(branch.foodLicenseNo)}</p>` : ''}
  ${branch.phone ? `<p class="muted">Ph: ${esc(branch.phone)}</p>` : ''}
  <hr/>
  <p><strong>TAX INVOICE</strong><br/>${esc(bill.billNo)} · ${esc(date)}</p>
  <p class="muted">Customer: ${esc(bill.customerName ?? 'Walk-in')}</p>
  <table>
    <thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amt</th></tr></thead>
    <tbody>${lineRows}</tbody>
  </table>
  <div class="totals">
    <div><span>Taxable</span><span>${formatInr(bill.subtotal)}</span></div>
    ${igst > 0 ? `<div><span>IGST</span><span>${formatInr(igst)}</span></div>` : `<div><span>CGST</span><span>${formatInr(cgst)}</span></div><div><span>SGST</span><span>${formatInr(sgst)}</span></div>`}
    <div class="grand"><span>Total</span><span>${formatInr(bill.grandTotal)}</span></div>
    <div><span>Payment</span><span>${esc(bill.paymentMode ?? '—')}</span></div>
  </div>
  <p class="footer">Thank you · ${esc(branch.name)}</p>
</div>
</body></html>`;
}

function absolutizeUploadUrls(html: string) {
  return html.replace(
    /(\s(?:src|href)=["'])(\/uploads\/[^"']+)(["'])/gi,
    (_, pre, path, post) => `${pre}${resolveUploadMediaUrl(path)}${post}`,
  );
}

function injectThermalPreviewToolbar(html: string) {
  if (html.includes('mfg-preview-bar')) return html;
  let out = absolutizeUploadUrls(html);
  if (out.includes('</head>')) {
    out = out.replace('</head>', `${THERMAL_PREVIEW_SCREEN_CSS}</head>`);
  } else {
    out = THERMAL_PREVIEW_SCREEN_CSS + out;
  }
  const bodyOpen = out.match(/<body[^>]*>/i);
  if (bodyOpen) {
    out = out.replace(bodyOpen[0], `${bodyOpen[0]}${THERMAL_PREVIEW_BAR}<div class="thermal-preview-canvas">`);
    out = out.replace(/<\/body>/i, '</div></body>');
  }
  return out;
}

/** Open synchronously from a click handler — avoids popup blockers. */
export function openBranchThermalPreviewWindow(title = '80mm receipt') {
  const w = window.open('', '_blank');
  if (!w) return null;
  w.document.write(
    `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${esc(title)}</title>
    <style>body{margin:0;background:#57534e;font-family:system-ui;color:#e7e5e4;display:flex;align-items:center;justify-content:center;min-height:100vh}</style>
    </head><body><p style="padding:24px">Loading receipt…</p></body></html>`,
  );
  w.document.close();
  return w;
}

export function writeBranchThermalPreview(
  win: Window | null,
  branch: BranchThermalPrintMeta,
  bill: BranchThermalBill,
): boolean {
  if (!win || win.closed) return false;
  try {
    const html = injectThermalPreviewToolbar(buildBranchThermalHtml(branch, bill));
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.document.title = bill.billNo || 'Branch receipt';
    win.focus();
    return true;
  } catch {
    return false;
  }
}

export function printBranchThermalInvoice(branch: BranchThermalPrintMeta, bill: BranchThermalBill) {
  const win = openBranchThermalPreviewWindow(bill.billNo || 'Branch receipt');
  if (!win) return false;
  return writeBranchThermalPreview(win, branch, bill);
}

export function branchMetaFromRecord(branch: Record<string, unknown>): BranchThermalPrintMeta {
  const profile = (branch.branchProfile ?? {}) as Record<string, unknown>;
  const wh = (branch.warehouse ?? {}) as Record<string, unknown>;
  const name = String(profile.invoiceName || profile.displayName || branch.name || 'Branch');
  const address =
    String(profile.invoiceAddress || branch.address || '') ||
    [branch.city, branch.state].filter(Boolean).join(', ');
  return {
    name,
    displayName: profile.displayName ? String(profile.displayName) : undefined,
    address,
    city: String(profile.invoiceCity || branch.city || ''),
    state: String(profile.invoiceState || branch.state || ''),
    pincode: profile.invoicePincode ? String(profile.invoicePincode) : undefined,
    gstin: profile.gstin ? String(profile.gstin) : wh.gstin ? String(wh.gstin) : null,
    foodLicenseNo: profile.foodLicenseNo ? String(profile.foodLicenseNo) : null,
    logoUrl: profile.logoUrl ? String(profile.logoUrl) : null,
    phone: branch.contactPhone ? String(branch.contactPhone) : null,
  };
}

export function billFromSupplyResponse(bill: Record<string, unknown>): BranchThermalBill {
  const lines = ((bill.lines as Array<Record<string, unknown>>) ?? []).map((l) => ({
    productName: String(l.productName ?? ''),
    quantity: Number(l.quantity ?? 0),
    rate: Number(l.rate ?? 0),
    taxableAmount: Number(l.taxableAmount ?? 0),
    taxAmount: Number(l.taxAmount ?? 0),
    gstPercent: Number(l.gstPercent ?? 0),
    lineTotal: Number(l.lineTotal ?? l.taxableAmount ?? 0) + Number(l.taxAmount ?? 0),
    lotNo: l.lotNo != null ? String(l.lotNo) : null,
    expiryDate: l.expiryDate != null ? String(l.expiryDate) : null,
  }));
  return {
    billNo: String(bill.billNo ?? ''),
    billDate: String(bill.billDate ?? new Date().toISOString()),
    customerName: bill.customerName ? String(bill.customerName) : null,
    paymentMode: bill.paymentMode ? String(bill.paymentMode) : null,
    subtotal: Number(bill.subtotal ?? 0),
    taxAmount: Number(bill.taxAmount ?? 0),
    grandTotal: Number(bill.grandTotal ?? 0),
    lines,
  };
}
