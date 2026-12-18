import { formatInr } from '@/lib/utils';

export type PayslipLine = {
  id: string;
  daysPresent: number;
  wageType?: string;
  baseAmount: number;
  salaryBasic?: number;
  salaryHra?: number;
  salaryTa?: number;
  salaryDa?: number;
  incentives: number;
  branchIncentive?: number;
  pfDeduction: number;
  esiDeduction: number;
  fineDeduction: number;
  advanceRecovery: number;
  otherDeduction: number;
  tdsDeduction?: number;
  deductions: number;
  netPay: number;
  incentivePaySeparately?: boolean;
  incentiveNotes?: string | null;
  lineNotes?: string | null;
  employee?: {
    fullName?: string;
    employeeCode?: string;
    department?: string | null;
    designation?: string | null;
    departmentRel?: { name?: string } | null;
    designationRel?: { name?: string } | null;
    bankName?: string | null;
    bankAccountNo?: string | null;
    bankIfsc?: string | null;
  };
};

export type PayslipRunMeta = {
  periodFrom: string;
  periodTo: string;
  status: string;
  runId?: string;
};

function fmtDate(iso: string) {
  const d = iso.slice(0, 10);
  try {
    return new Date(`${d}T12:00:00+05:30`).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return d;
  }
}

function maskAccount(no?: string | null) {
  if (!no) return '—';
  const s = no.replace(/\s/g, '');
  if (s.length <= 4) return s;
  return `•••• ${s.slice(-4)}`;
}

function lineGross(line: PayslipLine) {
  const basic = Number(line.salaryBasic ?? line.baseAmount ?? 0);
  const hra = Number(line.salaryHra ?? 0);
  const ta = Number(line.salaryTa ?? 0);
  const da = Number(line.salaryDa ?? 0);
  const otherInc = Number(line.incentives ?? 0);
  const branchInc = Number(line.branchIncentive ?? 0);
  const paySep = Boolean(line.incentivePaySeparately);
  const earningsTotal = basic + hra + ta + da + otherInc + (paySep ? 0 : branchInc);
  return { basic, hra, ta, da, otherInc, branchInc, paySep, earningsTotal };
}

export function buildPayslipHtml(
  companyName: string,
  run: PayslipRunMeta,
  line: PayslipLine,
): string {
  const emp = line.employee ?? {};
  const dept = emp.designationRel?.name ?? emp.designation ?? '—';
  const department = emp.departmentRel?.name ?? emp.department ?? '—';
  const { basic, hra, ta, da, otherInc, branchInc, paySep, earningsTotal } = lineGross(line);

  const earnings = [
    { label: 'Basic salary', amount: basic },
    { label: 'HRA', amount: hra },
    { label: 'TA / conveyance', amount: ta },
    { label: 'DA', amount: da },
    { label: 'Other incentives', amount: otherInc },
    {
      label: paySep ? 'Branch incentive (paid separately)' : 'Branch incentive',
      amount: branchInc,
      muted: paySep,
    },
  ].filter((r) => r.amount > 0);

  const deductRows = [
    { label: 'PF (employee)', amount: line.pfDeduction },
    { label: 'ESI', amount: line.esiDeduction },
    { label: 'TDS', amount: Number(line.tdsDeduction ?? 0) },
    { label: 'Fines / penalties', amount: line.fineDeduction },
    { label: 'Advance recovery', amount: line.advanceRecovery },
    { label: 'Other deductions', amount: line.otherDeduction },
  ].filter((r) => r.amount > 0);

  const earnHtml = earnings.length
    ? earnings
        .map(
          (r) =>
            `<tr><td style="padding:6px 0;color:${r.muted ? '#a8a29e' : '#444'}">${r.label}</td><td style="padding:6px 0;text-align:right;font-weight:600;color:${r.muted ? '#a8a29e' : 'inherit'}">${r.muted ? '—' : formatInr(r.amount)}</td></tr>`,
        )
        .join('')
    : `<tr><td colspan="2" style="padding:6px 0;color:#888">No earnings</td></tr>`;

  const dedHtml = deductRows.length
    ? deductRows
        .map(
          (r) =>
            `<tr><td style="padding:6px 0;color:#444">${r.label}</td><td style="padding:6px 0;text-align:right;font-weight:600;color:#b91c1c">− ${formatInr(r.amount)}</td></tr>`,
        )
        .join('')
    : `<tr><td colspan="2" style="padding:6px 0;color:#888">No deductions</td></tr>`;

  const separateNote =
    paySep && branchInc > 0
      ? `<div style="font-size:11px;color:#57534e;margin-top:8px">Branch incentive ${formatInr(branchInc)} is excluded from this net — paid on a separate schedule.</div>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Payslip · ${emp.fullName ?? 'Employee'}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, Segoe UI, sans-serif; color: #1c1917; margin: 0; padding: 24px; }
    .sheet { max-width: 720px; margin: 0 auto; border: 1px solid #e7e5e4; border-radius: 12px; overflow: hidden; }
    .head { background: linear-gradient(135deg, #064e3b, #047857); color: #fff; padding: 20px 24px; }
    .head h1 { margin: 0 0 4px; font-size: 20px; }
    .head p { margin: 0; opacity: 0.9; font-size: 13px; }
    .body { padding: 20px 24px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px; }
    .box { background: #fafaf9; border-radius: 8px; padding: 12px 14px; font-size: 13px; }
    .box strong { display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #78716c; margin-bottom: 6px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
    .net { margin-top: 20px; padding: 16px; background: #ecfdf5; border-radius: 10px; display: flex; justify-content: space-between; align-items: center; }
    .net span { font-size: 22px; font-weight: 800; color: #065f46; }
    .foot { font-size: 11px; color: #78716c; margin-top: 16px; border-top: 1px dashed #d6d3d1; padding-top: 12px; }
    @media print { body { padding: 0; } .sheet { border: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="head">
      <h1>${companyName}</h1>
      <p>Salary payslip · ${fmtDate(run.periodFrom)} – ${fmtDate(run.periodTo)}</p>
    </div>
    <div class="body">
      <div class="grid">
        <div class="box">
          <strong>Employee</strong>
          ${emp.fullName ?? '—'}<br/>
          <span style="color:#57534e">ID ${emp.employeeCode ?? '—'}</span>
        </div>
        <div class="box">
          <strong>Role</strong>
          ${dept}<br/>
          <span style="color:#57534e">${department}</span>
        </div>
        <div class="box">
          <strong>Attendance</strong>
          ${line.daysPresent} paid day(s) · ${line.wageType?.replace(/_/g, ' ') ?? 'MONTHLY'}
        </div>
        <div class="box">
          <strong>Bank</strong>
          ${emp.bankName ?? '—'}<br/>
          <span style="color:#57534e">${maskAccount(emp.bankAccountNo)} · ${emp.bankIfsc ?? ''}</span>
        </div>
      </div>
      <div class="cols">
        <div>
          <p style="font-size:11px;font-weight:700;text-transform:uppercase;color:#78716c;margin:0 0 8px">Earnings</p>
          <table>${earnHtml}
            <tr style="border-top:1px solid #e7e5e4"><td style="padding:8px 0;font-weight:700">Gross (this payslip)</td><td style="padding:8px 0;text-align:right;font-weight:800">${formatInr(earningsTotal)}</td></tr>
          </table>
        </div>
        <div>
          <p style="font-size:11px;font-weight:700;text-transform:uppercase;color:#78716c;margin:0 0 8px">Deductions</p>
          <table>${dedHtml}
            <tr style="border-top:1px solid #e7e5e4"><td style="padding:8px 0;font-weight:700">Total deductions</td><td style="padding:8px 0;text-align:right;font-weight:800;color:#b91c1c">− ${formatInr(line.deductions)}</td></tr>
          </table>
        </div>
      </div>
      <div class="net">
        <div>
          <div style="font-size:12px;font-weight:700;color:#047857">Net pay (take home)</div>
          ${line.incentiveNotes ? `<div style="font-size:11px;color:#57534e;margin-top:4px">${line.incentiveNotes}</div>` : ''}
          ${separateNote}
        </div>
        <span>${formatInr(line.netPay)}</span>
      </div>
      <div class="foot">
        System generated · Status ${run.status}${run.runId ? ` · Ref ${run.runId.slice(0, 8).toUpperCase()}` : ''}
        ${line.lineNotes ? `<br/>Note: ${line.lineNotes}` : ''}
      </div>
    </div>
  </div>
</body>
</html>`;
}
