import type { ManufactureEmployee } from '@gumasta/database';

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export type MonthlySalaryParts = {
  basic: number;
  hra: number;
  ta: number;
  da: number;
};

export function monthlySalaryParts(employee: ManufactureEmployee): MonthlySalaryParts {
  const monthly = employee.monthlySalary != null ? Number(employee.monthlySalary) : 0;
  const basic = employee.salaryBasic != null ? Number(employee.salaryBasic) : monthly;
  const hra = employee.salaryHra != null ? Number(employee.salaryHra) : 0;
  const ta = employee.salaryTa != null ? Number(employee.salaryTa) : 0;
  const da = employee.salaryDa != null ? Number(employee.salaryDa) : 0;
  const sum = round2(basic + hra + ta + da);
  if (sum <= 0 && monthly > 0) {
    return { basic: monthly, hra: 0, ta: 0, da: 0 };
  }
  return { basic: round2(basic), hra: round2(hra), ta: round2(ta), da: round2(da) };
}

export function prorateMonthly(parts: MonthlySalaryParts, daysPresent: number) {
  const factor = daysPresent / 30;
  return {
    salaryBasic: round2(parts.basic * factor),
    salaryHra: round2(parts.hra * factor),
    salaryTa: round2(parts.ta * factor),
    salaryDa: round2(parts.da * factor),
  };
}

export function computeTds(
  taxableEarnings: number,
  tdsRatePct: number,
) {
  if (tdsRatePct <= 0 || taxableEarnings <= 0) return 0;
  return round2(taxableEarnings * tdsRatePct / 100);
}

export function computePayrollNet(params: {
  salaryBasic: number;
  salaryHra: number;
  salaryTa: number;
  salaryDa: number;
  incentives: number;
  branchIncentive: number;
  incentivePaySeparately: boolean;
  pfDeduction: number;
  esiDeduction: number;
  fineDeduction: number;
  advanceRecovery: number;
  advanceInterest?: number;
  otherDeduction: number;
  tdsDeduction: number;
  manualAdjustment?: number;
}) {
  const baseAmount = round2(
    params.salaryBasic + params.salaryHra + params.salaryTa + params.salaryDa,
  );
  const incentiveInSalary = params.incentivePaySeparately
    ? params.incentives
    : round2(params.incentives + params.branchIncentive);
  const advanceInterest = params.advanceInterest ?? 0;
  const manualAdjustment = params.manualAdjustment ?? 0;
  const deductions = round2(
    params.pfDeduction +
      params.esiDeduction +
      params.fineDeduction +
      params.advanceRecovery +
      advanceInterest +
      params.otherDeduction +
      params.tdsDeduction,
  );
  const netPay = round2(baseAmount + incentiveInSalary - deductions + manualAdjustment);
  const totalGrossComponent = round2(baseAmount + incentiveInSalary);
  return { baseAmount, deductions, netPay, totalGrossComponent };
}
