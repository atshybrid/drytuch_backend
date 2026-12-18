import { formatInr } from '@/lib/utils';
import { openPdfReport } from '@/lib/csv-export';
import type { AgentBranchPaymentSalesPayload } from './agent-branch-payment-sales-result';

export function openBranchPaymentSalesPdf(data: AgentBranchPaymentSalesPayload): boolean {
  const period =
    data.from === data.to ? data.from : `${data.from} → ${data.to}`;
  const rows = data.byDate
    .map(
      (r) =>
        `<tr>
          <td>${r.date}</td>
          <td class="num">${formatInr(r.cash)}</td>
          <td class="num">${formatInr(r.upi)}</td>
          <td class="num">${formatInr(r.card)}</td>
          <td class="num">${formatInr(r.total)}</td>
          <td class="num">${r.billCount}</td>
        </tr>`,
    )
    .join('');

  const html = `
    <h1>Branch sales by payment mode</h1>
    <p class="meta">${data.branchName} (${data.branchCode}) · ${period}</p>
    <p class="meta">Generated ${new Date().toLocaleString('en-IN')}</p>
    <table style="margin-bottom:16px">
      <tr><th>Cash total</th><td class="num">${formatInr(data.totals.cash)}</td>
          <th>UPI total</th><td class="num">${formatInr(data.totals.upi)}</td></tr>
      <tr><th>Card/Bank total</th><td class="num">${formatInr(data.totals.card)}</td>
          <th>Grand total</th><td class="num"><strong>${formatInr(data.totals.total)}</strong></td></tr>
      <tr><th>Bills</th><td colspan="3">${data.totals.billCount}</td></tr>
    </table>
    <table>
      <thead><tr><th>Date</th><th>Cash</th><th>UPI</th><th>Card/Bank</th><th>Total</th><th>Bills</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="6">No sales</td></tr>'}</tbody>
    </table>
  `;
  return openPdfReport(`Sales ${data.branchCode} — ${period}`, html);
}
