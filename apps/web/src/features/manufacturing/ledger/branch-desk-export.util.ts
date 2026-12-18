import { formatInr } from '@/lib/utils';
import { openPrintReport } from '@/lib/csv-export';

type ExportBill = {
  billNo: string;
  billDate?: string;
  customerName?: string;
  soldByName?: string | null;
  paymentMode?: string;
  paymentLabel?: string;
  grandTotal?: number;
};

type ExportExpense = {
  expenseDate: string;
  expenseNo?: string;
  categoryLabel?: string;
  amount: number;
  submittedBy?: string | null;
  approvalStatus?: string;
};

type ExportLedger = {
  entryDate: string;
  sourceType: string;
  refNo?: string;
  narration?: string;
  direction: string;
  amount: number;
};

type ExportStaff = {
  staffName: string;
  employeeCode?: string;
  billCount: number;
  grandTotal: number;
};

export function openBranchDailyBookPdf(opts: {
  branchName: string;
  branchCode: string;
  from: string;
  to: string;
  salesTotal: number;
  billCount: number;
  expensesApproved: number;
  expensesPending: number;
  netProfit: number;
  grossProfit: number;
  cashInDrawer: number;
  cashPeriodNet?: number;
  ledgerIn: number;
  ledgerOut: number;
  avgExpensePerDay: number;
  bills: ExportBill[];
  expenses: ExportExpense[];
  ledger: ExportLedger[];
  byStaff: ExportStaff[];
}): boolean {
  const billRows = opts.bills
    .map(
      (b) =>
        `<tr>
          <td>${b.billNo}</td>
          <td>${b.billDate ?? '—'}</td>
          <td>${b.soldByName ?? '—'}</td>
          <td>${b.customerName ?? '—'}</td>
          <td>${b.paymentLabel ?? b.paymentMode ?? '—'}</td>
          <td class="num">${formatInr(Number(b.grandTotal ?? 0))}</td>
        </tr>`,
    )
    .join('');

  const staffRows = opts.byStaff
    .map(
      (s) =>
        `<tr>
          <td>${s.staffName}${s.employeeCode ? ` (${s.employeeCode})` : ''}</td>
          <td class="num">${s.billCount}</td>
          <td class="num">${formatInr(s.grandTotal)}</td>
        </tr>`,
    )
    .join('');

  const expRows = opts.expenses
    .map(
      (e) =>
        `<tr>
          <td>${e.expenseDate}</td>
          <td>${e.expenseNo ?? '—'}</td>
          <td>${e.categoryLabel ?? '—'}</td>
          <td>${e.submittedBy ?? '—'}</td>
          <td class="num">${formatInr(e.amount)}</td>
        </tr>`,
    )
    .join('');

  const ledgerRows = opts.ledger
    .map((e) => {
      const amt =
        e.direction === 'IN'
          ? `+${formatInr(e.amount)}`
          : `−${formatInr(e.amount)}`;
      return `<tr>
          <td>${String(e.entryDate).slice(0, 10)}</td>
          <td>${e.sourceType.replace(/_/g, ' ')}</td>
          <td>${e.refNo ?? '—'}</td>
          <td>${e.narration ?? '—'}</td>
          <td class="num">${amt}</td>
        </tr>`;
    })
    .join('');

  const html = `
    <div class="pdf-hint">Use <strong>Print → Save as PDF</strong> for owner copy.</div>
    <h1>Branch daily book — ${opts.branchName} (${opts.branchCode})</h1>
    <p class="meta">Period ${opts.from} to ${opts.to} · Generated ${new Date().toLocaleString('en-IN')}</p>
    <table style="margin-bottom:16px">
      <tr><th>Sales (${opts.billCount} bills)</th><td class="num">${formatInr(opts.salesTotal)}</td>
          <th>Approved expenses</th><td class="num">${formatInr(opts.expensesApproved)}</td></tr>
      <tr><th>Est. net branch profit</th><td class="num"><strong>${formatInr(opts.netProfit)}</strong></td>
          <th>Avg expense / day</th><td class="num">${formatInr(opts.avgExpensePerDay)}</td></tr>
      <tr><th>Gross profit (est.)</th><td class="num">${formatInr(opts.grossProfit)}</td>
          <th>Pending expenses</th><td class="num">${formatInr(opts.expensesPending)}</td></tr>
      <tr><th>Cash net (period, ledger)</th><td class="num">${formatInr(opts.cashPeriodNet ?? 0)}</td>
          <th>Cash in safe (ledger)</th><td class="num">${formatInr(opts.cashInDrawer)}</td></tr>
      <tr><th>Day book in / out (all)</th><td class="num" colspan="3">${formatInr(opts.ledgerIn)} / ${formatInr(opts.ledgerOut)}</td></tr>
    </table>
    <h2 style="font-size:16px;margin:16px 0 8px">Sales by staff</h2>
    <table><thead><tr><th>Staff</th><th>Bills</th><th>Amount</th></tr></thead>
    <tbody>${staffRows || '<tr><td colspan="3">No sales</td></tr>'}</tbody></table>
    <h2 style="font-size:16px;margin:16px 0 8px">Sales bills</h2>
    <table><thead><tr><th>Bill</th><th>Date</th><th>Sold by</th><th>Customer</th><th>Mode</th><th>Amount</th></tr></thead>
    <tbody>${billRows || '<tr><td colspan="6">No bills</td></tr>'}</tbody></table>
    <h2 style="font-size:16px;margin:16px 0 8px">Branch expenses (approved)</h2>
    <table><thead><tr><th>Date</th><th>No.</th><th>Category</th><th>Submitted by</th><th>Amount</th></tr></thead>
    <tbody>${expRows || '<tr><td colspan="5">No expenses</td></tr>'}</tbody></table>
    <h2 style="font-size:16px;margin:16px 0 8px">Money movement (cash book)</h2>
    <table><thead><tr><th>Date</th><th>Type</th><th>Ref</th><th>Narration</th><th>In/Out</th></tr></thead>
    <tbody>${ledgerRows || '<tr><td colspan="5">No entries</td></tr>'}</tbody></table>
    <p class="meta" style="margin-top:20px">P&amp;L figures are operational estimates (COGS from transfer cost). Confirm with accounts before tax filing.</p>
  `;

  return openPrintReport(`Branch book — ${opts.branchCode}`, html);
}
