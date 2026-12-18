import { ManufactureLedgerEntryType } from '@prisma/client';
import type { MfgPrintBranding } from './manufacturing-invoice-config.util';
import type { LedgerClearSource } from './manufacturing-ledger-source.util';

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function inr(n: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(n);
}

function fmtDate(d?: string | Date | null) {
  if (!d) return '—';
  const dt = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

const ENTRY_TYPE_LABELS: Record<string, string> = {
  SALE_RECEIVABLE: 'Sales Invoice',
  RECEIPT: 'Receipt',
  PAYMENT: 'Payment',
  ADJUSTMENT: 'Adjustment',
  INTEREST_CHARGE: 'Interest charge',
  INTEREST_RECEIPT: 'Interest collected',
  INTEREST_GST: 'GST on interest',
  INTEREST_WAIVED: 'Interest waived',
  CREDIT_NOTE_ISSUED: 'Credit note',
  CREDIT_NOTE_APPLIED: 'Credit applied',
  SCHEME_REWARD: 'Scheme reward',
  SCHEME_REWARD_EARNED: 'Scheme Reward',
  SCHEME_REWARD_USED: 'Reward Used',
  SCHEME_REWARD_EXPIRED: 'Reward Expired',
  SCHEME_REWARD_CANCELLED: 'Reward Cancelled',
  CASH_DISCOUNT: 'Cash discount',
  PO_PAYABLE: 'PO estimate (legacy)',
  GRN_PAYABLE: 'Purchase (GRN QC)',
  ADVANCE_PAID: 'Advance paid',
};

function entryTypeLabel(t: string) {
  return ENTRY_TYPE_LABELS[t] ?? t.replace(/_/g, ' ');
}

function ledgerSourceText(e: {
  refNo: string | null;
  notes: string | null;
  clearSource?: LedgerClearSource;
}) {
  if (e.clearSource?.title) {
    return e.clearSource.detail
      ? `${e.clearSource.title} — ${e.clearSource.detail}`
      : e.clearSource.title;
  }
  return [e.refNo, e.notes].filter(Boolean).join(' · ') || '—';
}

export type PartnerLedgerStatementEntry = {
  entryDate: Date | string;
  entryType: ManufactureLedgerEntryType | string;
  refNo: string | null;
  debit: number;
  credit: number;
  balanceAfter: number;
  notes: string | null;
  clearSource?: LedgerClearSource;
};

export type PartnerLedgerOpenBill = {
  billNo: string;
  billDate?: Date | string | null;
  dueDate?: Date | string | null;
  grandTotal: number;
  balanceDue: number;
  amountPaid: number;
};

export function buildPartnerLedgerWhatsAppMessage(opts: {
  companyName: string;
  partnerName: string;
  partnerCode: string;
  periodLabel: string;
  isReceivable: boolean;
  openingBalance: number;
  closingBalance: number;
  totalSales: number;
  totalReceipts: number;
  totalPurchases: number;
  totalPayments: number;
  entryCount: number;
  openDue?: number;
}) {
  const lines = [
    `*${opts.companyName}*`,
    `Partner Ledger Statement`,
    ``,
    `Customer: *${opts.partnerName}* (${opts.partnerCode})`,
    `Period: ${opts.periodLabel}`,
    ``,
    `Opening balance: ${inr(opts.openingBalance)}`,
    `Closing balance: *${inr(opts.closingBalance)}*`,
  ];

  if (opts.isReceivable) {
    lines.push(
      `Total sales: ${inr(opts.totalSales)}`,
      `Total receipts: ${inr(opts.totalReceipts)}`,
    );
    if (opts.openDue != null && opts.openDue > 0) {
      lines.push(`Open invoices due: ${inr(opts.openDue)}`);
    }
  } else {
    lines.push(
      `Total purchases: ${inr(opts.totalPurchases)}`,
      `Total payments: ${inr(opts.totalPayments)}`,
    );
  }

  lines.push(
    ``,
    `${opts.entryCount} transaction(s) in this period.`,
    `Detailed PDF statement shared separately.`,
    ``,
    `— ${opts.companyName}`,
  );

  return lines.join('\n');
}

export function renderPartnerLedgerStatementHtml(opts: {
  branding: MfgPrintBranding;
  partner: {
    displayName: string;
    code: string;
    mobile?: string | null;
    gstin?: string | null;
    addressLine?: string | null;
  };
  period: { from?: string; to?: string };
  isReceivable: boolean;
  openingBalance: number;
  closingBalance: number;
  totals: {
    sales: number;
    receipts: number;
    purchases: number;
    payments: number;
    debit: number;
    credit: number;
  };
  entries: PartnerLedgerStatementEntry[];
  openBills?: PartnerLedgerOpenBill[];
  generatedAt: string;
}): string {
  const periodLabel =
    opts.period.from && opts.period.to
      ? `${fmtDate(opts.period.from)} — ${fmtDate(opts.period.to)}`
      : opts.period.from
        ? `From ${fmtDate(opts.period.from)}`
        : opts.period.to
          ? `Up to ${fmtDate(opts.period.to)}`
          : 'All transactions';

  const entryRows = opts.entries
    .map((e) => {
      const debit = e.debit > 0 ? inr(e.debit) : '—';
      const credit = e.credit > 0 ? inr(e.credit) : '—';
      return `<tr>
        <td class="nowrap">${fmtDate(e.entryDate)}</td>
        <td><span class="type-pill">${esc(entryTypeLabel(String(e.entryType)))}</span></td>
        <td>${esc(ledgerSourceText(e))}</td>
        <td class="mono">${esc(e.refNo ?? '—')}</td>
        <td class="num debit">${debit}</td>
        <td class="num credit">${credit}</td>
        <td class="num"><strong>${inr(e.balanceAfter)}</strong></td>
        <td class="notes">${esc(e.notes ?? '—')}</td>
      </tr>`;
    })
    .join('');

  const openBillRows =
    opts.openBills && opts.openBills.length
      ? opts.openBills
          .map(
            (b) => `<tr>
          <td class="mono">${esc(b.billNo)}</td>
          <td>${fmtDate(b.billDate)}</td>
          <td>${fmtDate(b.dueDate)}</td>
          <td class="num">${inr(b.grandTotal)}</td>
          <td class="num">${inr(b.amountPaid)}</td>
          <td class="num"><strong>${inr(b.balanceDue)}</strong></td>
        </tr>`,
          )
          .join('')
      : '';

  const summaryCards = opts.isReceivable
    ? [
        ['Total sales', inr(opts.totals.sales)],
        ['Total receipts', inr(opts.totals.receipts)],
        ['Period debit', inr(opts.totals.debit)],
        ['Period credit', inr(opts.totals.credit)],
      ]
    : [
        ['Total purchases', inr(opts.totals.purchases)],
        ['Total payments', inr(opts.totals.payments)],
        ['Period debit', inr(opts.totals.debit)],
        ['Period credit', inr(opts.totals.credit)],
      ];

  const partnerAddr = [opts.partner.addressLine].filter(Boolean).join(', ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <title>Ledger — ${esc(opts.partner.displayName)}</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', system-ui, sans-serif; font-size: 10px; color: #1c1917; line-height: 1.35; }
    @media print { .pdf-hint { display: none; } }
    .pdf-hint {
      background: #ecfdf5; border: 1px solid #a7f3d0; padding: 8px 12px; border-radius: 8px;
      font-size: 11px; margin-bottom: 12px;
    }
    .doc-frame { border: 2px solid #047857; border-radius: 4px; overflow: hidden; }
    .doc-header {
      display: grid; grid-template-columns: 1fr auto; gap: 16px; padding: 12px 14px;
      background: linear-gradient(180deg, #ecfdf5 0%, #fff 100%);
      border-bottom: 1px solid #a7f3d0;
    }
    .brand h1 { margin: 0 0 4px; font-size: 18px; color: #065f46; }
    .brand .sub { font-size: 10px; color: #57534e; line-height: 1.4; }
    .meta { text-align: right; font-size: 10px; color: #57534e; }
    .meta strong { color: #1c1917; display: block; font-size: 12px; margin-bottom: 4px; }
    .doc-title {
      text-align: center; background: #047857; color: #fff; font-weight: 800;
      letter-spacing: 0.1em; text-transform: uppercase; padding: 6px; font-size: 11px;
    }
    .party-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; padding: 10px 14px; }
    .party-box {
      border: 1px solid #d6d3d1; border-radius: 4px; padding: 8px 10px; background: #fafaf9;
    }
    .party-label {
      font-size: 8px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em;
      color: #57534e; margin-bottom: 4px;
    }
    .summary-grid {
      display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; padding: 0 14px 10px;
    }
    .summary-card {
      border: 1px solid #d6d3d1; border-radius: 4px; padding: 8px; background: #fff;
    }
    .summary-card .lbl { font-size: 8px; color: #78716c; text-transform: uppercase; letter-spacing: 0.06em; }
    .summary-card .val { font-size: 13px; font-weight: 700; margin-top: 2px; }
    .summary-card.highlight { border-color: #6ee7b7; background: #ecfdf5; }
    .section { padding: 0 14px 12px; }
    .section h2 {
      margin: 10px 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em;
      color: #065f46;
    }
    table { width: 100%; border-collapse: collapse; font-size: 9px; }
    th, td { border: 1px solid #e7e5e4; padding: 5px 6px; text-align: left; vertical-align: top; }
    th { background: #ecfdf5; font-weight: 700; text-transform: uppercase; font-size: 8px; letter-spacing: 0.04em; }
    .num { text-align: right; white-space: nowrap; }
    .debit { color: #1c1917; }
    .credit { color: #047857; }
    .mono { font-family: ui-monospace, monospace; font-size: 8px; }
    .nowrap { white-space: nowrap; }
    .notes { max-width: 120px; font-size: 8px; color: #57534e; }
    .type-pill {
      display: inline-block; padding: 2px 5px; border-radius: 3px; background: #f5f5f4;
      font-size: 7px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em;
    }
    tfoot td { background: #fafaf9; font-weight: 700; }
    .footer {
      padding: 8px 14px 12px; border-top: 1px solid #e7e5e4; font-size: 8px; color: #78716c;
      display: flex; justify-content: space-between; gap: 12px;
    }
  </style>
</head>
<body>
  <p class="pdf-hint">Use <strong>Print → Save as PDF</strong> to download this detailed ledger statement.</p>
  <div class="doc-frame">
    <div class="doc-header">
      <div class="brand">
        <h1>${esc(opts.branding.legalName || 'Manufacturing ERP')}</h1>
        <div class="sub">
          ${esc([opts.branding.address, opts.branding.city, opts.branding.state, opts.branding.pincode].filter(Boolean).join(', '))}
          ${opts.branding.gstin ? `<br/>GSTIN: ${esc(opts.branding.gstin)}` : ''}
        </div>
      </div>
      <div class="meta">
        <strong>Partner Ledger Statement</strong>
        Period: ${esc(periodLabel)}<br/>
        Generated: ${esc(opts.generatedAt)}<br/>
        ${opts.isReceivable ? 'Account type: Receivable (Customer)' : 'Account type: Payable (Supplier)'}
      </div>
    </div>
    <div class="doc-title">Detailed account statement</div>
    <div class="party-grid">
      <div class="party-box">
        <div class="party-label">Partner</div>
        <strong>${esc(opts.partner.displayName)}</strong> (${esc(opts.partner.code)})<br/>
        ${opts.partner.mobile ? `Mobile: ${esc(opts.partner.mobile)}<br/>` : ''}
        ${opts.partner.gstin ? `GSTIN: ${esc(opts.partner.gstin)}<br/>` : ''}
        ${partnerAddr ? esc(partnerAddr) : ''}
      </div>
      <div class="party-box">
        <div class="party-label">Balance summary</div>
        Opening balance: <strong>${inr(opts.openingBalance)}</strong><br/>
        Closing balance: <strong>${inr(opts.closingBalance)}</strong><br/>
        Transactions: <strong>${opts.entries.length}</strong>
      </div>
    </div>
    <div class="summary-grid">
      ${summaryCards
        .map(
          ([lbl, val], i) =>
            `<div class="summary-card${i === 0 ? ' highlight' : ''}"><div class="lbl">${esc(lbl)}</div><div class="val">${val}</div></div>`,
        )
        .join('')}
      <div class="summary-card highlight"><div class="lbl">Closing balance</div><div class="val">${inr(opts.closingBalance)}</div></div>
    </div>
    ${
      openBillRows
        ? `<div class="section">
      <h2>Open invoices (as on statement date)</h2>
      <table>
        <thead><tr><th>Bill</th><th>Date</th><th>Due</th><th>Total</th><th>Paid</th><th>Balance</th></tr></thead>
        <tbody>${openBillRows}</tbody>
      </table>
    </div>`
        : ''
    }
    <div class="section">
      <h2>Ledger transactions — sales, receipts, purchases, payments, rewards &amp; adjustments</h2>
      <table>
        <thead>
          <tr>
            <th>Date</th><th>Type</th><th>Source</th><th>Ref</th>
            <th>Debit</th><th>Credit</th><th>Balance</th><th>Notes</th>
          </tr>
        </thead>
        <tbody>${entryRows || '<tr><td colspan="8" style="text-align:center;padding:16px">No transactions in selected period</td></tr>'}</tbody>
        <tfoot>
          <tr>
            <td colspan="4">Period totals · ${opts.entries.length} entries</td>
            <td class="num">${inr(opts.totals.debit)}</td>
            <td class="num">${inr(opts.totals.credit)}</td>
            <td class="num">${inr(opts.closingBalance)}</td>
            <td></td>
          </tr>
        </tfoot>
      </table>
    </div>
    <div class="footer">
      <span>This is a computer-generated statement. Verify with books before relying for statutory purposes.</span>
      <span>${esc(opts.branding.legalName || '')} · ${esc(opts.generatedAt)}</span>
    </div>
  </div>
</body>
</html>`;
}
