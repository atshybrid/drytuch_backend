import { ManufactureStockTransferDocType } from '@gumasta/database';
import type { MfgPrintBranding, PrintLayout } from './manufacturing-invoice-config.util';

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function inr(n: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(n);
}

function amountInWords(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return 'Zero Rupees Only';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (num: number) => {
    if (num < 20) return ones[num];
    return `${tens[Math.floor(num / 10)]}${num % 10 ? ` ${ones[num % 10]}` : ''}`.trim();
  };
  const three = (num: number) => {
    if (num < 100) return two(num);
    return `${ones[Math.floor(num / 100)]} Hundred${num % 100 ? ` ${two(num % 100)}` : ''}`.trim();
  };
  const rupees = Math.floor(n);
  const paise = Math.round((n - rupees) * 100);
  let words = '';
  const crore = Math.floor(rupees / 10000000);
  const lakh = Math.floor((rupees % 10000000) / 100000);
  const thousand = Math.floor((rupees % 100000) / 1000);
  const rest = rupees % 1000;
  if (crore) words += `${three(crore)} Crore `;
  if (lakh) words += `${three(lakh)} Lakh `;
  if (thousand) words += `${three(thousand)} Thousand `;
  if (rest) words += `${three(rest)} `;
  words = `${words.trim()} Rupees`;
  if (paise) words += ` and ${two(paise)} Paise`;
  return `${words} Only`;
}

function pageCss(layout: PrintLayout) {
  const compact = layout.startsWith('A5');
  const landscape = layout.endsWith('LANDSCAPE');
  const portrait = layout.startsWith('A5') ? '148mm 210mm' : '210mm 297mm';
  const landscapeSize = layout.startsWith('A5') ? '210mm 148mm' : '297mm 210mm';
  const pageSize = landscape ? landscapeSize : portrait;
  const pad = compact ? '6mm' : '10mm';
  const base = compact ? 8 : 10;
  return `
    @page { size: ${pageSize}; margin: ${pad}; }
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', system-ui, sans-serif; font-size: ${base}px; color: #1c1917; margin: 0; line-height: 1.35; }
    .doc { max-width: 100%; }
    .doc-frame { border: 2px solid #047857; border-radius: 2px; overflow: hidden; margin-bottom: 8px; }
    .doc-header { display: grid; grid-template-columns: 1fr auto; gap: 12px; padding: 10px 12px; align-items: start; }
    .doc-title-bar { text-align: center; background: #ecfdf5; border-top: 1px solid #6ee7b7; padding: 5px 8px; font-weight: 800; font-size: ${compact ? 10 : 12}px; letter-spacing: 0.1em; text-transform: uppercase; color: #065f46; }
    .brand h1 { margin: 0; font-size: ${compact ? 13 : 16}px; color: #065f46; }
    .brand .sub { font-size: ${base - 1}px; color: #57534e; }
    .logo { max-height: ${compact ? 40 : 52}px; max-width: 130px; object-fit: contain; margin-bottom: 4px; }
    .meta { text-align: right; font-size: ${base - 1}px; }
    .doc-badge { font-size: ${compact ? 9 : 11}px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; padding: 3px 8px; border-radius: 3px; display: inline-block; margin-bottom: 4px; }
    .badge-challan { background: #e0e7ff; color: #3730a3; border: 1px solid #a5b4fc; }
    .badge-invoice { background: #d1fae5; color: #065f46; border: 1px solid #6ee7b7; }
    .party-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 8px 0; }
    .party-box { border: 1px solid #d6d3d1; border-radius: 3px; padding: 7px 9px; font-size: ${base - 1}px; background: #fafaf9; min-height: 72px; }
    .party-label { font-size: ${base - 2}px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #57534e; margin-bottom: 3px; }
    .transport-box { border: 1px dashed #a8a29e; border-radius: 3px; padding: 6px 8px; font-size: ${base - 1}px; margin: 8px 0; background: #fff; }
    .transport-box h4 { margin: 0 0 4px; font-size: ${base - 2}px; text-transform: uppercase; color: #57534e; }
    table.items { width: 100%; border-collapse: collapse; margin: 0; }
    table.items th { background: #047857; color: #fff; border: 1px solid #065f46; padding: 4px 6px; font-size: ${base - 2}px; text-transform: uppercase; }
    table.items td { border: 1px solid #d6d3d1; padding: 4px 6px; font-size: ${base - 1}px; vertical-align: top; }
    table.items tbody tr:nth-child(even) td { background: #f5f5f4; }
    .totals-box { border: 1px solid #047857; border-radius: 3px; overflow: hidden; width: 100%; max-width: 240px; margin-left: auto; }
    .totals-box div { display: flex; justify-content: space-between; padding: 4px 8px; border-bottom: 1px solid #d6d3d1; font-size: ${base - 1}px; }
    .totals-box div:last-child { border-bottom: none; }
    .totals-box div.grand { background: #ecfdf5; font-weight: 800; color: #065f46; }
    .words { font-size: ${base - 1}px; padding: 6px 8px; background: #fafaf9; border: 1px solid #e7e5e4; border-radius: 3px; margin: 8px 0; }
    .legal { margin-top: 8px; padding: 6px 8px; background: #fffbeb; border: 1px solid #fcd34d; border-left: 4px solid #f59e0b; font-size: ${base - 2}px; }
    .sign-area { margin-top: 16px; text-align: right; }
    .sign-stamp-wrap { position: relative; display: inline-block; width: 150px; height: 100px; }
    .stamp-img { position: absolute; right: 4px; bottom: 22px; max-height: 72px; max-width: 100px; opacity: 0.88; }
    .sig-img { position: absolute; right: 20px; bottom: 32px; max-height: 38px; max-width: 80px; z-index: 2; }
    .sign-label { border-top: 1px solid #1c1917; padding-top: 4px; font-size: ${base - 2}px; text-align: center; }
    .footer { margin-top: 10px; padding-top: 5px; border-top: 1px solid #e7e5e4; font-size: ${base - 2}px; color: #78716c; text-align: center; }
    .gst-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: ${base - 1}px; margin: 6px 0; }
  `;
}

type WarehousePrint = {
  name: string;
  code: string;
  gstin?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  stateCode?: string | null;
  pincode?: string | null;
};

type TransferLinePrint = {
  productName?: string | null;
  variantName?: string | null;
  sku?: string | null;
  hsnCode?: string | null;
  lotNo?: string | null;
  expiryDate?: string | null;
  gstPercent: number;
  quantity: number;
  uom?: string | null;
  unitCost: number;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  lineTotal: number;
};

export type StockTransferPrintInput = {
  transferNo: string;
  transferDate: string;
  dispatchDate?: string | null;
  documentType: string;
  status: string;
  isInterState: boolean;
  sourceGstin?: string | null;
  destGstin?: string | null;
  sourceStateCode?: string | null;
  destStateCode?: string | null;
  placeOfSupply?: string | null;
  vehicleNo?: string | null;
  transporterName?: string | null;
  lrNo?: string | null;
  ewayBillNo?: string | null;
  notes?: string | null;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  grandTotal: number;
  fromWarehouse: WarehousePrint;
  toWarehouse: WarehousePrint;
  lines: TransferLinePrint[];
};

function sellerBlock(b: MfgPrintBranding) {
  const addr = [b.address, b.city, b.state, b.pincode].filter(Boolean).join(', ');
  const logo = b.logoUrl ? `<img class="logo" src="${esc(b.logoUrl)}" alt=""/>` : '';
  return `<div class="brand">
    ${logo}
    <h1>${esc(b.businessName)}</h1>
    ${b.legalName ? `<div class="sub">${esc(b.legalName)}</div>` : ''}
    ${addr ? `<div class="sub">${esc(addr)}</div>` : ''}
    <div class="sub"><strong>GSTIN:</strong> ${esc(b.gstin ?? '—')}</div>
  </div>`;
}

function warehouseBlock(label: string, wh: WarehousePrint, gstin?: string | null) {
  const addr = [wh.address, wh.city, wh.state, wh.pincode].filter(Boolean).join(', ');
  const g = gstin ?? wh.gstin;
  return `<div class="party-box">
    <div class="party-label">${esc(label)}</div>
    <strong>${esc(wh.name)}</strong> (${esc(wh.code)})<br/>
    ${addr ? `${esc(addr)}<br/>` : ''}
    ${g ? `<strong>GSTIN:</strong> ${esc(g)}` : ''}
    ${wh.stateCode ? ` &nbsp;·&nbsp; <strong>State:</strong> ${esc(wh.stateCode)}` : ''}
  </div>`;
}

function signBlock(b: MfgPrintBranding) {
  const stamp = b.stampUrl ? `<img class="stamp-img" src="${esc(b.stampUrl)}" alt=""/>` : '';
  const sig = b.signatureUrl ? `<img class="sig-img" src="${esc(b.signatureUrl)}" alt=""/>` : '';
  return `<div class="sign-area">
    <div class="sign-stamp-wrap">
      ${stamp}${sig}
      <div class="sign-label">For <strong>${esc(b.businessName)}</strong><br/>${esc(b.signatoryName ?? 'Authorized Signatory')}</div>
    </div>
  </div>`;
}

export function renderStockTransferPrintHtml(opts: {
  layout: PrintLayout;
  branding: MfgPrintBranding;
  transfer: StockTransferPrintInput;
}) {
  const { layout, branding, transfer: t } = opts;
  const isChallan = t.documentType === ManufactureStockTransferDocType.DELIVERY_CHALLAN;
  const title = isChallan ? 'Delivery Challan' : 'Stock Transfer Tax Invoice';
  const badgeClass = isChallan ? 'badge-challan' : 'badge-invoice';
  const transferDate = new Date(t.transferDate).toLocaleDateString('en-IN');
  const dispatchDate = t.dispatchDate
    ? new Date(t.dispatchDate).toLocaleDateString('en-IN')
    : null;

  const lineRows = t.lines
    .map((l, i) => {
      const desc = [l.productName, l.variantName].filter(Boolean).join(' — ') || 'Item';
      const expiry = l.expiryDate
        ? new Date(String(l.expiryDate)).toLocaleDateString('en-IN')
        : '—';
      const sub = [
        l.sku ? `SKU ${l.sku}` : '',
        l.hsnCode ? `HSN ${l.hsnCode}` : '',
        l.lotNo ? `Lot ${l.lotNo}` : '',
        l.expiryDate ? `Exp ${expiry}` : '',
      ].filter(Boolean).join(' · ');
      if (isChallan) {
        return `<tr>
          <td style="text-align:center;width:28px">${i + 1}</td>
          <td>${esc(desc)}${sub ? `<br/><span style="font-size:8px;color:#78716c">${esc(sub)}</span>` : ''}</td>
          <td style="text-align:center;font-size:8px">${esc(l.lotNo ?? '—')}</td>
          <td style="text-align:center;font-size:8px">${esc(expiry)}</td>
          <td style="text-align:right">${l.quantity} ${esc(l.uom ?? '')}</td>
          <td style="text-align:right">${inr(l.unitCost)}</td>
          <td style="text-align:right;font-weight:600">${inr(l.taxableValue)}</td>
        </tr>`;
      }
      const taxAmt = l.cgstAmount + l.sgstAmount + l.igstAmount;
      return `<tr>
        <td style="text-align:center;width:24px">${i + 1}</td>
        <td>${esc(desc)}${sub ? `<br/><span style="font-size:8px;color:#78716c">${esc(sub)}</span>` : ''}</td>
        <td style="text-align:center;font-size:8px">${esc(l.lotNo ?? '—')}</td>
        <td style="text-align:center;font-size:8px">${esc(expiry)}</td>
        <td style="text-align:center">${esc(l.hsnCode ?? '—')}</td>
        <td style="text-align:center">${l.gstPercent}%</td>
        <td style="text-align:right">${l.quantity} ${esc(l.uom ?? '')}</td>
        <td style="text-align:right">${inr(l.unitCost)}</td>
        <td style="text-align:right">${inr(l.taxableValue)}</td>
        <td style="text-align:right">${inr(taxAmt)}</td>
        <td style="text-align:right;font-weight:600">${inr(l.lineTotal)}</td>
      </tr>`;
    })
    .join('');

  const tableHead = isChallan
    ? `<tr><th>#</th><th>Description of goods</th><th>Lot</th><th>Expiry</th><th>Qty</th><th>Rate</th><th>Value</th></tr>`
    : `<tr><th>#</th><th>Description</th><th>Lot</th><th>Expiry</th><th>HSN</th><th>GST%</th><th>Qty</th><th>Rate</th><th>Taxable</th><th>Tax</th><th>Total</th></tr>`;

  const totalsHtml = isChallan
    ? `<div class="totals-box">
        <div><span>Total value</span><span>${inr(t.taxableTotal)}</span></div>
        <div class="grand"><span>Grand total</span><span>${inr(t.grandTotal)}</span></div>
      </div>`
    : `<div class="totals-box">
        <div><span>Taxable value</span><span>${inr(t.taxableTotal)}</span></div>
        ${t.igstTotal > 0 ? `<div><span>IGST</span><span>${inr(t.igstTotal)}</span></div>` : ''}
        ${t.cgstTotal > 0 ? `<div><span>CGST</span><span>${inr(t.cgstTotal)}</span></div>` : ''}
        ${t.sgstTotal > 0 ? `<div><span>SGST</span><span>${inr(t.sgstTotal)}</span></div>` : ''}
        <div class="grand"><span>Grand total</span><span>${inr(t.grandTotal)}</span></div>
      </div>`;

  const legalNote = isChallan
    ? 'This is a Delivery Challan for movement of goods between premises / warehouses. Same GSTIN — not a tax invoice. Values shown for reference only. No GST charged on this document.'
    : 'Tax Invoice for stock transfer between distinct GST registrations (inter-unit / branch transfer). Issued under Section 31 of the CGST Act, 2017. Supply between distinct persons as per Schedule I where applicable.';

  const transportRows = [
    t.vehicleNo ? `<div><strong>Vehicle:</strong> ${esc(t.vehicleNo)}</div>` : '',
    t.transporterName ? `<div><strong>Transporter:</strong> ${esc(t.transporterName)}</div>` : '',
    t.lrNo ? `<div><strong>LR / Consignment:</strong> ${esc(t.lrNo)}</div>` : '',
    t.ewayBillNo ? `<div><strong>E-way bill:</strong> <span style="font-family:monospace">${esc(t.ewayBillNo)}</span></div>` : '',
  ].filter(Boolean);

  const transportBlock = transportRows.length
    ? `<div class="transport-box"><h4>Transport details</h4>${transportRows.join('')}</div>`
    : '';

  const gstMeta = !isChallan
    ? `<div class="gst-row">
        <div><strong>Source GSTIN:</strong> ${esc(t.sourceGstin ?? '—')} (${esc(t.sourceStateCode ?? '—')})</div>
        <div><strong>Destination GSTIN:</strong> ${esc(t.destGstin ?? '—')} (${esc(t.destStateCode ?? '—')})</div>
        <div><strong>Place of supply:</strong> ${esc(t.placeOfSupply ?? '—')}</div>
        <div><strong>Supply type:</strong> ${t.isInterState ? 'Inter-state (IGST)' : 'Intra-state (CGST + SGST)'}</div>
      </div>`
    : `<div class="gst-row">
        <div><strong>GSTIN:</strong> ${esc(t.sourceGstin ?? t.destGstin ?? '—')}</div>
        <div><strong>Movement:</strong> Stock transfer (no tax invoice)</div>
      </div>`;

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${esc(t.transferNo)} — ${esc(title)}</title>
    <style>${pageCss(layout)}</style></head><body><div class="doc">
    <div class="doc-frame">
      <div class="doc-header">
        ${sellerBlock(branding)}
        <div class="meta">
          <div class="doc-badge ${badgeClass}">${esc(title)}</div>
          <div><strong>Doc No:</strong> ${esc(t.transferNo)}</div>
          <div><strong>Date:</strong> ${transferDate}</div>
          ${dispatchDate ? `<div><strong>Dispatch:</strong> ${dispatchDate}</div>` : ''}
          <div><strong>Status:</strong> ${esc(t.status.replace(/_/g, ' '))}</div>
        </div>
      </div>
      <div class="doc-title-bar">${esc(title)}</div>
    </div>

    <div class="party-grid">
      ${warehouseBlock('Consignor / From', t.fromWarehouse, t.sourceGstin)}
      ${warehouseBlock('Consignee / To', t.toWarehouse, t.destGstin)}
    </div>

    ${gstMeta}
    ${transportBlock}

    <table class="items">
      <thead>${tableHead}</thead>
      <tbody>${lineRows}</tbody>
    </table>

    <div class="words"><strong>Amount in words:</strong> ${esc(amountInWords(t.grandTotal))}</div>
    ${totalsHtml}

    ${t.notes ? `<div class="transport-box"><h4>Remarks</h4>${esc(t.notes)}</div>` : ''}

    <div class="legal">${esc(legalNote)}</div>

    ${signBlock(branding)}

    <div class="footer">${esc(branding.footerNote ?? 'Computer-generated document. Subject to jurisdiction of local GST authorities.')}</div>
  </div></body></html>`;
}
