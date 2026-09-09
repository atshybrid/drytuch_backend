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

function layoutFlags(layout: PrintLayout) {
  const [size, orient] = layout.split('_') as ['A4' | 'A5', 'PORTRAIT' | 'LANDSCAPE'];
  return { size, orient, compact: size === 'A5', landscape: orient === 'LANDSCAPE' };
}

function gstBasisNote(treatment?: string) {
  return treatment === 'INCLUSIVE'
    ? 'Amounts are GST inclusive (locked at billing — not re-entered on invoice).'
    : 'Amounts are GST exclusive; tax added as shown.';
}

function pageCss(layout: PrintLayout, lineCount = 0) {
  const { size, compact, landscape } = layoutFlags(layout);
  const portrait = size === 'A5' ? '148mm 210mm' : '210mm 297mm';
  const landscapeSize = size === 'A5' ? '210mm 148mm' : '297mm 210mm';
  const pageSize = landscape ? landscapeSize : portrait;
  const pad = compact ? '6mm' : '12mm';
  const base = compact ? 8 : 10;
  const singlePage = lineCount <= 8;
  const tight = singlePage;
  return `
    @page { size: ${pageSize}; margin: ${pad}; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', system-ui, sans-serif; font-size: ${base}px; color: #1c1917; line-height: 1.3; }
    @media print { html, body { height: auto !important; } }
    .doc { max-width: 100%; ${singlePage ? 'display: flex; flex-direction: column;' : ''} }
    .doc.single-page .footer-pack { margin-top: auto; }
    .body-grid { display: flex; gap: 8px; align-items: flex-start; ${compact && landscape ? 'flex: 1;' : ''} }
    .main-col { flex: 1; min-width: 0; }
    .side-panel { width: ${compact ? (landscape ? '48mm' : '42mm') : '52mm'}; flex-shrink: 0; }
    .footer-pack { margin-top: auto; page-break-inside: avoid; break-inside: avoid; }
    .gst-note { font-size: ${base - 2}px; color: #57534e; margin: 4px 0; }
    .row { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; }
    .brand h1 { margin: 0; font-size: ${size === 'A5' ? 14 : 17}px; color: #065f46; letter-spacing: -0.02em; }
    .brand .sub { font-size: ${base - 1}px; color: #57534e; }
    .logo { max-height: ${size === 'A5' ? 36 : 48}px; max-width: 120px; object-fit: contain; margin-bottom: 4px; }
    .doc-badge { font-size: ${size === 'A5' ? 11 : 13}px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; padding: 4px 10px; border-radius: 4px; display: inline-block; }
    .badge-supply { background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; }
    .badge-tax { background: #d1fae5; color: #065f46; border: 1px solid #6ee7b7; }
    .badge-gate { background: #e0e7ff; color: #3730a3; border: 1px solid #a5b4fc; }
    .meta { text-align: right; font-size: ${base - 1}px; }
    .meta strong { color: #1c1917; }
    .party { margin: ${tight ? '6px' : '10px'} 0; padding: ${tight ? '6px 8px' : '8px 10px'}; background: #fafaf9; border: 1px solid #e7e5e4; border-radius: 4px; font-size: ${base - 1}px; }
    table.items { width: 100%; border-collapse: collapse; margin: ${compact ? '4px' : '8px'} 0; }
    table.items th { background: #ecfdf5; border: 1px solid #a7f3d0; padding: ${compact ? '2px 4px' : '5px 6px'}; font-size: ${base - 2}px; text-transform: uppercase; letter-spacing: 0.04em; }
    table.items td { border: 1px solid #e7e5e4; padding: ${compact ? '2px 4px' : '5px 6px'}; vertical-align: top; font-size: ${compact ? base - 1 : base}px; }
    table.items${singlePage ? '.stay-together' : '.allow-break'} tbody tr { page-break-inside: ${singlePage ? 'avoid' : 'auto'}; break-inside: ${singlePage ? 'avoid' : 'auto'}; }
    table.items tr:nth-child(even) td { background: #fafaf9; }
    .totals { margin-top: 8px; display: flex; justify-content: flex-end; }
    .totals-box { min-width: 220px; border: 1px solid #d6d3d1; border-radius: 4px; overflow: hidden; }
    .totals-box div { display: flex; justify-content: space-between; padding: 4px 10px; border-bottom: 1px solid #e7e5e4; font-size: ${base - 1}px; }
    .totals-box div.grand { background: #ecfdf5; font-weight: 800; font-size: ${base}px; border-bottom: none; }
    .bank { margin-top: ${tight ? '6px' : '10px'}; padding: ${tight ? '6px 8px' : '8px 10px'}; border: 1px dashed #a8a29e; border-radius: 4px; font-size: ${base - 1}px; }
    .bank h4 { margin: 0 0 4px; font-size: ${base - 1}px; text-transform: uppercase; color: #57534e; }
    .terms { margin-top: ${tight ? '6px' : '10px'}; font-size: ${base - 2}px; color: #44403c; white-space: pre-wrap; }
    .legal { margin-top: ${tight ? '4px' : '8px'}; padding: ${tight ? '4px 6px' : '6px 8px'}; background: #fffbeb; border-left: 3px solid #f59e0b; font-size: ${base - 2}px; }
    .sign-row { margin-top: ${tight ? '4px' : compact ? '6px' : '14px'}; display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; }
    .sign-box { text-align: center; min-width: ${compact ? '80px' : '120px'}; }
    .sign-box img { max-height: ${compact ? '36px' : '56px'}; max-width: ${compact ? '72px' : '100px'}; object-fit: contain; }
    .sign-line { border-top: 1px solid #1c1917; margin-top: ${tight ? '18px' : compact ? '24px' : '40px'}; padding-top: 3px; font-size: ${base - 2}px; }
    .side-panel .totals-box { min-width: 0; width: 100%; }
    .side-panel .upi-qr { padding: 4px; min-width: 0; }
    .side-panel .upi-qr img { width: ${compact ? '72px' : '96px'}; height: ${compact ? '72px' : '96px'}; }
    .legal.compact { padding: 4px 6px; margin-top: 4px; font-size: ${base - 2}px; }
    .qr { text-align: center; margin-top: 6px; }
    .gate-qr-inline { display: inline-flex; flex-direction: column; align-items: center; padding: 4px 6px; border: 1px dashed #a8a29e; border-radius: 4px; font-size: ${base - 2}px; }
    .gate-qr-inline img { display: block; }
    .footer-row { margin-top: 8px; display: flex; gap: 10px; align-items: flex-start; flex-wrap: wrap; }
    .footer-row .bank { flex: 1; min-width: 180px; margin-top: 0; }
    .pay-row { margin-top: 10px; display: flex; gap: 14px; align-items: flex-start; flex-wrap: wrap; }
    .pay-row .bank { flex: 1; min-width: 200px; margin-top: 0; }
    .upi-qr { text-align: center; padding: 8px 10px; border: 1px solid #a7f3d0; border-radius: 6px; background: #f0fdf4; min-width: 140px; }
    .upi-qr img { display: block; margin: 0 auto 6px; }
    .upi-qr .upi-id { font-size: ${base - 1}px; font-weight: 700; color: #065f46; word-break: break-all; }
    .upi-qr .upi-hint { font-size: ${base - 2}px; color: #57534e; margin-top: 2px; }
    .footer { margin-top: ${tight ? '6px' : '12px'}; padding-top: ${tight ? '4px' : '6px'}; border-top: 1px solid #e7e5e4; font-size: ${base - 2}px; color: #78716c; text-align: center; }
    .words { font-size: ${base - 1}px; font-style: italic; margin-top: 6px; }
  `;
}

function sellerBlock(b: MfgPrintBranding) {
  const addr = [b.address, b.city, b.state, b.pincode].filter(Boolean).join(', ');
  const logo = b.logoUrl ? `<img class="logo" src="${esc(b.logoUrl)}" alt=""/>` : '';
  return `<div class="brand">
    ${logo}
    <h1>${esc(b.businessName)}</h1>
    ${b.legalName ? `<div class="sub">${esc(b.legalName)}</div>` : ''}
    ${b.tagline ? `<div class="sub">${esc(b.tagline)}</div>` : ''}
    ${addr ? `<div class="sub">${esc(addr)}</div>` : ''}
    <div class="sub">GSTIN: ${esc(b.gstin ?? '—')} · PAN: ${esc(b.pan ?? '—')}</div>
    ${b.phone || b.email ? `<div class="sub">${esc([b.phone, b.email].filter(Boolean).join(' · '))}</div>` : ''}
  </div>`;
}

function qrImageUrl(data: string, size = 140) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(data)}`;
}

function buildUpiPayUri(opts: {
  vpa: string;
  payeeName: string;
  amount?: number;
  note?: string;
}) {
  const params = new URLSearchParams();
  params.set('pa', opts.vpa.trim());
  params.set('pn', opts.payeeName.trim().slice(0, 80) || 'Merchant');
  params.set('cu', 'INR');
  if (opts.amount != null && opts.amount > 0) {
    params.set('am', opts.amount.toFixed(2));
  }
  if (opts.note?.trim()) {
    params.set('tn', opts.note.trim().slice(0, 100));
  }
  return `upi://pay?${params.toString()}`;
}

function upiQrBlock(b: MfgPrintBranding, amount: number, note?: string, compact = false) {
  const vpa = b.bankUpi?.trim();
  if (!vpa) return '';
  const payAmount = amount > 0 ? amount : undefined;
  const uri = buildUpiPayUri({
    vpa,
    payeeName: b.bankAccountHolder ?? b.businessName,
    amount: payAmount,
    note,
  });
  const sz = compact ? 96 : 132;
  const qr = qrImageUrl(uri, sz);
  return `<div class="upi-qr">
    <img src="${qr}" width="${sz}" height="${sz}" alt="UPI payment QR"/>
    <div class="upi-hint">Scan &amp; Pay</div>
    <div class="upi-id">${esc(vpa)}</div>
    ${payAmount ? `<div class="upi-hint" style="margin-top:2px;font-weight:600">${inr(payAmount)}</div>` : ''}
  </div>`;
}

function bankBlock(b: MfgPrintBranding) {
  if (!b.bankName && !b.bankAccount && !b.bankUpi) return '';
  return `<div class="bank"><h4>Bank details</h4>
    ${b.bankAccountHolder ? `<div><strong>A/c name:</strong> ${esc(b.bankAccountHolder)}</div>` : ''}
    ${b.bankName || b.bankAccount ? `<div><strong>Bank:</strong> ${esc(b.bankName ?? '—')} ${b.bankBranch ? `· ${esc(b.bankBranch)}` : ''}</div>` : ''}
    ${b.bankAccount ? `<div><strong>A/c No:</strong> ${esc(b.bankAccount)} · <strong>IFSC:</strong> ${esc(b.bankIfsc ?? '—')}</div>` : ''}
    ${b.bankUpi ? `<div><strong>UPI ID:</strong> ${esc(b.bankUpi)}</div>` : ''}
  </div>`;
}

function totalsBoxHtml(bill: Record<string, unknown>, opts?: { cgst?: number; sgst?: number; showBalance?: boolean }) {
  const cgst = opts?.cgst ?? Number(bill.taxAmount) / 2;
  const sgst = opts?.sgst ?? Number(bill.taxAmount) / 2;
  return `<div class="totals-box">
      <div><span>Taxable</span><span>${inr(Number(bill.subtotal))}</span></div>
      <div><span>CGST</span><span>${inr(cgst)}</span></div>
      <div><span>SGST</span><span>${inr(sgst)}</span></div>
      <div class="grand"><span>Total</span><span>${inr(Number(bill.grandTotal))}</span></div>
      ${opts?.showBalance !== false && Number(bill.amountPaid) > 0 ? `<div><span>Received</span><span>${inr(Number(bill.amountPaid))}</span></div>` : ''}
      ${opts?.showBalance !== false && Number(bill.balanceDue) > 0 ? `<div><span>Balance</span><span>${inr(Number(bill.balanceDue))}</span></div>` : ''}
    </div>`;
}

function gateQrCompactHtml(
  qrUrl: string,
  passNo: string,
  size: number,
  hint = 'Gate exit QR',
) {
  return `<div class="gate-qr-inline">
    <img src="${qrUrl}" width="${size}" height="${size}" alt="Gate QR"/>
    <div style="font-size:7px;margin-top:2px;color:#57534e">${esc(hint)}</div>
    ${passNo ? `<div style="font-size:7px;font-weight:600">${esc(passNo)}</div>` : ''}
  </div>`;
}

function signBlock(b: MfgPrintBranding) {
  const stamp = b.stampUrl ? `<img src="${esc(b.stampUrl)}" alt="stamp"/>` : '';
  const sig = b.signatureUrl ? `<img src="${esc(b.signatureUrl)}" alt="signature"/>` : '';
  return `<div class="sign-row">
    <div class="sign-box">${stamp}<div class="sign-line">Company seal</div></div>
    <div class="sign-box">${sig}<div class="sign-line">${esc(b.signatoryName ?? 'Authorized signatory')}</div></div>
  </div>`;
}

function termsBlock(b: MfgPrintBranding) {
  if (!b.termsNote) return '';
  return `<div class="terms"><strong>Terms &amp; conditions</strong><br/>${esc(b.termsNote)}</div>`;
}

export function renderSupplyBillHtml(opts: {
  layout: PrintLayout;
  branding: MfgPrintBranding;
  bill: Record<string, unknown>;
  partner: Record<string, unknown> | null;
}) {
  const { layout, branding, bill, partner } = opts;
  const cfg = branding.invoiceConfig;
  const lines = (bill.lines as Array<Record<string, unknown>>) ?? [];
  const gatePass = bill.gatePass as { passNo?: string; qrToken?: string } | null;
  const { compact, landscape } = layoutFlags(layout);
  const gateQrSize = compact && landscape ? 64 : compact ? 72 : 88;
  const gateQrUrl =
    cfg.showQrOnSupplyBill && gatePass?.qrToken
      ? qrImageUrl(String(gatePass.qrToken), gateQrSize * 2)
      : '';
  const singlePageBill = lines.length <= 8;
  const gateQrInSidebar = Boolean(gateQrUrl && ((compact && landscape) || singlePageBill));
  const payAmount = Number(bill.balanceDue) > 0 ? Number(bill.balanceDue) : Number(bill.grandTotal);
  const upiNote = `Supply ${String(bill.billNo)}`;

  const lineRows = lines
    .map(
      (l, i) => `<tr>
        <td>${i + 1}</td>
        <td>${esc(String(l.productName))}<br/><span style="font-size:8px;color:#78716c">HSN ${esc(String(l.hsnCode ?? '—'))} · GST ${l.gstPercent}%</span></td>
        <td style="text-align:right">${l.quantity} ${esc(String(l.uom ?? ''))}</td>
        <td style="text-align:right">${inr(Number(l.rate))}</td>
        <td style="text-align:right">${inr(Number(l.lineTotal))}</td>
      </tr>`,
    )
    .join('');

  const addrs = partner?.addresses;
  const buyerAddr: Record<string, unknown> | undefined =
    (partner?.billingAddress as Record<string, unknown> | undefined) ??
    (Array.isArray(addrs) ? (addrs[0] as Record<string, unknown>) : undefined);
  const buyerGst = partner?.gstin ? `GSTIN: ${esc(String(partner.gstin))}` : '';

  const gstTreatment = String(bill.gstTreatment ?? 'EXCLUSIVE');
  const tableClass = singlePageBill ? 'stay-together' : 'allow-break';
  const docClass = singlePageBill ? 'doc single-page' : 'doc';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${esc(String(bill.billNo))}</title>
    <style>${pageCss(layout, lines.length)}</style></head><body><div class="${docClass}">
    <div class="row">
      ${sellerBlock(branding)}
      <div class="meta">
        <div class="doc-badge badge-supply">Supply Bill</div>
        <div style="margin-top:6px"><strong>No:</strong> ${esc(String(bill.billNo))}</div>
        <div><strong>Date:</strong> ${new Date(String(bill.billDate)).toLocaleDateString('en-IN')}</div>
        <div><strong>Payment:</strong> ${esc(String(bill.paymentMode))}</div>
        ${bill.dueDate ? `<div><strong>Due:</strong> ${new Date(String(bill.dueDate)).toLocaleDateString('en-IN')}</div>` : ''}
        ${gatePass?.passNo ? `<div><strong>Gate pass:</strong> ${esc(gatePass.passNo)}</div>` : ''}
      </div>
    </div>
    <div class="party">
      <strong>Bill To:</strong> ${esc(String(bill.customerName ?? partner?.displayName ?? 'Walk-in'))}<br/>
      ${buyerGst}
      ${buyerAddr?.line1 ? `<br/>${esc(String(buyerAddr.line1))}` : ''}
    </div>
    <p class="gst-note">${esc(gstBasisNote(gstTreatment))}</p>
    <div class="body-grid">
      <div class="main-col">
        <table class="items ${tableClass}">
          <thead><tr><th>#</th><th>Description</th><th>Qty</th><th>Rate</th><th>Amt</th></tr></thead>
          <tbody>${lineRows}</tbody>
        </table>
        ${!compact || !landscape ? `<div class="words">In words: ${esc(amountInWords(Number(bill.grandTotal)))}</div>` : ''}
      </div>
      <div class="side-panel">
        <div class="totals">${totalsBoxHtml(bill, { cgst: Number(bill.taxAmount) / 2, sgst: Number(bill.taxAmount) / 2 })}</div>
        ${branding.bankUpi ? upiQrBlock(branding, payAmount, upiNote, compact) : ''}
        ${gateQrInSidebar ? gateQrCompactHtml(gateQrUrl, String(gatePass?.passNo ?? ''), gateQrSize) : ''}
        ${compact && landscape ? `<div class="words" style="font-size:7px;margin-top:4px">${esc(amountInWords(Number(bill.grandTotal)))}</div>` : ''}
      </div>
    </div>
    <div class="footer-pack">
      <div class="legal ${compact ? 'compact' : ''}">${esc(cfg.supplyBillLegalNote)}</div>
      ${
        cfg.showBankOnSupplyBill && !branding.bankUpi && gateQrUrl && !gateQrInSidebar
          ? `<div class="footer-row">${bankBlock(branding)}${gateQrCompactHtml(gateQrUrl, String(gatePass?.passNo ?? ''), gateQrSize)}</div>`
          : cfg.showBankOnSupplyBill && !branding.bankUpi
            ? bankBlock(branding)
            : gateQrUrl && !gateQrInSidebar
              ? `<div class="footer-row">${gateQrCompactHtml(gateQrUrl, String(gatePass?.passNo ?? ''), gateQrSize)}</div>`
              : ''
      }
      ${termsBlock(branding)}
      ${signBlock(branding)}
      <div class="footer">${esc(branding.footerNote ?? 'Computer-generated supply bill · Not a Tax Invoice')}</div>
    </div>
    </div></body></html>`;
}

export function renderGstInvoiceHtml(opts: {
  layout: PrintLayout;
  branding: MfgPrintBranding;
  bill: Record<string, unknown>;
  partner: Record<string, unknown> | null;
  invoiceNo: string;
  invoiceDate: string;
  onCredit?: boolean;
}) {
  const { layout, branding, bill, partner, invoiceNo, invoiceDate, onCredit } = opts;
  const lines = (bill.lines as Array<Record<string, unknown>>) ?? [];
  const cgst = Number(bill.taxAmount) / 2;
  const sgst = Number(bill.taxAmount) / 2;

  const { compact, landscape } = layoutFlags(layout);
  const lineRows = lines
    .map(
      (l, i) => `<tr>
        <td>${i + 1}</td>
        <td>${esc(String(l.productName))}${compact ? `<br/><span style="font-size:7px;color:#78716c">HSN ${esc(String(l.hsnCode ?? '—'))}</span>` : ''}</td>
        ${compact ? '' : `<td>${esc(String(l.hsnCode ?? '—'))}</td>`}
        <td style="text-align:center">${l.gstPercent}%</td>
        <td style="text-align:right">${l.quantity} ${esc(String(l.uom ?? ''))}</td>
        <td style="text-align:right">${inr(Number(l.rate))}</td>
        <td style="text-align:right">${inr(Number(l.lineTotal))}</td>
      </tr>`,
    )
    .join('');

  const payAmount = Number(bill.balanceDue) > 0 ? Number(bill.balanceDue) : Number(bill.grandTotal);
  const upiNote = `Invoice ${invoiceNo}`;
  const gstTreatment = String(bill.gstTreatment ?? 'EXCLUSIVE');
  const singlePageBill = lines.length <= 8;
  const tableClass = singlePageBill ? 'stay-together' : 'allow-break';
  const docClass = singlePageBill ? 'doc single-page' : 'doc';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${esc(invoiceNo)}</title>
    <style>${pageCss(layout, lines.length)}</style></head><body><div class="${docClass}">
    <div class="row">
      ${sellerBlock(branding)}
      <div class="meta">
        <div class="doc-badge badge-tax">Tax Invoice</div>
        <div style="margin-top:6px"><strong>Invoice:</strong> ${esc(invoiceNo)}</div>
        <div><strong>Date:</strong> ${invoiceDate}</div>
        <div><strong>Supply bill ref:</strong> ${esc(String(bill.billNo))}</div>
        ${onCredit ? `<div style="color:#b45309"><strong>On account</strong> · Balance ${inr(Number(bill.balanceDue))}</div>` : ''}
      </div>
    </div>
    <div class="party">
      <strong>Buyer:</strong> ${esc(String(bill.customerName ?? partner?.displayName ?? ''))}<br/>
      ${partner?.gstin ? `GSTIN: ${esc(String(partner.gstin))}` : ''}
    </div>
    <p class="gst-note">${esc(gstBasisNote(gstTreatment))}</p>
    <div class="body-grid">
      <div class="main-col">
        <table class="items ${tableClass}">
          <thead><tr><th>#</th><th>Item</th>${compact ? '' : '<th>HSN</th>'}<th>GST</th><th>Qty</th><th>Rate</th><th>Amt</th></tr></thead>
          <tbody>${lineRows}</tbody>
        </table>
        ${!compact || !landscape ? `<div class="words">In words: ${esc(amountInWords(Number(bill.grandTotal)))}</div>` : ''}
      </div>
      <div class="side-panel">
        <div class="totals">${totalsBoxHtml(bill, { cgst, sgst, showBalance: true })}</div>
        ${upiQrBlock(branding, payAmount, upiNote, compact)}
        ${compact && landscape ? `<div class="words" style="font-size:7px;margin-top:4px">${esc(amountInWords(Number(bill.grandTotal)))}</div>` : ''}
      </div>
    </div>
    <div class="footer-pack">
      <div class="legal ${compact ? 'compact' : ''}">${esc(branding.invoiceConfig.gstInvoiceLegalNote)}</div>
      ${bankBlock(branding)}
      ${termsBlock(branding)}
      ${signBlock(branding)}
      <div class="footer">${esc(branding.footerNote ?? 'This is a computer-generated Tax Invoice')}</div>
    </div>
    </div></body></html>`;
}

export function renderGatePassHtml(opts: {
  layout: PrintLayout;
  branding: MfgPrintBranding;
  pass: Record<string, unknown>;
  bill: Record<string, unknown> | null;
}) {
  const { layout, branding, pass, bill } = opts;
  const qrUrl = pass.qrToken ? qrImageUrl(String(pass.qrToken), 160) : '';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${esc(String(pass.passNo))}</title>
    <style>${pageCss(layout)}</style></head><body><div class="doc">
    <div class="row">
      ${sellerBlock(branding)}
      <div class="meta">
        <div class="doc-badge badge-gate">Gate Pass</div>
        <div style="margin-top:6px"><strong>Pass:</strong> ${esc(String(pass.passNo))}</div>
        <div><strong>Date:</strong> ${new Date(String(pass.createdAt ?? Date.now())).toLocaleDateString('en-IN')}</div>
        <div><strong>Status:</strong> ${esc(String(pass.status))}</div>
      </div>
    </div>
    ${bill ? `<div class="party">
      <strong>Supply bill:</strong> ${esc(String(bill.billNo))} · ${esc(String(bill.customerName ?? ''))}<br/>
      <strong>Vehicle:</strong> ${esc(String(pass.vehicleNo ?? '—'))} · <strong>Driver:</strong> ${esc(String(pass.driverName ?? '—'))}<br/>
      <strong>Items:</strong> ${esc(String(pass.itemsSummary ?? ''))}
    </div>` : ''}
    ${qrUrl ? `<div class="qr"><img src="${qrUrl}" width="140" height="140"/><div>Scan at gate for exit approval</div></div>` : ''}
    <div class="legal">${esc(branding.invoiceConfig.gatePassFooterNote)}</div>
    ${signBlock(branding)}
    <div class="footer">${esc(branding.footerNote ?? '')}</div>
    </div></body></html>`;
}

export function rowsToCsv(headers: string[], rows: string[][]): string {
  const escCell = (v: string) => `"${v.replace(/"/g, '""')}"`;
  return [headers.map(escCell).join(','), ...rows.map((r) => r.map(escCell).join(','))].join('\n');
}
