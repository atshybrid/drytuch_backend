import type { MfgPrintBranding, PrintLayout } from './manufacturing-invoice-config.util';
import { isInterState, splitTaxAmount } from './manufacturing-gst-report.util';

export function buyerStateFromPartner(partner: Record<string, unknown> | null): string | null {
  if (!partner) return null;
  const linked = partner.taxState;
  if (typeof linked === 'string' && linked.trim()) return linked.trim();
  const addrs = partner.addresses;
  if (Array.isArray(addrs) && addrs[0]) {
    const st = (addrs[0] as Record<string, unknown>).state;
    if (st != null && String(st).trim()) return String(st).trim();
  }
  return null;
}

export function resolveBillTaxComponents(
  taxAmount: number,
  branding: MfgPrintBranding,
  partner: Record<string, unknown> | null,
) {
  const buyerState = buyerStateFromPartner(partner);
  const buyerGstin = partner?.gstin ? String(partner.gstin) : null;
  const interstate = isInterState(branding.state, buyerState, branding.gstin, buyerGstin);
  return { ...splitTaxAmount(taxAmount, interstate), isInterState: interstate };
}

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
  const pad = compact ? '5mm' : '10mm';
  const base = compact ? 8 : 10;
  const singlePage = lineCount <= 12;

  return `
    @page { size: ${pageSize}; margin: ${pad}; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', system-ui, sans-serif; font-size: ${base}px; color: #1c1917; line-height: 1.35; }
    @media print { html, body { height: auto !important; } }
    .doc { max-width: 100%; ${singlePage ? 'min-height: calc(100vh - 20mm); display: flex; flex-direction: column;' : ''} }
    .doc-footer { margin-top: auto; page-break-inside: avoid; break-inside: avoid; }

    .doc-frame { border: 2px solid #047857; border-radius: 2px; overflow: hidden; margin-bottom: 8px; }
    .doc-header { display: grid; grid-template-columns: 1fr auto; gap: 12px; padding: 10px 12px; align-items: start; }
    .doc-title-bar {
      text-align: center; background: #ecfdf5; border-top: 1px solid #6ee7b7;
      padding: 5px 8px; font-weight: 800; font-size: ${compact ? 10 : 12}px;
      letter-spacing: 0.12em; text-transform: uppercase; color: #065f46;
    }

    .brand h1 { margin: 0; font-size: ${size === 'A5' ? 13 : 16}px; color: #065f46; letter-spacing: -0.02em; }
    .brand .sub { font-size: ${base - 1}px; color: #57534e; line-height: 1.3; }
    .logo { max-height: ${size === 'A5' ? 40 : 52}px; max-width: 130px; object-fit: contain; margin-bottom: 4px; display: block; }

    .meta { text-align: right; font-size: ${base - 1}px; min-width: 140px; }
    .meta .meta-row { margin-bottom: 2px; }
    .meta strong { color: #1c1917; }

    .doc-badge {
      font-size: ${compact ? 9 : 11}px; font-weight: 800; letter-spacing: 0.08em;
      text-transform: uppercase; padding: 3px 8px; border-radius: 3px; display: inline-block; margin-bottom: 4px;
    }
    .badge-supply { background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; }
    .badge-tax { background: #d1fae5; color: #065f46; border: 1px solid #6ee7b7; }
    .badge-gate { background: #e0e7ff; color: #3730a3; border: 1px solid #a5b4fc; }

    .party-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 8px 0; }
    .party-box {
      border: 1px solid #d6d3d1; border-radius: 3px; padding: 7px 9px;
      font-size: ${base - 1}px; background: #fafaf9; min-height: 52px;
    }
    .party-box .party-label {
      font-size: ${base - 2}px; font-weight: 700; text-transform: uppercase;
      letter-spacing: 0.06em; color: #57534e; margin-bottom: 3px;
    }

    .gst-note { font-size: ${base - 2}px; color: #57534e; margin: 0 0 6px; font-style: italic; }

    table.items { width: 100%; border-collapse: collapse; margin: 0; }
    table.items th {
      background: #047857; color: #fff; border: 1px solid #065f46;
      padding: ${compact ? '3px 5px' : '6px 7px'}; font-size: ${base - 2}px;
      text-transform: uppercase; letter-spacing: 0.04em; font-weight: 600;
    }
    table.items td {
      border: 1px solid #d6d3d1; padding: ${compact ? '3px 5px' : '5px 7px'};
      vertical-align: top; font-size: ${compact ? base - 1 : base}px;
    }
    table.items tbody tr:nth-child(even) td { background: #f5f5f4; }
    table.items${singlePage ? '.stay-together' : '.allow-break'} tbody tr {
      page-break-inside: ${singlePage ? 'avoid' : 'auto'}; break-inside: ${singlePage ? 'avoid' : 'auto'};
    }

    .summary-section {
      display: grid; grid-template-columns: 1fr ${compact ? '168px' : '200px'};
      gap: 10px; margin-top: 8px; align-items: start; page-break-inside: avoid;
    }
    .summary-left { min-width: 0; }
    .summary-right { display: flex; flex-direction: column; gap: 6px; align-items: stretch; }

    .words {
      font-size: ${base - 1}px; padding: 6px 8px; background: #fafaf9;
      border: 1px solid #e7e5e4; border-radius: 3px; margin-bottom: 6px;
    }
    .words strong { font-style: normal; color: #57534e; font-size: ${base - 2}px; text-transform: uppercase; }

    .totals-box { border: 1px solid #047857; border-radius: 3px; overflow: hidden; width: 100%; }
    .totals-box div {
      display: flex; justify-content: space-between; padding: 4px 8px;
      border-bottom: 1px solid #d6d3d1; font-size: ${base - 1}px;
    }
    .totals-box div:last-child { border-bottom: none; }
    .totals-box div.grand { background: #ecfdf5; font-weight: 800; font-size: ${base}px; color: #065f46; }
    .totals-box div.due { background: #fef2f2; color: #b91c1c; font-weight: 700; }

    .qr-pay-row { display: flex; gap: 6px; justify-content: center; flex-wrap: wrap; }
    .upi-qr, .gate-qr-box {
      text-align: center; padding: 5px 6px; border: 1px solid #a7f3d0;
      border-radius: 4px; background: #f0fdf4; flex: 1; min-width: 72px;
    }
    .gate-qr-box { border-color: #c4b5fd; background: #f5f3ff; }
    .upi-qr img, .gate-qr-box img { display: block; margin: 0 auto 3px; }
    .upi-qr .upi-id { font-size: ${base - 2}px; font-weight: 700; color: #065f46; word-break: break-all; }
    .qr-hint { font-size: ${base - 2}px; color: #57534e; font-weight: 600; }

    .bank {
      margin-top: 6px; padding: 6px 8px; border: 1px dashed #a8a29e;
      border-radius: 3px; font-size: ${base - 1}px; background: #fff;
    }
    .bank h4 { margin: 0 0 3px; font-size: ${base - 2}px; text-transform: uppercase; color: #57534e; }

    .terms { margin-top: 6px; font-size: ${base - 2}px; color: #44403c; white-space: pre-wrap; }
    .legal {
      margin-top: 8px; padding: 6px 8px; background: #fffbeb;
      border: 1px solid #fcd34d; border-left: 4px solid #f59e0b; font-size: ${base - 2}px;
    }

    .auth-row {
      display: flex; justify-content: space-between; align-items: flex-end;
      gap: 12px; margin-top: 10px; page-break-inside: avoid;
    }
    .auth-left { flex: 1; font-size: ${base - 2}px; color: #57534e; }
    .sign-area { flex-shrink: 0; }
    .sign-stamp-wrap {
      position: relative; width: ${compact ? '120px' : '150px'};
      height: ${compact ? '88px' : '105px'}; margin-left: auto;
    }
    .sign-stamp-wrap .stamp-img {
      position: absolute; right: 4px; bottom: 22px;
      max-height: ${compact ? '64px' : '78px'}; max-width: ${compact ? '88px' : '110px'};
      object-fit: contain; opacity: 0.88;
    }
    .sign-stamp-wrap .sig-img {
      position: absolute; right: ${compact ? '18px' : '22px'}; bottom: ${compact ? '30px' : '36px'};
      max-height: ${compact ? '32px' : '42px'}; max-width: ${compact ? '72px' : '88px'};
      object-fit: contain; z-index: 2;
    }
    .sign-stamp-wrap .sign-label {
      position: absolute; bottom: 0; left: 0; right: 0; text-align: center;
      border-top: 1px solid #1c1917; padding-top: 3px; font-size: ${base - 2}px; line-height: 1.25;
    }

    .footer {
      margin-top: 8px; padding-top: 5px; border-top: 1px solid #e7e5e4;
      font-size: ${base - 2}px; color: #78716c; text-align: center;
    }
    .qr { text-align: center; margin: 10px 0; }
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
    <div class="sub"><strong>GSTIN:</strong> ${esc(b.gstin ?? '—')} &nbsp;·&nbsp; <strong>PAN:</strong> ${esc(b.pan ?? '—')}</div>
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
  const sz = compact ? 72 : 88;
  const qr = qrImageUrl(uri, sz * 2);
  return `<div class="upi-qr">
    <div class="qr-hint">Scan &amp; Pay (UPI)</div>
    <img src="${qr}" width="${sz}" height="${sz}" alt="UPI QR"/>
    <div class="upi-id">${esc(vpa)}</div>
    ${payAmount ? `<div class="qr-hint" style="margin-top:2px">${inr(payAmount)}</div>` : ''}
  </div>`;
}

function gateQrBlock(qrUrl: string, passNo: string, size: number) {
  if (!qrUrl) return '';
  return `<div class="gate-qr-box">
    <div class="qr-hint">Gate exit</div>
    <img src="${qrUrl}" width="${size}" height="${size}" alt="Gate QR"/>
    ${passNo ? `<div class="qr-hint">${esc(passNo)}</div>` : ''}
  </div>`;
}

function bankBlock(b: MfgPrintBranding) {
  if (!b.bankName && !b.bankAccount && !b.bankUpi) return '';
  return `<div class="bank"><h4>Bank details for payment</h4>
    ${b.bankAccountHolder ? `<div><strong>A/c name:</strong> ${esc(b.bankAccountHolder)}</div>` : ''}
    ${b.bankName || b.bankAccount ? `<div><strong>Bank:</strong> ${esc(b.bankName ?? '—')}${b.bankBranch ? ` · ${esc(b.bankBranch)}` : ''}</div>` : ''}
    ${b.bankAccount ? `<div><strong>A/c No:</strong> ${esc(b.bankAccount)} &nbsp; <strong>IFSC:</strong> ${esc(b.bankIfsc ?? '—')}</div>` : ''}
    ${b.bankUpi ? `<div><strong>UPI:</strong> ${esc(b.bankUpi)}</div>` : ''}
  </div>`;
}

function totalsBoxHtml(
  bill: Record<string, unknown>,
  opts?: { cgst?: number; sgst?: number; igst?: number; showBalance?: boolean },
) {
  const igst = opts?.igst ?? 0;
  const cgst = opts?.cgst ?? (igst > 0 ? 0 : Number(bill.taxAmount) / 2);
  const sgst = opts?.sgst ?? (igst > 0 ? 0 : Number(bill.taxAmount) / 2);
  const balanceDue = Number(bill.balanceDue);
  const taxRows =
    igst > 0
      ? `<div><span>IGST</span><span>${inr(igst)}</span></div>`
      : `<div><span>CGST</span><span>${inr(cgst)}</span></div>
      <div><span>SGST</span><span>${inr(sgst)}</span></div>`;
  return `<div class="totals-box">
      <div><span>Taxable value</span><span>${inr(Number(bill.subtotal))}</span></div>
      ${taxRows}
      <div class="grand"><span>Grand total</span><span>${inr(Number(bill.grandTotal))}</span></div>
      ${opts?.showBalance !== false && Number(bill.amountPaid) > 0 ? `<div><span>Received</span><span>${inr(Number(bill.amountPaid))}</span></div>` : ''}
      ${opts?.showBalance !== false && balanceDue > 0 ? `<div class="due"><span>Balance due</span><span>${inr(balanceDue)}</span></div>` : ''}
    </div>`;
}

function signBlock(b: MfgPrintBranding) {
  const stamp = b.stampUrl ? `<img class="stamp-img" src="${esc(b.stampUrl)}" alt=""/>` : '';
  const sig = b.signatureUrl ? `<img class="sig-img" src="${esc(b.signatureUrl)}" alt=""/>` : '';
  const label = esc(b.signatoryName ?? 'Authorized Signatory');
  return `<div class="sign-area">
    <div class="sign-stamp-wrap">
      ${stamp}
      ${sig}
      <div class="sign-label">For <strong>${esc(b.businessName)}</strong><br/>${label}</div>
    </div>
  </div>`;
}

function termsBlock(b: MfgPrintBranding) {
  if (!b.termsNote) return '';
  return `<div class="terms"><strong>Terms &amp; conditions</strong><br/>${esc(b.termsNote)}</div>`;
}

function docHeaderHtml(opts: {
  branding: MfgPrintBranding;
  title: string;
  badgeClass: string;
  metaRows: string[];
}) {
  const meta = opts.metaRows.map((r) => `<div class="meta-row">${r}</div>`).join('');
  return `<div class="doc-frame">
    <div class="doc-header">
      ${sellerBlock(opts.branding)}
      <div class="meta">
        <div class="doc-badge ${opts.badgeClass}">${esc(opts.title)}</div>
        ${meta}
      </div>
    </div>
    <div class="doc-title-bar">${esc(opts.title)}</div>
  </div>`;
}

function partyGridHtml(buyerName: string, buyerGst: string, buyerAddrLine: string, billMeta?: string) {
  return `<div class="party-grid">
    <div class="party-box">
      <div class="party-label">Bill to</div>
      <strong>${esc(buyerName)}</strong>
      ${buyerGst ? `<br/>${buyerGst}` : ''}
      ${buyerAddrLine ? `<br/>${buyerAddrLine}` : ''}
    </div>
    <div class="party-box">
      <div class="party-label">Document details</div>
      ${billMeta ?? '—'}
    </div>
  </div>`;
}

function summaryFooterHtml(opts: {
  branding: MfgPrintBranding;
  bill: Record<string, unknown>;
  grandTotal: number;
  cgst: number;
  sgst: number;
  igst?: number;
  showBalance?: boolean;
  payAmount: number;
  upiNote: string;
  gateQrUrl?: string;
  gatePassNo?: string;
  gateQrSize: number;
  showBank: boolean;
  compact: boolean;
  showUpi: boolean;
  showGateQr: boolean;
}) {
  const { branding, bill, compact } = opts;
  const qrRow = [
    opts.showUpi ? upiQrBlock(branding, opts.payAmount, opts.upiNote, compact) : '',
    opts.showGateQr && opts.gateQrUrl
      ? gateQrBlock(opts.gateQrUrl, opts.gatePassNo ?? '', opts.gateQrSize)
      : '',
  ]
    .filter(Boolean)
    .join('');

  return `<div class="summary-section">
    <div class="summary-left">
      <div class="words"><strong>Amount in words</strong><br/>${esc(amountInWords(opts.grandTotal))}</div>
      ${opts.showBank ? bankBlock(branding) : ''}
      ${termsBlock(branding)}
    </div>
    <div class="summary-right">
      ${totalsBoxHtml(bill, { cgst: opts.cgst, sgst: opts.sgst, igst: opts.igst, showBalance: opts.showBalance })}
      ${qrRow ? `<div class="qr-pay-row">${qrRow}</div>` : ''}
    </div>
  </div>
  <div class="auth-row">
    <div class="auth-left">Receiver&apos;s signature &amp; seal</div>
    ${signBlock(branding)}
  </div>`;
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
  const { compact } = layoutFlags(layout);
  const gateQrSize = compact ? 64 : 76;
  const gateQrUrl =
    cfg.showQrOnSupplyBill && gatePass?.qrToken
      ? qrImageUrl(String(gatePass.qrToken), gateQrSize * 2)
      : '';
  const payAmount = Number(bill.balanceDue) > 0 ? Number(bill.balanceDue) : Number(bill.grandTotal);
  const upiNote = `Supply ${String(bill.billNo)}`;
  const { cgst, sgst, igst } = resolveBillTaxComponents(Number(bill.taxAmount), branding, partner);

  const lineRows = lines
    .map(
      (l, i) => {
        const expiry =
          l.expiryDate
            ? new Date(String(l.expiryDate)).toLocaleDateString('en-IN')
            : '—';
        return `<tr>
        <td style="text-align:center;width:28px">${i + 1}</td>
        <td>${esc(String(l.productName))}<br/><span style="font-size:${compact ? 7 : 8}px;color:#78716c">Lot ${esc(String(l.lotNo ?? '—'))} · Exp ${esc(expiry)} · HSN ${esc(String(l.hsnCode ?? '—'))} · GST ${l.gstPercent}%</span></td>
        <td style="text-align:right;white-space:nowrap">${l.quantity} ${esc(String(l.uom ?? ''))}</td>
        <td style="text-align:right;white-space:nowrap">${inr(Number(l.rate))}</td>
        <td style="text-align:right;white-space:nowrap;font-weight:600">${inr(Number(l.lineTotal))}</td>
      </tr>`;
      },
    )
    .join('');

  const addrs = partner?.addresses;
  const buyerAddr: Record<string, unknown> | undefined =
    (partner?.billingAddress as Record<string, unknown> | undefined) ??
    (Array.isArray(addrs) ? (addrs[0] as Record<string, unknown>) : undefined);
  const buyerName = String(bill.customerName ?? partner?.displayName ?? 'Walk-in');
  const buyerGst = partner?.gstin ? `<strong>GSTIN:</strong> ${esc(String(partner.gstin))}` : '';
  const buyerAddrLine = buyerAddr?.line1 ? esc(String(buyerAddr.line1)) : '';

  const billDate = new Date(String(bill.billDate)).toLocaleDateString('en-IN');
  const docMeta = `
    <strong>Bill No:</strong> ${esc(String(bill.billNo))}<br/>
    <strong>Date:</strong> ${billDate}<br/>
    <strong>Payment:</strong> ${esc(String(bill.paymentMode))}
    ${bill.dueDate ? `<br/><strong>Due date:</strong> ${new Date(String(bill.dueDate)).toLocaleDateString('en-IN')}` : ''}
    ${gatePass?.passNo ? `<br/><strong>Gate pass:</strong> ${esc(gatePass.passNo)}` : ''}
  `;

  const gstTreatment = String(bill.gstTreatment ?? 'EXCLUSIVE');
  const singlePageBill = lines.length <= 12;
  const tableClass = singlePageBill ? 'stay-together' : 'allow-break';
  const docClass = singlePageBill ? 'doc' : 'doc';

  const header = docHeaderHtml({
    branding,
    title: 'Supply Bill / Delivery Note',
    badgeClass: 'badge-supply',
    metaRows: [
      `<strong>No:</strong> ${esc(String(bill.billNo))}`,
      `<strong>Date:</strong> ${billDate}`,
      `<strong>Payment:</strong> ${esc(String(bill.paymentMode))}`,
      gatePass?.passNo ? `<strong>Gate pass:</strong> ${esc(gatePass.passNo)}` : '',
    ].filter(Boolean),
  });

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${esc(String(bill.billNo))}</title>
    <style>${pageCss(layout, lines.length)}</style></head><body><div class="${docClass}">
    ${header}
    ${partyGridHtml(buyerName, buyerGst, buyerAddrLine, docMeta)}
    <p class="gst-note">${esc(gstBasisNote(gstTreatment))}</p>
    <table class="items ${tableClass}">
      <thead><tr>
        <th>#</th><th>Description of goods</th><th>Qty</th><th>Rate</th><th>Amount</th>
      </tr></thead>
      <tbody>${lineRows}</tbody>
    </table>
    <div class="doc-footer">
      ${summaryFooterHtml({
        branding,
        bill,
        grandTotal: Number(bill.grandTotal),
        cgst,
        sgst,
        igst,
        showBalance: true,
        payAmount,
        upiNote,
        gateQrUrl,
        gatePassNo: String(gatePass?.passNo ?? ''),
        gateQrSize,
        showBank: cfg.showBankOnSupplyBill,
        compact,
        showUpi: Boolean(branding.bankUpi),
        showGateQr: Boolean(gateQrUrl),
      })}
      <div class="legal">${esc(cfg.supplyBillLegalNote)}</div>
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
  const { cgst, sgst, igst } = resolveBillTaxComponents(Number(bill.taxAmount), branding, partner);
  const { compact } = layoutFlags(layout);

  const lineRows = lines
    .map(
      (l, i) => {
        const expiry =
          l.expiryDate
            ? new Date(String(l.expiryDate)).toLocaleDateString('en-IN')
            : '—';
        return `<tr>
        <td style="text-align:center;width:24px">${i + 1}</td>
        <td>${esc(String(l.productName))}</td>
        <td style="text-align:center;font-size:${compact ? 7 : 8}px">${esc(String(l.lotNo ?? '—'))}</td>
        <td style="text-align:center;font-size:${compact ? 7 : 8}px">${esc(expiry)}</td>
        <td style="text-align:center">${esc(String(l.hsnCode ?? '—'))}</td>
        <td style="text-align:center">${l.gstPercent}%</td>
        <td style="text-align:right;white-space:nowrap">${l.quantity} ${esc(String(l.uom ?? ''))}</td>
        <td style="text-align:right">${inr(Number(l.rate))}</td>
        <td style="text-align:right;font-weight:600">${inr(Number(l.lineTotal))}</td>
      </tr>`;
      },
    )
    .join('');

  const payAmount = Number(bill.balanceDue) > 0 ? Number(bill.balanceDue) : Number(bill.grandTotal);
  const upiNote = `Invoice ${invoiceNo}`;
  const gstTreatment = String(bill.gstTreatment ?? 'EXCLUSIVE');
  const singlePageBill = lines.length <= 12;
  const tableClass = singlePageBill ? 'stay-together' : 'allow-break';

  const buyerName = String(bill.customerName ?? partner?.displayName ?? '');
  const buyerGst = partner?.gstin ? `<strong>GSTIN:</strong> ${esc(String(partner.gstin))}` : '';
  const docMeta = `
    <strong>Invoice No:</strong> ${esc(invoiceNo)}<br/>
    <strong>Invoice date:</strong> ${esc(invoiceDate)}<br/>
    <strong>Supply bill ref:</strong> ${esc(String(bill.billNo))}
    ${onCredit ? `<br/><span style="color:#b45309"><strong>On credit</strong> · Balance ${inr(Number(bill.balanceDue))}</span>` : ''}
  `;

  const header = docHeaderHtml({
    branding,
    title: 'Tax Invoice',
    badgeClass: 'badge-tax',
    metaRows: [
      `<strong>Invoice:</strong> ${esc(invoiceNo)}`,
      `<strong>Date:</strong> ${esc(invoiceDate)}`,
      `<strong>Ref:</strong> ${esc(String(bill.billNo))}`,
    ],
  });

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${esc(invoiceNo)}</title>
    <style>${pageCss(layout, lines.length)}</style></head><body><div class="doc">
    ${header}
    ${partyGridHtml(buyerName, buyerGst, '', docMeta)}
    <p class="gst-note">${esc(gstBasisNote(gstTreatment))}</p>
    <table class="items ${tableClass}">
      <thead><tr>
        <th>#</th><th>Description</th><th>Lot</th><th>Expiry</th><th>HSN</th><th>GST</th><th>Qty</th><th>Rate</th><th>Amount</th>
      </tr></thead>
      <tbody>${lineRows}</tbody>
    </table>
    <div class="doc-footer">
      ${summaryFooterHtml({
        branding,
        bill,
        grandTotal: Number(bill.grandTotal),
        cgst,
        sgst,
        igst,
        showBalance: true,
        payAmount,
        upiNote,
        gateQrSize: 0,
        showBank: true,
        compact,
        showUpi: Boolean(branding.bankUpi),
        showGateQr: false,
      })}
      <div class="legal">${esc(branding.invoiceConfig.gstInvoiceLegalNote)}</div>
      <div class="footer">${esc(branding.footerNote ?? 'This is a computer-generated Tax Invoice')}</div>
    </div>
    </div></body></html>`;
}

export function renderGatePassHtml(opts: {
  layout: PrintLayout;
  branding: MfgPrintBranding;
  pass: Record<string, unknown>;
  bill: Record<string, unknown> | null;
  gateScanUrl?: string;
}) {
  const { layout, branding, pass, bill, gateScanUrl } = opts;
  const qrPayload = gateScanUrl || (pass.qrToken ? String(pass.qrToken) : '');
  const qrUrl = qrPayload ? qrImageUrl(qrPayload, 160) : '';

  const header = docHeaderHtml({
    branding,
    title: 'Gate Pass',
    badgeClass: 'badge-gate',
    metaRows: [
      `<strong>Pass:</strong> ${esc(String(pass.passNo))}`,
      `<strong>Date:</strong> ${new Date(String(pass.createdAt ?? Date.now())).toLocaleDateString('en-IN')}`,
      `<strong>Status:</strong> ${esc(String(pass.status))}`,
    ],
  });

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${esc(String(pass.passNo))}</title>
    <style>${pageCss(layout)}</style></head><body><div class="doc">
    ${header}
    ${bill ? `<div class="party-box" style="margin:8px 0">
      <div class="party-label">Shipment</div>
      <strong>Supply bill:</strong> ${esc(String(bill.billNo))} · ${esc(String(bill.customerName ?? ''))}<br/>
      <strong>Vehicle:</strong> ${esc(String(pass.vehicleNo ?? '—'))} · <strong>Driver:</strong> ${esc(String(pass.driverName ?? '—'))}<br/>
      <strong>Items:</strong> ${esc(String(pass.itemsSummary ?? ''))}
    </div>` : pass.itemsSummary ? `<div class="party-box" style="margin:8px 0">
      <div class="party-label">Shipment</div>
      <strong>Vehicle:</strong> ${esc(String(pass.vehicleNo ?? '—'))} · <strong>Driver:</strong> ${esc(String(pass.driverName ?? '—'))}<br/>
      <strong>Items:</strong> ${esc(String(pass.itemsSummary ?? ''))}
    </div>` : ''}
    ${qrUrl ? `<div class="qr"><img src="${qrUrl}" width="140" height="140"/><div class="qr-hint">Scan at gate for exit approval</div></div>` : ''}
    <div class="legal">${esc(branding.invoiceConfig.gatePassFooterNote)}</div>
    <div class="auth-row"><div class="auth-left"></div>${signBlock(branding)}</div>
    <div class="footer">${esc(branding.footerNote ?? '')}</div>
    </div></body></html>`;
}

export function rowsToCsv(headers: string[], rows: string[][]): string {
  const escCell = (v: string) => `"${v.replace(/"/g, '""')}"`;
  return [headers.map(escCell).join(','), ...rows.map((r) => r.map(escCell).join(','))].join('\n');
}
