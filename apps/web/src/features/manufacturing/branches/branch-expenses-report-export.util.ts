import { formatInr } from '@/lib/utils';
import { openPdfReport } from '@/lib/csv-export';
import { expenseReceiptHref } from '@/features/manufacturing/branches/branch-expense-form-mobile';

export type BranchExpenseExportRow = {
  id?: string;
  expenseNo: string;
  expenseDate: string;
  categoryLabel: string;
  amount: number;
  vendorName?: string | null;
  description?: string | null;
  paidVia?: string | null;
  approvalStatus?: string;
  receiptUrl?: string | null;
  receiptFileName?: string | null;
};

function formatDate(d: string) {
  return new Date(d.includes('T') ? d : `${d}T12:00:00`).toLocaleDateString('en-IN');
}

function statusLabel(s?: string) {
  if (s === 'APPROVED') return 'Approved';
  if (s === 'REJECTED') return 'Rejected';
  return 'Pending';
}

function isImageReceipt(url: string) {
  return /\.(jpe?g|png|webp|gif)(\?|$)/i.test(url) || /\/receipts\/.*\.(jpe?g|png|webp|gif)/i.test(url);
}

export function openBranchExpensesReportPdf(opts: {
  branchName: string;
  branchCode?: string;
  from: string;
  to: string;
  summary: {
    approvedTotal?: number;
    pendingTotal?: number;
    approvedCount?: number;
    pendingCount?: number;
  };
  rows: BranchExpenseExportRow[];
}): boolean {
  const sorted = [...opts.rows].sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));
  const tableRows = sorted
    .map((e) => {
      const receipt = e.receiptUrl ? 'Yes' : '—';
      return `<tr>
        <td class="mono">${e.expenseNo}</td>
        <td>${formatDate(e.expenseDate)}</td>
        <td>${statusLabel(e.approvalStatus)}</td>
        <td>${e.categoryLabel}</td>
        <td>${(e.vendorName ?? e.description ?? '—').slice(0, 80)}</td>
        <td>${e.paidVia ?? '—'}</td>
        <td class="num">${formatInr(e.amount)}</td>
        <td>${receipt}</td>
      </tr>`;
    })
    .join('');

  const withReceipts = sorted.filter((e) => e.receiptUrl);
  const receiptBlocks = withReceipts
    .map((e) => {
      const href = expenseReceiptHref(e.receiptUrl);
      if (!href) return '';
      const caption = `<strong>${e.expenseNo}</strong> · ${formatDate(e.expenseDate)} · ${formatInr(e.amount)} · ${e.categoryLabel}`;
      if (isImageReceipt(e.receiptUrl!)) {
        return `<figure class="receipt-fig">
          <figcaption>${caption}</figcaption>
          <img src="${href}" alt="Receipt ${e.expenseNo}" loading="lazy" />
        </figure>`;
      }
      return `<figure class="receipt-fig receipt-pdf">
        <figcaption>${caption}</figcaption>
        <p><a href="${href}" target="_blank" rel="noreferrer">${e.receiptFileName ?? 'Open PDF receipt'}</a></p>
      </figure>`;
    })
    .join('');

  const code = opts.branchCode ? ` (${opts.branchCode})` : '';
  const html = `
    <h1>Branch expense report</h1>
    <p class="meta">${opts.branchName}${code} · ${opts.from} to ${opts.to}</p>
    <p class="meta">Generated ${new Date().toLocaleString('en-IN')}</p>
    <table style="margin-bottom:16px; max-width:640px">
      <tr>
        <th>Approved total</th><td class="num">${formatInr(opts.summary.approvedTotal ?? 0)}</td>
        <th>Entries</th><td class="num">${opts.summary.approvedCount ?? 0}</td>
      </tr>
      <tr>
        <th>Pending total</th><td class="num">${formatInr(opts.summary.pendingTotal ?? 0)}</td>
        <th>Entries</th><td class="num">${opts.summary.pendingCount ?? 0}</td>
      </tr>
    </table>
    <h2 style="font-size:16px;margin:20px 0 8px">Expense lines</h2>
    <table>
      <thead><tr>
        <th>Ref no</th><th>Date</th><th>Status</th><th>Category</th><th>Vendor / note</th><th>Paid</th><th>Amount</th><th>Bill</th>
      </tr></thead>
      <tbody>${tableRows || '<tr><td colspan="8">No expenses in period</td></tr>'}</tbody>
    </table>
    ${
      receiptBlocks
        ? `<h2 style="font-size:16px;margin:28px 0 12px; page-break-before:auto">Attached bills &amp; photos</h2>
           <p class="meta">Each image is tagged with the expense reference number (expense no).</p>
           <div class="receipt-grid">${receiptBlocks}</div>`
        : '<p class="meta" style="margin-top:24px">No receipt attachments in this period.</p>'
    }
    <style>
      .mono { font-family: ui-monospace, monospace; font-size: 11px; }
      .receipt-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 16px; margin-top: 12px; }
      .receipt-fig { margin: 0; border: 1px solid #e7e5e4; border-radius: 8px; padding: 8px; break-inside: avoid; page-break-inside: avoid; }
      .receipt-fig figcaption { font-size: 11px; margin-bottom: 8px; line-height: 1.4; }
      .receipt-fig img { width: 100%; max-height: 320px; object-fit: contain; border-radius: 4px; background: #fafaf9; }
      .receipt-pdf { background: #fafaf9; min-height: 80px; display: flex; flex-direction: column; justify-content: center; }
      @media print {
        .receipt-fig { page-break-inside: avoid; }
        .receipt-grid { grid-template-columns: repeat(2, 1fr); }
      }
    </style>
  `;

  const safe = (opts.branchCode ?? opts.branchName).replace(/[^\w-]+/g, '_').slice(0, 40);
  return openPdfReport(`Expenses — ${safe}`, html);
}
