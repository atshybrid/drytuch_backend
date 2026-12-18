import { formatInr } from './format';

/** Lightweight payslip HTML for expo-print (mirrors web payslip breakdown). */
export function buildMobilePayslipHtml(
  companyName: string,
  run: { periodFrom: string; periodTo: string; status: string },
  line: Record<string, unknown>,
  employee?: Record<string, unknown>,
) {
  const emp = employee ?? (line.employee as Record<string, unknown>) ?? {};
  const basic = Number(line.salaryBasic ?? line.baseAmount ?? 0);
  const hra = Number(line.salaryHra ?? 0);
  const ta = Number(line.salaryTa ?? 0);
  const da = Number(line.salaryDa ?? 0);
  const branchInc = Number(line.branchIncentive ?? 0);
  const otherInc = Number(line.incentives ?? 0);
  const tds = Number(line.tdsDeduction ?? 0);
  const pf = Number(line.pfDeduction ?? 0);
  const esi = Number(line.esiDeduction ?? 0);
  const net = Number(line.netPay ?? 0);

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>
  body{font-family:system-ui;padding:20px;color:#1c1917}
  h1{font-size:18px;margin:0 0 4px} .muted{color:#78716c;font-size:12px}
  table{width:100%;border-collapse:collapse;margin-top:16px;font-size:13px}
  td{padding:6px 0;border-bottom:1px solid #eee} .r{text-align:right;font-weight:600}
  .net{margin-top:16px;padding:12px;background:#ecfdf5;border-radius:8px;font-size:20px;font-weight:800}
  </style></head><body>
  <h1>${companyName}</h1>
  <p class="muted">Payslip ${String(run.periodFrom).slice(0, 10)} – ${String(run.periodTo).slice(0, 10)} · ${run.status}</p>
  <p><strong>${String(emp.fullName ?? 'Employee')}</strong> · ${String(emp.employeeCode ?? '')}</p>
  <table>
  <tr><td>Basic</td><td class="r">${formatInr(basic)}</td></tr>
  ${hra ? `<tr><td>HRA</td><td class="r">${formatInr(hra)}</td></tr>` : ''}
  ${ta ? `<tr><td>TA</td><td class="r">${formatInr(ta)}</td></tr>` : ''}
  ${da ? `<tr><td>DA</td><td class="r">${formatInr(da)}</td></tr>` : ''}
  ${otherInc ? `<tr><td>Other incentive</td><td class="r">${formatInr(otherInc)}</td></tr>` : ''}
  ${branchInc ? `<tr><td>Branch incentive</td><td class="r">${formatInr(branchInc)}</td></tr>` : ''}
  ${pf ? `<tr><td>PF</td><td class="r">− ${formatInr(pf)}</td></tr>` : ''}
  ${esi ? `<tr><td>ESI</td><td class="r">− ${formatInr(esi)}</td></tr>` : ''}
  ${tds ? `<tr><td>TDS</td><td class="r">− ${formatInr(tds)}</td></tr>` : ''}
  </table>
  <div class="net">Net pay ${formatInr(net)}</div>
  </body></html>`;
}
