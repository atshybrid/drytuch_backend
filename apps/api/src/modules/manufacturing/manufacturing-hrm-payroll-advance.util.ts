import {
  ManufactureAdvanceRecoveryMode,
  ManufactureAdvanceStatus,
  ManufactureWageType,
  type ManufactureEmployeeAdvance,
} from '@gumasta/database';
import { round2 } from './manufacturing-hrm-payroll.util';

export type AdvancePayrollPlan = {
  outstanding: number;
  interest: number;
  principalRecovery: number;
};

export function planAdvancePayrollDeduction(
  advances: ManufactureEmployeeAdvance[],
  wageType: ManufactureWageType,
  baseForCap: number,
): AdvancePayrollPlan {
  const open = advances.filter(
    (a) =>
      a.status === ManufactureAdvanceStatus.OPEN ||
      a.status === ManufactureAdvanceStatus.PARTIALLY_RECOVERED,
  );
  let outstanding = 0;
  let interest = 0;
  let principalRecovery = 0;
  let hasAutoCap = false;

  for (const adv of open) {
    const out = round2(Number(adv.amount) - Number(adv.recoveredAmount));
    if (out <= 0) continue;
    outstanding = round2(outstanding + out);
    const rate = Number(adv.interestRatePctMonthly ?? 0);
    if (rate > 0 && wageType === ManufactureWageType.MONTHLY) {
      interest = round2(interest + out * (rate / 100));
    }
    const mode = adv.recoveryMode ?? ManufactureAdvanceRecoveryMode.AUTO_CAP;
    if (mode === ManufactureAdvanceRecoveryMode.ONE_TIME) {
      principalRecovery = round2(principalRecovery + out);
    } else if (mode === ManufactureAdvanceRecoveryMode.FIXED_MONTHLY) {
      const emi = adv.monthlyRecoveryAmount != null ? Number(adv.monthlyRecoveryAmount) : out;
      principalRecovery = round2(principalRecovery + Math.min(emi, out));
    } else {
      hasAutoCap = true;
    }
  }

  if (hasAutoCap || principalRecovery === 0) {
    const autoSlice = round2(Math.min(outstanding, baseForCap * 0.3));
    if (principalRecovery === 0) {
      principalRecovery = autoSlice;
    } else {
      principalRecovery = round2(Math.max(principalRecovery, autoSlice));
    }
  }

  principalRecovery = round2(Math.min(principalRecovery, outstanding));
  return { outstanding, interest, principalRecovery };
}
