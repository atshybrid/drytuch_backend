import { formatInr } from '@/lib/utils';
import { downloadCsv, openPdfReport, rowsToCsv } from '@/lib/csv-export';

export type BranchCashLedgerExportEntry = {
  entryDate: string;
  direction: string;
  amount: number;
  balanceAfter: number;
  sourceType: string;
  ledgerTagLabel?: string;
  refNo?: string;
  narration?: string;
};

export type BranchCashLedgerExportSummary = {
  branchName: string;
  branchCode: string;
  from: string;
  to: string;
  cashInSafe: number;
  periodIn: number;
  periodOut: number;
  periodNet: number;
  ledgerBookBalance?: number;
};

function formatDate(d: string) {
  return new Date(d).toLocaleDateString('en-IN');
}

function typeLabel(e: BranchCashLedgerExportEntry) {
  return e.ledgerTagLabel ?? e.sourceType.replace(/_/g, ' ');
}

function ledgerTableRows(entries: BranchCashLedgerExportEntry[]) {
  return entries.map((e) => [
    formatDate(e.entryDate),
    typeLabel(e),
    e.refNo ?? '',
    (e.narration ?? '').replace(/\s+/g, ' ').trim(),
    e.direction === 'IN' ? Number(e.amount) : '',
    e.direction === 'OUT' ? Number(e.amount) : '',
    Number(e.balanceAfter),
  ]);
}

const HEADERS = ['Date', 'Type', 'Ref', 'Narration', 'Cash in', 'Cash out', 'Balance'];

export function downloadBranchCashLedgerCsv(
  summary: BranchCashLedgerExportSummary,
  entries: BranchCashLedgerExportEntry[],
) {
  const meta = [
    `Branch cash ledger — ${summary.branchName} (${summary.branchCode})`,
    `Period: ${summary.from} to ${summary.to}`,
    `Cash in safe: ${summary.cashInSafe} (manager ledger)`,
    `Period IN: ${summary.periodIn} | OUT: ${summary.periodOut} | Net: ${summary.periodNet}`,
    '',
  ].join('\n');
  const csv = `${meta}\n${rowsToCsv(HEADERS, ledgerTableRows(entries))}`;
  const safeCode = summary.branchCode.replace(/[^\w-]+/g, '_');
  downloadCsv(csv, `branch-cash-${safeCode}-${summary.from}_${summary.to}.csv`);
}

/** UTF-8 BOM — opens cleanly in Microsoft Excel. */
export function downloadBranchCashLedgerExcel(
  summary: BranchCashLedgerExportSummary,
  entries: BranchCashLedgerExportEntry[],
) {
  const csv = rowsToCsv(HEADERS, ledgerTableRows(entries));
  const bom = '\uFEFF';
  const blob = new Blob([bom + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const safeCode = summary.branchCode.replace(/[^\w-]+/g, '_');
  a.download = `branch-cash-${safeCode}-${summary.from}_${summary.to}.xls`;
  a.click();
  URL.revokeObjectURL(url);
}

export function openBranchCashLedgerPdf(
  summary: BranchCashLedgerExportSummary,
  entries: BranchCashLedgerExportEntry[],
): boolean {
  const rows = entries
    .map((e) => {
      const cin = e.direction === 'IN' ? formatInr(e.amount) : '—';
      const cout = e.direction === 'OUT' ? formatInr(e.amount) : '—';
      return `<tr>
        <td>${formatDate(e.entryDate)}</td>
        <td>${typeLabel(e)}</td>
        <td>${e.refNo ?? '—'}</td>
        <td>${(e.narration ?? '—').slice(0, 120)}</td>
        <td class="num">${cin}</td>
        <td class="num">${cout}</td>
        <td class="num">${formatInr(e.balanceAfter)}</td>
      </tr>`;
    })
    .join('');

  const html = `
    <h1>Branch cash ledger</h1>
    <p class="meta">${summary.branchName} (${summary.branchCode}) · ${summary.from} to ${summary.to}</p>
    <p class="meta">Generated ${new Date().toLocaleString('en-IN')}</p>
    <table style="margin-bottom:16px">
      <tr><th>With branch manager (ledger)</th><td class="num">${formatInr(summary.cashInSafe)}</td>
          <th>Period net</th><td class="num">${formatInr(summary.periodNet)}</td></tr>
      <tr><th>Period cash IN</th><td class="num">${formatInr(summary.periodIn)}</td>
          <th>Period cash OUT</th><td class="num">${formatInr(summary.periodOut)}</td></tr>
      ${
        summary.ledgerBookBalance != null
          ? `<tr><th>Ledger book balance</th><td class="num" colspan="3">${formatInr(summary.ledgerBookBalance)}</td></tr>`
          : ''
      }
    </table>
    <table>
      <thead><tr><th>Date</th><th>Type</th><th>Ref</th><th>Narration</th><th>Cash in</th><th>Cash out</th><th>Balance</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="7">No entries in period</td></tr>'}</tbody>
    </table>
  `;

  return openPdfReport(`Cash ledger — ${summary.branchCode}`, html);
}
