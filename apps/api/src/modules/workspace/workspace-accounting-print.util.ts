import { round2 } from './workspace-financial.util';

type ReportData = {
  period: { from: string; to: string };
  property: { name?: string; gstin?: string | null; legalName?: string | null };
  summary: Record<string, number>;
  revenue: Record<string, number>;
  collections: Record<string, unknown>;
  expenses: Record<string, unknown>;
  profitLoss: Record<string, number>;
  gst: Record<string, number | string>;
  landlord: Record<string, unknown>;
  floorBreakdown: Array<Record<string, unknown>>;
  buildingBreakdown: Array<Record<string, unknown>>;
};

function esc(s: unknown) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function inr(n: number) {
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function buildFinancialReportHtml(data: ReportData): string {
  const s = data.summary;
  const pl = data.profitLoss;
  const gst = data.gst;
  const rev = data.revenue as Record<string, number>;
  const col = data.collections as { total?: number; byMethod?: Record<string, number> };
  const expByCat = (data.expenses as { byCategory?: Record<string, number> }).byCategory ?? {};
  const landlord = data.landlord as {
    leasedBuildings?: Array<Record<string, unknown>>;
    recordedRent?: number;
    scheduledRent?: number;
  };

  const floorRows = (data.floorBreakdown ?? [])
    .map(
      (f) =>
        `<tr>
          <td>Floor ${esc(f.floor)}</td>
          <td>${esc(f.units)}</td>
          <td class="num">${inr(Number(f.revenue ?? 0))}</td>
          <td class="num">${inr(Number(f.collected ?? 0))}</td>
          <td class="num">${inr(Number(f.due ?? 0))}</td>
        </tr>`,
    )
    .join('');

  const buildingRows = (data.buildingBreakdown ?? [])
    .map(
      (b) =>
        `<tr>
          <td>${esc(b.buildingName)}</td>
          <td>${esc(b.ownership)}</td>
          <td class="num">${inr(Number(b.revenue ?? 0))}</td>
          <td class="num">${inr(Number(b.collected ?? 0))}</td>
          <td class="num">${inr(Number(b.due ?? 0))}</td>
          <td class="num">${inr(Number(b.landlordRent ?? 0))}</td>
        </tr>`,
    )
    .join('');

  const expenseRows = Object.entries(expByCat)
    .map(([cat, amt]) => `<tr><td>${esc(cat)}</td><td class="num">${inr(Number(amt))}</td></tr>`)
    .join('');

  const methodRows = Object.entries(col.byMethod ?? {})
    .map(([m, amt]) => `<tr><td>${esc(m)}</td><td class="num">${inr(Number(amt))}</td></tr>`)
    .join('');

  const landlordRows = (landlord.leasedBuildings ?? [])
    .map(
      (b) =>
        `<tr>
          <td>${esc(b.name)}</td>
          <td>${esc(b.landlordName ?? '—')}</td>
          <td>${esc(b.landlordGstin ?? '—')}</td>
          <td>${b.landlordIssuesGstInvoice ? 'Landlord bills GST' : 'Landlord pays GST'}</td>
          <td class="num">${inr(Number(b.monthlyRent ?? 0))}</td>
          <td class="num">${inr(Number(b.inputGst ?? 0))}</td>
        </tr>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Financial Report ${esc(data.period.from)} – ${esc(data.period.to)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', system-ui, sans-serif; color: #0f172a; margin: 0; padding: 24px; font-size: 12px; }
    h1 { font-size: 20px; margin: 0 0 4px; color: #1e3a8a; }
    h2 { font-size: 14px; margin: 24px 0 8px; color: #1e40af; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
    .meta { color: #64748b; font-size: 11px; margin-bottom: 20px; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
    .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; }
    .card label { display: block; font-size: 10px; text-transform: uppercase; color: #64748b; letter-spacing: 0.05em; }
    .card strong { display: block; font-size: 16px; margin-top: 4px; }
    .card.warn strong { color: #b45309; }
    .card.ok strong { color: #047857; }
    .card.loss strong { color: #b91c1c; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; font-size: 10px; text-transform: uppercase; color: #475569; }
    td.num { text-align: right; font-variant-numeric: tabular-nums; }
    .pl-table td:last-child { text-align: right; font-weight: 600; }
    .note { font-size: 11px; color: #64748b; margin-top: 16px; padding: 12px; background: #fffbeb; border-radius: 8px; }
    @media print { body { padding: 12px; } .grid { grid-template-columns: repeat(2, 1fr); } }
  </style>
</head>
<body>
  <h1>Financial &amp; P&amp;L Report</h1>
  <p class="meta">
    ${esc(data.property.legalName || data.property.name)} · GSTIN ${esc(data.property.gstin || '—')} ·
    Period ${esc(data.period.from)} to ${esc(data.period.to)} · Generated ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
  </p>

  <div class="grid">
    <div class="card ok"><label>Revenue (accrual)</label><strong>${inr(Number(s.revenueTotal ?? 0))}</strong></div>
    <div class="card"><label>Collections</label><strong>${inr(Number(s.collectionsTotal ?? 0))}</strong></div>
    <div class="card warn"><label>Outstanding due</label><strong>${inr(Number(s.dueTotal ?? 0))}</strong></div>
    <div class="card ${Number(pl.netProfit ?? 0) >= 0 ? 'ok' : 'loss'}"><label>Net profit</label><strong>${inr(Number(pl.netProfit ?? 0))}</strong></div>
  </div>

  <h2>Profit &amp; Loss</h2>
  <table class="pl-table">
    <tr><td>Rent revenue</td><td class="num">${inr(Number(rev.rent ?? 0))}</td></tr>
    <tr><td>CAM / maintenance revenue</td><td class="num">${inr(Number(rev.maintenance ?? 0))}</td></tr>
    <tr><td>Power revenue</td><td class="num">${inr(Number(rev.power ?? 0))}</td></tr>
    <tr><td>Other revenue</td><td class="num">${inr(Number(rev.other ?? 0))}</td></tr>
    <tr><td><strong>Total revenue</strong></td><td class="num"><strong>${inr(Number(pl.totalRevenue ?? 0))}</strong></td></tr>
    <tr><td>Salaries</td><td class="num">(${inr(Number(pl.salaryExpense ?? 0))})</td></tr>
    <tr><td>Property maintenance (expense)</td><td class="num">(${inr(Number(pl.maintenanceExpense ?? 0))})</td></tr>
    <tr><td>Utilities</td><td class="num">(${inr(Number(pl.utilitiesExpense ?? 0))})</td></tr>
    <tr><td>Admin &amp; other</td><td class="num">(${inr(Number(pl.otherExpense ?? 0))})</td></tr>
    <tr><td>Landlord rent paid</td><td class="num">(${inr(Number(pl.landlordRentExpense ?? 0))})</td></tr>
    <tr><td><strong>Total expenses</strong></td><td class="num"><strong>(${inr(Number(pl.totalExpenses ?? 0))})</strong></td></tr>
    <tr><td><strong>Gross operating profit</strong></td><td class="num"><strong>${inr(Number(pl.grossOperatingProfit ?? 0))}</strong></td></tr>
    <tr><td><strong>Net profit / loss</strong></td><td class="num"><strong>${inr(Number(pl.netProfit ?? 0))}</strong></td></tr>
  </table>

  <h2>GST flow</h2>
  <table>
    <tr><th>Component</th><th class="num">Amount</th></tr>
    <tr><td>Output taxable (tenant invoices)</td><td class="num">${inr(Number(gst.outputTaxable ?? 0))}</td></tr>
    <tr><td>Output CGST + SGST + IGST</td><td class="num">${inr(Number(gst.outputTax ?? 0))}</td></tr>
    <tr><td>Input taxable (expenses + landlord)</td><td class="num">${inr(Number(gst.inputTaxable ?? 0))}</td></tr>
    <tr><td>Input CGST + SGST + IGST (ITC)</td><td class="num">${inr(Number(gst.inputTax ?? 0))}</td></tr>
    <tr><td><strong>Net GST liability (approx)</strong></td><td class="num"><strong>${inr(Number(gst.netLiability ?? 0))}</strong></td></tr>
  </table>
  <p class="note">${esc(gst.note ?? '')}</p>

  <h2>Collections by method</h2>
  <table>${methodRows || '<tr><td colspan="2">No collections in period</td></tr>'}</table>

  <h2>Expenses by category</h2>
  <table>${expenseRows || '<tr><td colspan="2">No expenses recorded</td></tr>'}</table>

  <h2>Floor-wise performance</h2>
  <table>
    <thead><tr><th>Floor</th><th>Units</th><th>Revenue</th><th>Collected</th><th>Due</th></tr></thead>
    <tbody>${floorRows || '<tr><td colspan="5">No data</td></tr>'}</tbody>
  </table>

  <h2>Building-wise performance</h2>
  <table>
    <thead><tr><th>Building</th><th>Ownership</th><th>Revenue</th><th>Collected</th><th>Due</th><th>Landlord rent</th></tr></thead>
    <tbody>${buildingRows || '<tr><td colspan="6">No data</td></tr>'}</tbody>
  </table>

  <h2>Landlord / lease-upstream</h2>
  <p class="meta">Recorded landlord rent: ${inr(Number(landlord.recordedRent ?? 0))} · Scheduled (leased buildings): ${inr(Number(landlord.scheduledRent ?? 0))}</p>
  <table>
    <thead><tr><th>Building</th><th>Landlord</th><th>GSTIN</th><th>GST treatment</th><th>Monthly rent</th><th>Input GST</th></tr></thead>
    <tbody>${landlordRows || '<tr><td colspan="6">No leased buildings configured</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}

export function round2Export(n: number) {
  return round2(n);
}
