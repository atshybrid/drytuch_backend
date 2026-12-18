import { formatInr } from '@/lib/utils';
import { openPdfReport, openPrintReport } from '@/lib/csv-export';

export function printBranchPlReport(opts: {
  branchName: string;
  period: { from: string; to: string };
  pl: Record<string, unknown>;
}) {
  const revenue = (opts.pl.revenue ?? {}) as Record<string, number>;
  const expenses = (opts.pl.expenses ?? {}) as Record<string, number>;
  const rows = [
    ['Gross sales', formatInr(revenue.grossSales ?? 0)],
    ['Taxable sales', formatInr(revenue.taxableSales ?? 0)],
    ['COGS', formatInr(Number(opts.pl.cogs ?? 0))],
    ['Gross profit', formatInr(Number(opts.pl.grossProfit ?? 0))],
    ['Staff incentives', formatInr(expenses.incentives ?? 0)],
    ['Partner commission', formatInr(expenses.partnerCommission ?? 0)],
    ['Audit deductions', formatInr(expenses.auditDeductions ?? 0)],
    ['Branch expenses', formatInr(expenses.branchExpenses ?? 0)],
    ['Net branch profit', formatInr(Number(opts.pl.netBranchProfit ?? 0))],
  ];

  const body = `
    <h1>Branch P&amp;L — ${opts.branchName}</h1>
    <p class="meta">${opts.period.from} → ${opts.period.to}</p>
    <table>
      <thead><tr><th>Item</th><th class="num">Amount</th></tr></thead>
      <tbody>${rows.map(([a, b]) => `<tr><td>${a}</td><td class="num">${b}</td></tr>`).join('')}</tbody>
    </table>
    <p class="meta" style="margin-top:16px">${String(opts.pl.note ?? '')}</p>
  `;
  return openPrintReport(`Branch P&L — ${opts.branchName}`, body);
}

export function pdfBranchPlReport(opts: Parameters<typeof printBranchPlReport>[0]) {
  const revenue = (opts.pl.revenue ?? {}) as Record<string, number>;
  const expenses = (opts.pl.expenses ?? {}) as Record<string, number>;
  const rows = [
    ['Gross sales', formatInr(revenue.grossSales ?? 0)],
    ['Taxable sales', formatInr(revenue.taxableSales ?? 0)],
    ['COGS', formatInr(Number(opts.pl.cogs ?? 0))],
    ['Gross profit', formatInr(Number(opts.pl.grossProfit ?? 0))],
    ['Staff incentives', formatInr(expenses.incentives ?? 0)],
    ['Partner commission', formatInr(expenses.partnerCommission ?? 0)],
    ['Audit deductions', formatInr(expenses.auditDeductions ?? 0)],
    ['Branch expenses', formatInr(expenses.branchExpenses ?? 0)],
    ['Net branch profit', formatInr(Number(opts.pl.netBranchProfit ?? 0))],
  ];
  const body = `
    <h1>Branch P&amp;L — ${opts.branchName}</h1>
    <p class="meta">${opts.period.from} → ${opts.period.to}</p>
    <table>
      <thead><tr><th>Item</th><th class="num">Amount</th></tr></thead>
      <tbody>${rows.map(([a, b]) => `<tr><td>${a}</td><td class="num">${b}</td></tr>`).join('')}</tbody>
    </table>
    <p class="meta" style="margin-top:16px">${String(opts.pl.note ?? '')}</p>
  `;
  return openPdfReport(`Branch P&L — ${opts.branchName}`, body);
}

export function printBranchAuditReport(opts: {
  branchName: string;
  auditDate: string;
  auditor?: string;
  status: string;
  lines: Array<{
    productName: string;
    systemQty: number;
    physicalQty: number;
    varianceQty: number;
    varianceType?: string;
    varianceValue: number;
    deductionAmount: number;
  }>;
  totalVariance: number;
  totalDeduction: number;
}) {
  const body = `
    <h1>Stock audit — ${opts.branchName}</h1>
    <p class="meta">${opts.auditDate} · ${opts.auditor ?? ''} · ${opts.status}</p>
    <table>
      <thead>
        <tr>
          <th>Product</th><th class="num">System</th><th class="num">Physical</th>
          <th class="num">Variance</th><th>Type</th><th class="num">Value</th><th class="num">Deduction</th>
        </tr>
      </thead>
      <tbody>
        ${opts.lines
          .map(
            (l) => `<tr>
          <td>${l.productName}</td>
          <td class="num">${l.systemQty}</td>
          <td class="num">${l.physicalQty}</td>
          <td class="num">${l.varianceQty}</td>
          <td>${l.varianceType ?? '—'}</td>
          <td class="num">${formatInr(l.varianceValue)}</td>
          <td class="num">${formatInr(l.deductionAmount)}</td>
        </tr>`,
          )
          .join('')}
      </tbody>
    </table>
    <p class="meta" style="margin-top:12px">
      Total variance: ${formatInr(opts.totalVariance)} · Deductions: ${formatInr(opts.totalDeduction)}
    </p>
  `;
  return openPrintReport(`Stock audit — ${opts.branchName}`, body);
}

export function pdfBranchAuditReport(opts: Parameters<typeof printBranchAuditReport>[0]) {
  const body = `
    <h1>Stock audit — ${opts.branchName}</h1>
    <p class="meta">${opts.auditDate} · ${opts.auditor ?? ''} · ${opts.status}</p>
    <table>
      <thead>
        <tr>
          <th>Product</th><th class="num">System</th><th class="num">Physical</th>
          <th class="num">Variance</th><th>Type</th><th class="num">Value</th><th class="num">Deduction</th>
        </tr>
      </thead>
      <tbody>
        ${opts.lines
          .map(
            (l) => `<tr>
          <td>${l.productName}</td>
          <td class="num">${l.systemQty}</td>
          <td class="num">${l.physicalQty}</td>
          <td class="num">${l.varianceQty}</td>
          <td>${l.varianceType ?? '—'}</td>
          <td class="num">${formatInr(l.varianceValue)}</td>
          <td class="num">${formatInr(l.deductionAmount)}</td>
        </tr>`,
          )
          .join('')}
      </tbody>
    </table>
    <p class="meta" style="margin-top:12px">
      Total variance: ${formatInr(opts.totalVariance)} · Deductions: ${formatInr(opts.totalDeduction)}
    </p>
  `;
  return openPdfReport(`Stock audit — ${opts.branchName}`, body);
}

export function printBranchPerformanceReport(opts: {
  period: { from: string; to: string };
  branches: Array<Record<string, unknown>>;
  summary: Record<string, number>;
}) {
  const body = `
    <h1>Branch performance</h1>
    <p class="meta">${opts.period.from} → ${opts.period.to}</p>
    <table>
      <thead>
        <tr>
          <th>Branch</th><th class="num">Bills</th><th class="num">Sales</th>
          <th class="num">Gross profit</th><th class="num">Expenses</th><th class="num">Net</th>
        </tr>
      </thead>
      <tbody>
        ${opts.branches
          .map(
            (b) => `<tr>
          <td>${String(b.name)} (${String(b.code)})</td>
          <td class="num">${Number(b.billCount ?? 0)}</td>
          <td class="num">${formatInr(Number(b.grossSales ?? 0))}</td>
          <td class="num">${formatInr(Number(b.grossProfit ?? 0))}</td>
          <td class="num">${formatInr(Number(b.expenses ?? 0))}</td>
          <td class="num">${formatInr(Number(b.netBranchProfit ?? 0))}</td>
        </tr>`,
          )
          .join('')}
      </tbody>
    </table>
    <p class="meta" style="margin-top:12px">
      Total net: ${formatInr(opts.summary.netProfit ?? 0)} across ${opts.summary.branchCount ?? 0} branches
    </p>
  `;
  return openPrintReport('Branch performance', body);
}

export function pdfBranchPerformanceReport(opts: Parameters<typeof printBranchPerformanceReport>[0]) {
  const body = `
    <h1>Branch performance</h1>
    <p class="meta">${opts.period.from} → ${opts.period.to}</p>
    <table>
      <thead>
        <tr>
          <th>Branch</th><th class="num">Bills</th><th class="num">Sales</th>
          <th class="num">Gross profit</th><th class="num">Expenses</th><th class="num">Net</th>
        </tr>
      </thead>
      <tbody>
        ${opts.branches
          .map(
            (b) => `<tr>
          <td>${String(b.name)} (${String(b.code)})</td>
          <td class="num">${Number(b.billCount ?? 0)}</td>
          <td class="num">${formatInr(Number(b.grossSales ?? 0))}</td>
          <td class="num">${formatInr(Number(b.grossProfit ?? 0))}</td>
          <td class="num">${formatInr(Number(b.expenses ?? 0))}</td>
          <td class="num">${formatInr(Number(b.netBranchProfit ?? 0))}</td>
        </tr>`,
          )
          .join('')}
      </tbody>
    </table>
    <p class="meta" style="margin-top:12px">
      Total net: ${formatInr(opts.summary.netProfit ?? 0)} across ${opts.summary.branchCount ?? 0} branches
    </p>
  `;
  return openPdfReport('Branch performance', body);
}

export function printBranchCommissionStatement(opts: {
  branchName: string;
  partnerName?: string;
  periodMonth: string;
  statement: Record<string, unknown>;
}) {
  const s = opts.statement;
  const rows = [
    ['Gross sales (excl. tax)', formatInr(Number(s.grossSales ?? 0))],
    ['COGS', formatInr(Number(s.cogs ?? 0))],
    ['Branch expenses', formatInr(Number(s.expenses ?? 0))],
    ['Net profit', formatInr(Number(s.netProfit ?? 0))],
    [`Commission @ ${Number(s.commissionPct ?? 0)}%`, formatInr(Number(s.commissionAmount ?? 0))],
    [`TDS u/s ${String(s.tdsSection ?? '194H')} @ ${Number(s.tdsRatePct ?? 0)}%`, formatInr(Number(s.tdsAmount ?? 0))],
    ['Net payable to partner', formatInr(Number(s.netPayable ?? 0))],
  ];
  const body = `
    <h1>Partner commission statement</h1>
    <p class="meta">${opts.branchName} · ${opts.partnerName ?? 'Channel partner'} · ${opts.periodMonth}</p>
    ${s.partnerPan ? `<p class="meta">PAN: ${String(s.partnerPan)}</p>` : ''}
    <table>
      <thead><tr><th>Item</th><th class="num">Amount</th></tr></thead>
      <tbody>${rows.map(([a, b]) => `<tr><td>${a}</td><td class="num">${b}</td></tr>`).join('')}</tbody>
    </table>
    <p class="meta" style="margin-top:16px">${String(s.note ?? '')}</p>
  `;
  return openPrintReport(`Commission — ${opts.branchName} — ${opts.periodMonth}`, body);
}

export function pdfBranchCommissionStatement(opts: Parameters<typeof printBranchCommissionStatement>[0]) {
  const s = opts.statement;
  const rows = [
    ['Gross sales (excl. tax)', formatInr(Number(s.grossSales ?? 0))],
    ['COGS', formatInr(Number(s.cogs ?? 0))],
    ['Branch expenses', formatInr(Number(s.expenses ?? 0))],
    ['Net profit', formatInr(Number(s.netProfit ?? 0))],
    [`Commission @ ${Number(s.commissionPct ?? 0)}%`, formatInr(Number(s.commissionAmount ?? 0))],
    [`TDS u/s ${String(s.tdsSection ?? '194H')} @ ${Number(s.tdsRatePct ?? 0)}%`, formatInr(Number(s.tdsAmount ?? 0))],
    ['Net payable to partner', formatInr(Number(s.netPayable ?? 0))],
  ];
  const body = `
    <h1>Partner commission statement</h1>
    <p class="meta">${opts.branchName} · ${opts.partnerName ?? 'Channel partner'} · ${opts.periodMonth}</p>
    ${s.partnerPan ? `<p class="meta">PAN: ${String(s.partnerPan)}</p>` : ''}
    <table>
      <thead><tr><th>Item</th><th class="num">Amount</th></tr></thead>
      <tbody>${rows.map(([a, b]) => `<tr><td>${a}</td><td class="num">${b}</td></tr>`).join('')}</tbody>
    </table>
    <p class="meta" style="margin-top:16px">${String(s.note ?? '')}</p>
  `;
  return openPdfReport(`Commission — ${opts.branchName} — ${opts.periodMonth}`, body);
}
