import { formatInr } from '@/lib/utils';
import { openPrintReport } from '@/lib/csv-export';

export type ExaminationCashBill = {
  billDate?: string;
  billNo: string;
  customerName?: string;
  paymentMode?: string;
  grandTotal?: number;
  cashCollected: number;
  receiptNo?: string;
  soldByName?: string | null;
};

export type ExaminationLedgerLine = {
  entryDate: string;
  direction: string;
  amount: number;
  balanceAfter?: number;
  sourceType: string;
  refNo?: string;
  narration?: string;
};

export type ExaminationExpense = {
  expenseDate: string;
  expenseNo?: string;
  amount: number;
  paidVia?: string | null;
  approvalStatus?: string;
  description?: string | null;
};

export function cashCollectedFromSaleBill(bill: {
  paymentMode?: string;
  grandTotal?: number;
  amountPaid?: number;
  payments?: Array<{ paymentMode?: string | null; amount: number; receiptNo?: string }>;
}): { cash: number; receiptNo?: string } {
  const payments = bill.payments ?? [];
  if (payments.length) {
    const cashLines = payments.filter((p) => String(p.paymentMode ?? '').toUpperCase() === 'CASH');
    const cash = cashLines.reduce((s, p) => s + Number(p.amount ?? 0), 0);
    return { cash, receiptNo: cashLines[0]?.receiptNo };
  }
  if (String(bill.paymentMode ?? '').toUpperCase() === 'CASH') {
    return { cash: Number(bill.amountPaid ?? bill.grandTotal ?? 0) };
  }
  return { cash: 0 };
}

function computedLedgerNet(lines: ExaminationLedgerLine[]): number {
  return lines.reduce(
    (s, e) => s + (e.direction === 'IN' ? Number(e.amount) : -Number(e.amount)),
    0,
  );
}

/** Replay period lines in date order → correct balance after each row (ignores bad balance_after in DB). */
export function buildExaminationLedgerDisplay(
  lines: ExaminationLedgerLine[],
  ledgerBookBalance: number,
): Array<
  ExaminationLedgerLine & {
    periodMovement: number;
    balanceCalculated: number;
    storedBalanceMismatch: boolean;
  }
> {
  const sorted = [...lines].sort(
    (a, b) =>
      String(a.entryDate).localeCompare(String(b.entryDate)) ||
      String(a.refNo ?? '').localeCompare(String(b.refNo ?? '')),
  );
  const periodNet = computedLedgerNet(sorted);
  const openingBeforePeriod = round2(ledgerBookBalance - periodNet);
  let periodMovement = 0;
  return sorted.map((e) => {
    const delta = e.direction === 'IN' ? Number(e.amount) : -Number(e.amount);
    periodMovement = round2(periodMovement + delta);
    const balanceCalculated = round2(openingBeforePeriod + periodMovement);
    const stored = e.balanceAfter != null ? Number(e.balanceAfter) : null;
    const storedBalanceMismatch =
      stored != null && Math.abs(stored - balanceCalculated) >= 0.01;
    return {
      ...e,
      periodMovement,
      balanceCalculated,
      storedBalanceMismatch,
    };
  });
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function openBranchCashExaminationPdf(opts: {
  branchName: string;
  branchCode: string;
  from: string;
  to: string;
  employeeName?: string;
  employeeMobile?: string;
  employeeCode?: string;
  issueNote?: string;
  physicalCashDeclared?: number | null;
  cashInSafe: number;
  ledgerBookBalance: number;
  periodCashIn: number;
  periodCashOut: number;
  ledgerLines: ExaminationLedgerLine[];
  cashBills: ExaminationCashBill[];
  expenses: ExaminationExpense[];
}): boolean {
  const cashBillTotal = opts.cashBills.reduce((s, b) => s + b.cashCollected, 0);
  const periodNet = opts.periodCashIn - opts.periodCashOut;
  const periodNetFromLines = computedLedgerNet(opts.ledgerLines);
  const displayLines = buildExaminationLedgerDisplay(opts.ledgerLines, opts.ledgerBookBalance);
  const openingBeforePeriod = round2(opts.ledgerBookBalance - periodNetFromLines);
  const storedMismatchCount = displayLines.filter((d) => d.storedBalanceMismatch).length;

  const physical = opts.physicalCashDeclared;
  const shortage =
    physical != null && physical >= 0
      ? Math.round((opts.cashInSafe - physical) * 100) / 100
      : null;

  const billRows = opts.cashBills
    .map(
      (b) =>
        `<tr>
          <td>${String(b.billDate ?? '').slice(0, 10)}</td>
          <td>${b.billNo}</td>
          <td>${b.customerName ?? '—'}</td>
          <td>${b.paymentMode ?? '—'}</td>
          <td class="num">${formatInr(b.cashCollected)}</td>
          <td>${b.receiptNo ?? '—'}</td>
          <td>${b.soldByName ?? '—'}</td>
        </tr>`,
    )
    .join('');

  let run = 0;
  const ledgerRows = displayLines
    .map((e) => {
      const delta = e.direction === 'IN' ? Number(e.amount) : -Number(e.amount);
      run = round2(run + delta);
      const inCell = e.direction === 'IN' ? formatInr(e.amount) : '—';
      const outCell = e.direction === 'OUT' ? formatInr(e.amount) : '—';
      const storedCell =
        e.balanceAfter != null
          ? `${formatInr(e.balanceAfter)}${e.storedBalanceMismatch ? ' ⚠' : ''}`
          : '—';
      return `<tr>
          <td>${String(e.entryDate).slice(0, 10)}</td>
          <td>${e.direction}</td>
          <td>${e.sourceType.replace(/_/g, ' ')}</td>
          <td>${e.refNo ?? '—'}</td>
          <td>${(e.narration ?? '—').slice(0, 80)}</td>
          <td class="num in">${inCell}</td>
          <td class="num out">${outCell}</td>
          <td class="num"><strong>${formatInr(e.balanceCalculated)}</strong></td>
          <td class="num">${formatInr(e.periodMovement)}</td>
          <td class="num muted">${storedCell}</td>
        </tr>`;
    })
    .join('');

  const openingRow = `<tr class="opening">
      <td colspan="5"><strong>Opening cash before ${opts.from}</strong> (safe balance at start of this report period)</td>
      <td class="num">—</td>
      <td class="num">—</td>
      <td class="num"><strong>${formatInr(openingBeforePeriod)}</strong></td>
      <td class="num">₹0</td>
      <td class="num">—</td>
    </tr>`;

  const expRows = opts.expenses
    .map(
      (e) =>
        `<tr>
          <td>${String(e.expenseDate).slice(0, 10)}</td>
          <td>${e.expenseNo ?? '—'}</td>
          <td>${e.paidVia ?? '—'}</td>
          <td>${e.approvalStatus ?? '—'}</td>
          <td class="num">${formatInr(e.amount)}</td>
          <td>${(e.description ?? '—').slice(0, 60)}</td>
        </tr>`,
    )
    .join('');

  const subjectBlock = opts.employeeName
    ? `<p class="meta"><strong>Employee under review:</strong> ${opts.employeeName}${
        opts.employeeCode ? ` (${opts.employeeCode})` : ''
      }${opts.employeeMobile ? ` · ${opts.employeeMobile}` : ''}</p>`
    : '';

  const issueBlock = opts.issueNote
    ? `<p class="meta"><strong>Issue note:</strong> ${opts.issueNote}</p>`
    : '';

  const physicalBlock =
    physical != null && physical >= 0
      ? `<tr><th>Physical cash declared (employee)</th><td class="num">${formatInr(physical)}</td>
          <th>Gap vs cash in safe (app)</th><td class="num" style="color:${shortage && shortage > 0 ? '#b91c1c' : '#047857'}">${shortage != null ? formatInr(shortage) : '—'}</td></tr>`
      : '';

  const html = `
    <div class="pdf-hint">Use <strong>Print → Save as PDF</strong> — owner / audit copy.</div>
    <h1>Cash examination report</h1>
    <p class="meta">${opts.branchName} (${opts.branchCode}) · Period ${opts.from} to ${opts.to}</p>
    <p class="meta">Generated ${new Date().toLocaleString('en-IN')} · Cofoods / Vedic Hivery ERP</p>
    ${subjectBlock}
    ${issueBlock}
    <table style="margin:16px 0">
      <tr><th>Cash IN (ledger, period)</th><td class="num">${formatInr(opts.periodCashIn)}</td>
          <th>Cash OUT (ledger, period)</th><td class="num">${formatInr(opts.periodCashOut)}</td></tr>
      <tr><th>Period net (IN − OUT)</th><td class="num"><strong>${formatInr(periodNet)}</strong></td>
          <th>Cash sales (bills, cash portion)</th><td class="num">${formatInr(cashBillTotal)}</td></tr>
      <tr><th>Cash in safe (app, manager)</th><td class="num"><strong>${formatInr(opts.cashInSafe)}</strong></td>
          <th>Ledger total (IN − OUT, all dates)</th><td class="num">${formatInr(opts.ledgerBookBalance)}</td></tr>
      <tr><th>Opening cash before period</th><td class="num">${formatInr(openingBeforePeriod)}</td>
          <th>Closing after period lines</th><td class="num"><strong>${formatInr(openingBeforePeriod + periodNetFromLines)}</strong></td></tr>
      ${physicalBlock}
      ${
        Math.abs(periodNetFromLines - periodNet) >= 0.01
          ? `<tr><th colspan="4" style="color:#b45309">Note: period net from lines ${formatInr(periodNetFromLines)} vs summary ${formatInr(periodNet)}.</th></tr>`
          : storedMismatchCount > 0
            ? `<tr><th colspan="4" style="color:#b45309">Note: ${storedMismatchCount} row(s) — old stored balance in DB (⚠ column) disagrees with recalculated balance. Use <strong>Balance after row</strong> column.</th></tr>`
            : ''
      }
    </table>
    <div class="legend" style="margin:12px 0;padding:12px;background:#f8faf8;border:1px solid #e2e9df;border-radius:8px;font-size:12px;line-height:1.5">
      <p style="margin:0 0 8px;font-weight:700">How to read section 2 (cash book)</p>
      <ul style="margin:0;padding-left:18px">
        <li><strong>IN ₹ / OUT ₹</strong> — Money into or out of branch <em>cash</em> ledger. OUT (expense, bank deposit) reduces safe cash; it is not “negative balance”, it is money leaving the drawer.</li>
        <li><strong>Balance after row</strong> — Correct running safe total after this line (opening before period + all IN − OUT through this date). Should match physical cash if books are clean.</li>
        <li><strong>Period movement</strong> — Net change <em>only within ${opts.from} – ${opts.to}</em>, starting from ₹0. OUT reduces this column (e.g. −₹470 expense → movement drops by 470).</li>
        <li><strong>Stored (DB, old)</strong> — Legacy system column; ⚠ means it was wrong (often backdated expense). Ignore when ⚠ appears.</li>
      </ul>
    </div>
    <h2 style="font-size:15px;margin:20px 0 8px">1. Cash sales bills (cash collected only)</h2>
    <table><thead><tr><th>Date</th><th>Bill</th><th>Customer</th><th>Mode</th><th>Cash ₹</th><th>Receipt</th><th>Sold by</th></tr></thead>
    <tbody>${billRows || '<tr><td colspan="7">No cash bills in period</td></tr>'}</tbody></table>
    <h2 style="font-size:15px;margin:20px 0 8px">2. Cash book — date-wise IN / OUT</h2>
    <table><thead><tr>
      <th>Date</th><th>Dir</th><th>Type</th><th>Ref</th><th>Detail</th>
      <th>IN ₹</th><th>OUT ₹</th>
      <th>Balance after row</th><th>Period movement</th><th>Stored (DB)</th>
    </tr></thead>
    <tbody>${openingRow}${ledgerRows || '<tr><td colspan="10">No ledger lines</td></tr>'}</tbody></table>
    <h2 style="font-size:15px;margin:20px 0 8px">3. Branch expenses (period)</h2>
    <table><thead><tr><th>Date</th><th>No.</th><th>Paid via</th><th>Status</th><th>Amount</th><th>Description</th></tr></thead>
    <tbody>${expRows || '<tr><td colspan="6">No expenses</td></tr>'}</tbody></table>
    <p class="meta" style="margin-top:24px">This report is for internal examination only. UPI/card sales are excluded from cash sections. Reconcile each receipt line with physical notes before concluding shortage or surplus.</p>
  `;

  return openPrintReport(`Cash examination — ${opts.branchCode}`, html);
}
