import type { AgentDeskPayload } from './manufacturing-agent-desk.service';

function csvEscape(v: string | number) {
  const s = String(v);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function agentDeskToCsv(desk: AgentDeskPayload): string {
  const header = [
    'Branch code',
    'Branch name',
    'GST company',
    'Bills',
    'Gross sales',
    'GST collected',
    'Gross profit',
    'Expenses',
    'Net profit',
  ];
  const rows = desk.branches.map((b) =>
    [
      b.code,
      b.name,
      b.legalEntityName ?? '',
      b.billCount,
      b.grossSales,
      b.taxCollected,
      b.grossProfit,
      b.expenses,
      b.netProfit,
    ]
      .map(csvEscape)
      .join(','),
  );
  const meta = [
    `# Period: ${desk.period.from} to ${desk.period.to} (IST)`,
    `# Scope: ${desk.scope.label}`,
    `# Totals: sales ${desk.totals.grossSales}, net profit ${desk.totals.netProfit}, bills ${desk.totals.billCount}`,
  ];
  return [...meta, header.join(','), ...rows].join('\n');
}

export function agentDeskToPrintHtml(desk: AgentDeskPayload): string {
  const period =
    desk.period.from === desk.period.to
      ? desk.period.from
      : `${desk.period.from} → ${desk.period.to}`;
  const rows = desk.branches
    .map(
      (b) => `<tr>
      <td>${escapeHtml(b.code)}</td>
      <td>${escapeHtml(b.name)}</td>
      <td>${escapeHtml(b.legalEntityName ?? '')}</td>
      <td class="num">${b.billCount}</td>
      <td class="num">₹${b.grossSales.toLocaleString('en-IN')}</td>
      <td class="num">₹${b.taxCollected.toLocaleString('en-IN')}</td>
      <td class="num">₹${b.netProfit.toLocaleString('en-IN')}</td>
    </tr>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Gumasta business agent — ${escapeHtml(period)}</title>
  <style>
    body { font-family: system-ui, sans-serif; color: #0e1d15; padding: 24px; }
    h1 { font-size: 1.25rem; margin: 0 0 8px; }
    .meta { color: #66786c; font-size: 0.875rem; margin-bottom: 20px; }
    .kpi { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 20px; }
    .kpi div { background: #e4f0e7; padding: 10px 14px; border-radius: 10px; font-size: 0.9rem; }
    table { width: 100%; border-collapse: collapse; font-size: 0.8rem; }
    th, td { border: 1px solid #e2e9df; padding: 8px; text-align: left; }
    th { background: #13251b; color: #fff; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .pdf-hint { margin-top: 24px; font-size: 0.75rem; color: #66786c; }
    @media print { .pdf-hint { display: none; } }
  </style>
</head>
<body>
  <h1>Gumasta business agent — branch P&amp;L</h1>
  <p class="meta">${escapeHtml(desk.scope.label)} · ${escapeHtml(period)} (IST)</p>
  <div class="kpi">
    <div>Sales <strong>₹${desk.totals.grossSales.toLocaleString('en-IN')}</strong></div>
    <div>Expenses <strong>₹${desk.totals.expenses.toLocaleString('en-IN')}</strong></div>
    <div>GST <strong>₹${desk.totals.taxCollected.toLocaleString('en-IN')}</strong></div>
    <div>Net profit <strong>₹${desk.totals.netProfit.toLocaleString('en-IN')}</strong></div>
    <div>Bills <strong>${desk.totals.billCount}</strong></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Code</th><th>Branch</th><th>GST company</th><th>Bills</th>
        <th>Sales</th><th>GST</th><th>Net profit</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <p class="pdf-hint">Print → Save as PDF to download this report.</p>
</body>
</html>`;
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
