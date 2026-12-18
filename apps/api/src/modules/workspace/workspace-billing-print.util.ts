export type WorkspaceInvoicePrintMeta = {
  logoUrl?: string | null;
  primaryColor?: string | null;
  accentColor?: string | null;
  phone?: string | null;
  email?: string | null;
  bankName?: string | null;
  bankAccountNo?: string | null;
  bankIfsc?: string | null;
  bankBranch?: string | null;
  upiId?: string | null;
  bankAccountHolder?: string | null;
  invoiceFooterNote?: string | null;
  invoiceTermsNote?: string | null;
  signatureUrl?: string | null;
  stampUrl?: string | null;
  authorizedSignatoryName?: string | null;
  autoPrint?: boolean;
};

export type WorkspaceInvoicePrintData = {
  invoiceNo: string;
  billingMonth: string;
  periodFrom: string;
  periodTo: string;
  dueDate: string;
  status: string;
  invoiceKind: string;
  invoiceCategory?: string;
  lessorName: string;
  lessorBrandName?: string | null;
  lessorGstin?: string | null;
  lessorAddress?: string | null;
  lessorState?: string | null;
  lesseeName: string;
  lesseeTradeName?: string | null;
  lesseeGstin?: string | null;
  lesseePan?: string | null;
  lesseeAddress?: string | null;
  lesseeState?: string | null;
  lesseeMobile?: string | null;
  placeOfSupply?: string | null;
  unitNo?: string | null;
  buildingName?: string | null;
  propertyCity?: string | null;
  subtotal: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  total: number;
  amountPaid: number;
  balanceDue: number;
  gstExempt?: boolean;
  lines?: Array<{
    description: string;
    sacCode?: string | null;
    quantity: number;
    unitLabel: string;
    unitPrice: number;
    gstPercent: number;
    taxable: number;
    cgst: number;
    sgst: number;
    igst: number;
    lineTotal: number;
  }>;
};

function formatInr(n: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(n);
}

function esc(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`.trim();
}

function threeDigits(n: number): string {
  if (n === 0) return '';
  if (n < 100) return twoDigits(n);
  return `${ONES[Math.floor(n / 100)]} Hundred${n % 100 ? ` ${twoDigits(n % 100)}` : ''}`.trim();
}

/** Indian numbering — Rupees only (paise rounded). */
export function amountInWordsInr(amount: number): string {
  const n = Math.round(amount);
  if (n === 0) return 'Zero Rupees Only';
  const parts: string[] = [];
  let rem = n;
  const crore = Math.floor(rem / 10000000);
  rem %= 10000000;
  const lakh = Math.floor(rem / 100000);
  rem %= 100000;
  const thousand = Math.floor(rem / 1000);
  rem %= 1000;
  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${threeDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${threeDigits(thousand)} Thousand`);
  if (rem) parts.push(threeDigits(rem));
  return `${parts.join(' ')} Rupees Only`;
}

export function buildWorkspaceInvoicePrintHtml(
  invoice: WorkspaceInvoicePrintData,
  format: 'B2B' | 'B2C',
  meta?: WorkspaceInvoicePrintMeta,
) {
  const isB2B = format === 'B2B' || invoice.invoiceKind === 'B2B';
  const category = invoice.invoiceCategory ?? 'LEASE';
  const isPower = category === 'POWER';
  const isRent = category === 'RENT';
  const isMaintenance = category === 'MAINTENANCE';
  const isCashCollect = invoice.gstExempt === true;

  const title = isCashCollect
    ? isPower
      ? 'ELECTRICITY BILL (CASH COLLECTION)'
      : isMaintenance
        ? 'CAM BILL (CASH COLLECTION — NO GST)'
        : isRent
          ? 'RENT BILL (CASH COLLECTION — NO GST)'
          : 'RENT / CAM BILL (CASH COLLECTION — NO GST)'
    : isPower
      ? isB2B
        ? 'ELECTRICITY TAX INVOICE'
        : 'ELECTRICITY BILL'
      : isMaintenance
        ? isB2B
          ? 'CAM / MAINTENANCE TAX INVOICE'
          : 'CAM INVOICE'
        : isRent
          ? isB2B
            ? 'RENT TAX INVOICE'
            : 'RENT INVOICE'
          : isB2B
            ? 'TAX INVOICE'
            : 'RENT INVOICE';
  const brand = meta?.primaryColor ?? '#1E3A5F';
  const autoPrint = meta?.autoPrint ?? true;
  const logo = meta?.logoUrl
    ? `<img src="${esc(meta.logoUrl)}" alt="" style="max-height:56px;max-width:180px;object-fit:contain"/>`
    : '';

  const lessorBrand = invoice.lessorBrandName?.trim() || invoice.lessorName;
  const lessorLegal =
    invoice.lessorBrandName &&
    invoice.lessorBrandName.trim() !== invoice.lessorName.trim()
      ? invoice.lessorName
      : null;

  const lesseeTrade = invoice.lesseeTradeName?.trim();
  const lesseeLegal =
    lesseeTrade && lesseeTrade !== invoice.lesseeName.trim()
      ? invoice.lesseeName
      : invoice.lesseeName;

  const lines = (invoice.lines ?? [])
    .map(
      (l, i) => `
      <tr>
        <td class="c">${i + 1}</td>
        <td>${esc(l.description)}</td>
        <td class="c"><small>${esc(l.sacCode ?? '997212')}</small></td>
        <td class="num">${l.quantity} ${esc(l.unitLabel)}</td>
        <td class="num">${formatInr(l.unitPrice)}</td>
        <td class="num">${l.gstPercent}%</td>
        <td class="num">${formatInr(l.taxable)}</td>
        <td class="num">${formatInr(l.cgst + l.sgst + l.igst)}</td>
        <td class="num"><strong>${formatInr(l.lineTotal)}</strong></td>
      </tr>`,
    )
    .join('');

  const taxRows = isB2B
    ? `
      <tr><td>CGST</td><td class="num">${formatInr(invoice.cgstAmount)}</td></tr>
      <tr><td>SGST</td><td class="num">${formatInr(invoice.sgstAmount)}</td></tr>
      ${invoice.igstAmount > 0 ? `<tr><td>IGST</td><td class="num">${formatInr(invoice.igstAmount)}</td></tr>` : ''}`
    : invoice.total > invoice.taxableAmount
      ? `<tr><td>GST</td><td class="num">${formatInr(invoice.total - invoice.taxableAmount)}</td></tr>`
      : '';

  const bankBlock =
    meta?.bankName && meta?.bankAccountNo
      ? `
  <div class="bank">
    <h4>Bank details for payment</h4>
    ${meta.bankAccountHolder ? `<p class="muted">Account name: <strong>${esc(meta.bankAccountHolder)}</strong></p>` : ''}
    <p><strong>${esc(meta.bankName)}</strong>${meta.bankBranch ? ` · ${esc(meta.bankBranch)}` : ''}</p>
    <p>A/c No: <strong>${esc(meta.bankAccountNo)}</strong>${meta.bankIfsc ? ` · IFSC <strong>${esc(meta.bankIfsc)}</strong>` : ''}</p>
    ${meta.upiId ? `<p>UPI: <strong>${esc(meta.upiId)}</strong></p>` : ''}
  </div>`
      : meta?.upiId
        ? `<div class="bank"><h4>Pay via UPI</h4><p><strong>${esc(meta.upiId)}</strong></p></div>`
        : '';

  const terms = meta?.invoiceTermsNote
    ? `<div class="terms"><h4>Terms</h4><p>${esc(meta.invoiceTermsNote)}</p></div>`
    : `<div class="terms"><p>Payment due by ${fmtDate(invoice.dueDate)}. Late payment may attract interest as per lease agreement.</p></div>`;

  const footer = meta?.invoiceFooterNote ?? 'This is a computer-generated invoice.';

  const authName =
    meta?.authorizedSignatoryName?.trim() || lessorLegal || lessorBrand;
  const stampImg = meta?.stampUrl?.trim()
    ? `<img src="${esc(meta.stampUrl.trim())}" alt="Stamp" class="sign-img stamp-img"/>`
    : '';
  const signatureImg = meta?.signatureUrl?.trim()
    ? `<img src="${esc(meta.signatureUrl.trim())}" alt="Signature" class="sign-img sig-img"/>`
    : '';

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"/><title>${esc(invoice.invoiceNo)}</title>
<style>
  @page { size: A4; margin: 10mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', system-ui, sans-serif; font-size: 12px; color: #0f172a; margin: 0; }
  .page { max-width: 190mm; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; }
  .head { background: #fff; color: #0f172a; padding: 16px 20px; display: flex; justify-content: space-between; gap: 16px; border-bottom: 2px solid ${brand}; }
  .head h1 { margin: 0; font-size: 20px; font-weight: 700; color: ${brand}; }
  .head p { margin: 2px 0; font-size: 11px; color: #475569; }
  .badge { background: #f1f5f9; border: 1px solid #cbd5e1; color: ${brand}; padding: 4px 10px; border-radius: 999px; font-size: 10px; font-weight: 700; letter-spacing: 0.08em; }
  .inv-meta { text-align: right; font-size: 11px; color: #475569; }
  .inv-meta strong { font-size: 15px; display: block; margin-top: 4px; color: #0f172a; }
  .body { padding: 16px 20px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 14px; }
  .box { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; background: #f8fafc; }
  .box h3 { margin: 0 0 6px; font-size: 9px; text-transform: uppercase; letter-spacing: 0.12em; color: ${brand}; }
  .box p { margin: 2px 0; line-height: 1.45; }
  table.items { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 11px; }
  table.items th { background: #f1f5f9; color: #334155; padding: 7px 5px; text-align: left; font-size: 9px; text-transform: uppercase; border-bottom: 2px solid #e2e8f0; }
  table.items td { border-bottom: 1px solid #e2e8f0; padding: 7px 5px; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; }
  .c { text-align: center; width: 28px; }
  .bottom { display: grid; grid-template-columns: 1fr 240px; gap: 16px; margin-top: 12px; align-items: start; }
  .words { background: #f1f5f9; border-radius: 8px; padding: 10px 12px; font-size: 11px; }
  .words strong { color: ${brand}; }
  table.totals { width: 100%; border-collapse: collapse; }
  table.totals td { padding: 4px 0; border-bottom: 1px dashed #e2e8f0; }
  table.totals .grand td { font-weight: 800; font-size: 14px; border-top: 2px solid ${brand}; border-bottom: none; padding-top: 8px; color: ${brand}; }
  .due { color: #b45309; font-weight: 700; }
  .bank, .terms { margin-top: 12px; padding: 10px 12px; border-radius: 8px; border: 1px dashed #cbd5e1; font-size: 11px; }
  .bank h4, .terms h4 { margin: 0 0 4px; font-size: 10px; text-transform: uppercase; color: ${brand}; }
  .muted { color: #64748b; font-size: 10px; }
  .legal-sub { font-size: 10px; color: #64748b; margin-top: 2px; }
  .premise-chip { display:inline-block;background:#e2e8f0;color:${brand};padding:2px 8px;border-radius:6px;font-weight:700;font-size:11px;margin-bottom:4px; }
  .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 20px; align-items: end; }
  .sign-box { min-height: 90px; }
  .sign-line { border-top: 1px solid #94a3b8; padding-top: 6px; text-align: center; font-size: 10px; color: #64748b; }
  .auth-block { text-align: center; position: relative; min-height: 100px; }
  .sign-img { display: block; margin: 0 auto 4px; object-fit: contain; }
  .stamp-img { max-height: 72px; max-width: 120px; opacity: 0.92; }
  .sig-img { max-height: 48px; max-width: 160px; }
  .auth-name { font-size: 11px; font-weight: 700; color: #0f172a; margin-top: 4px; }
  .foot { text-align: center; font-size: 10px; color: #64748b; padding: 10px; border-top: 1px solid #e2e8f0; background: #f8fafc; }
  @media print { .page { border: none; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style></head><body${autoPrint ? ' onload="window.print()"' : ''}>
<div class="page">
  <div class="head">
    <div style="display:flex;gap:12px;align-items:flex-start">
      ${logo}
      <div>
        <h1>${esc(lessorBrand)}</h1>
        ${lessorLegal ? `<p class="legal-sub">Legal name: ${esc(lessorLegal)}</p>` : ''}
        ${invoice.lessorAddress ? `<p>${esc(invoice.lessorAddress)}</p>` : ''}
        ${invoice.lessorState ? `<p>${esc(invoice.lessorState)}</p>` : ''}
        ${invoice.lessorGstin ? `<p>GSTIN: <strong>${esc(invoice.lessorGstin)}</strong></p>` : ''}
        ${meta?.phone ? `<p>Ph: ${esc(meta.phone)}</p>` : ''}
        ${meta?.email ? `<p>${esc(meta.email)}</p>` : ''}
      </div>
    </div>
    <div class="inv-meta">
      <span class="badge">${title}</span>
      <strong>${esc(invoice.invoiceNo)}</strong>
      <p>Invoice date: ${fmtDate(invoice.periodTo)}</p>
      <p>Billing month: ${esc(invoice.billingMonth)}</p>
      <p>Due date: ${fmtDate(invoice.dueDate)}</p>
      <p>Status: ${esc(invoice.status)}</p>
    </div>
  </div>
  <div class="body">
    <div class="grid">
      <div class="box">
        <h3>Bill To · ${isB2B ? 'B2B Registered' : 'B2C'}</h3>
        ${lesseeTrade ? `<p><strong>${esc(lesseeTrade)}</strong></p>` : ''}
        <p>${lesseeTrade ? `Legal / company: <strong>${esc(lesseeLegal)}</strong>` : `<strong>${esc(lesseeLegal)}</strong>`}</p>
        ${invoice.lesseeGstin ? `<p>GSTIN: <strong>${esc(invoice.lesseeGstin)}</strong></p>` : ''}
        ${invoice.lesseePan ? `<p>PAN: ${esc(invoice.lesseePan)}</p>` : ''}
        ${invoice.lesseeAddress ? `<p>${esc(invoice.lesseeAddress)}</p>` : ''}
        ${invoice.lesseeState ? `<p>State: ${esc(invoice.lesseeState)}</p>` : ''}
        ${invoice.lesseeMobile ? `<p>Mobile: ${esc(invoice.lesseeMobile)}</p>` : ''}
      </div>
      <div class="box">
        <h3>Leased premises</h3>
        <span class="premise-chip">Unit ${esc(invoice.unitNo ?? '—')}</span>
        <p><strong>${esc(invoice.buildingName ?? 'Building')}</strong></p>
        ${invoice.propertyCity ? `<p>${esc(invoice.propertyCity)}</p>` : ''}
        <p>Period: ${fmtDate(invoice.periodFrom)} – ${fmtDate(invoice.periodTo)}</p>
        <p>Place of supply: <strong>${esc(invoice.placeOfSupply ?? invoice.lesseeState ?? '—')}</strong></p>
      </div>
    </div>
    <table class="items">
      <thead><tr>
        <th class="c">#</th><th>Description</th><th class="c">SAC</th><th class="num">Qty</th>
        <th class="num">Rate</th><th class="num">GST</th><th class="num">Taxable</th><th class="num">Tax</th><th class="num">Amount</th>
      </tr></thead>
      <tbody>${lines}</tbody>
    </table>
    <div class="bottom">
      <div>
        <div class="words"><strong>Amount in words:</strong> ${esc(amountInWordsInr(invoice.total))}</div>
        ${bankBlock}
        ${terms}
      </div>
      <div>
        <table class="totals">
          <tr><td>Taxable value</td><td class="num">${formatInr(invoice.subtotal)}</td></tr>
          ${taxRows}
          <tr class="grand"><td>Grand total</td><td class="num">${formatInr(invoice.total)}</td></tr>
          ${invoice.amountPaid > 0 ? `<tr><td>Amount paid</td><td class="num">${formatInr(invoice.amountPaid)}</td></tr>` : ''}
          ${invoice.balanceDue > 0 ? `<tr class="due"><td>Balance due</td><td class="num">${formatInr(invoice.balanceDue)}</td></tr>` : ''}
        </table>
      </div>
    </div>
    <div class="sign">
      <div class="sign-box">
        <div class="sign-line">Lessee signature</div>
      </div>
      <div class="sign-box auth-block">
        ${stampImg}
        ${signatureImg}
        <div class="sign-line">Authorised signatory</div>
        <p class="auth-name">${esc(authName)}</p>
        <small class="muted">${esc(lessorLegal ?? lessorBrand)}</small>
      </div>
    </div>
  </div>
  <p class="foot">${esc(footer)}</p>
</div>
</body></html>`;
}
