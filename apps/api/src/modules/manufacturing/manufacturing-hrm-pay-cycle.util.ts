import type { ManufacturingHrmConfig } from './manufacturing-hrm-config.util';

export type HrmPayrollCycleConfig = {
  periodStartDay: number;
  /** 0 = last calendar day of period end month */
  periodEndDay: number;
  /** Salary credit on this day of the month after period ends (0 = use days after) */
  creditDayOfMonth: number;
  creditDaysAfterPeriodEnd: number;
};

export type HrmIncentiveCycleConfig = {
  salesPeriodStartDay: number;
  salesPeriodEndDay: number;
  /** Suggested finalize / credit day in the month after sales period */
  creditDayOfMonth: number;
};

export const DEFAULT_PAYROLL_CYCLE: HrmPayrollCycleConfig = {
  periodStartDay: 1,
  periodEndDay: 0,
  creditDayOfMonth: 7,
  creditDaysAfterPeriodEnd: 5,
};

export const DEFAULT_INCENTIVE_CYCLE: HrmIncentiveCycleConfig = {
  salesPeriodStartDay: 1,
  salesPeriodEndDay: 0,
  creditDayOfMonth: 10,
};

function clampDay(n: number, fallback: number) {
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(28, Math.floor(n));
}

function lastDayOfMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

function ymd(year: number, month: number, day: number) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function addDaysYmd(ymd: string, days: number) {
  const d = new Date(`${ymd}T12:00:00+05:30`);
  d.setDate(d.getDate() + days);
  const ist = new Date(d.getTime() + 5.5 * 3600000);
  return ist.toISOString().slice(0, 10);
}

export function istTodayYmd() {
  const d = new Date();
  const ist = new Date(d.getTime() + 5.5 * 3600000);
  return ist.toISOString().slice(0, 10);
}

export function parsePayrollCycle(cfg: ManufacturingHrmConfig): HrmPayrollCycleConfig {
  const p = cfg.payrollCycle;
  return {
    periodStartDay: clampDay(Number(p?.periodStartDay), DEFAULT_PAYROLL_CYCLE.periodStartDay),
    periodEndDay:
      p?.periodEndDay == null
        ? DEFAULT_PAYROLL_CYCLE.periodEndDay
        : Number(p.periodEndDay) === 0
          ? 0
          : clampDay(Number(p.periodEndDay), DEFAULT_PAYROLL_CYCLE.periodEndDay),
    creditDayOfMonth: p?.creditDayOfMonth == null
      ? DEFAULT_PAYROLL_CYCLE.creditDayOfMonth
      : Math.max(0, Math.min(28, Math.floor(Number(p.creditDayOfMonth)))),
    creditDaysAfterPeriodEnd: p?.creditDaysAfterPeriodEnd == null
      ? DEFAULT_PAYROLL_CYCLE.creditDaysAfterPeriodEnd
      : Math.max(0, Math.min(31, Math.floor(Number(p.creditDaysAfterPeriodEnd)))),
  };
}

export function parseIncentiveCycle(cfg: ManufacturingHrmConfig): HrmIncentiveCycleConfig {
  const p = cfg.incentiveCycle;
  return {
    salesPeriodStartDay: clampDay(Number(p?.salesPeriodStartDay), DEFAULT_INCENTIVE_CYCLE.salesPeriodStartDay),
    salesPeriodEndDay:
      p?.salesPeriodEndDay == null
        ? DEFAULT_INCENTIVE_CYCLE.salesPeriodEndDay
        : Math.max(0, Math.min(28, Math.floor(Number(p.salesPeriodEndDay)))),
    creditDayOfMonth: p?.creditDayOfMonth == null
      ? DEFAULT_INCENTIVE_CYCLE.creditDayOfMonth
      : Math.max(1, Math.min(28, Math.floor(Number(p.creditDayOfMonth)))),
  };
}

/** Active payroll window containing refYmd (IST). `to` is capped at refYmd when period is in progress. */
export function resolvePayrollPeriod(
  cycle: HrmPayrollCycleConfig,
  refYmd = istTodayYmd(),
): { from: string; to: string; creditDate: string; periodEndFull: string } {
  const [y, m, d] = refYmd.split('-').map(Number);
  const startDay = cycle.periodStartDay;
  const endDay = cycle.periodEndDay;

  let from: string;
  let periodEndFull: string;

  if (startDay === 1 && endDay === 0) {
    from = ymd(y, m, 1);
    periodEndFull = ymd(y, m, lastDayOfMonth(y, m));
  } else if (endDay > 0 && endDay < startDay) {
    if (d >= startDay) {
      from = ymd(y, m, Math.min(startDay, lastDayOfMonth(y, m)));
      const nm = m === 12 ? 1 : m + 1;
      const ny = m === 12 ? y + 1 : y;
      periodEndFull = ymd(ny, nm, Math.min(endDay, lastDayOfMonth(ny, nm)));
    } else {
      const pm = m === 1 ? 12 : m - 1;
      const py = m === 1 ? y - 1 : y;
      from = ymd(py, pm, Math.min(startDay, lastDayOfMonth(py, pm)));
      periodEndFull = ymd(y, m, Math.min(endDay, lastDayOfMonth(y, m)));
    }
  } else {
    const endInSameMonth = endDay === 0 ? lastDayOfMonth(y, m) : Math.min(endDay, lastDayOfMonth(y, m));
    if (d >= startDay) {
      from = ymd(y, m, Math.min(startDay, lastDayOfMonth(y, m)));
      periodEndFull = ymd(y, m, endInSameMonth);
    } else {
      const pm = m === 1 ? 12 : m - 1;
      const py = m === 1 ? y - 1 : y;
      from = ymd(py, pm, Math.min(startDay, lastDayOfMonth(py, pm)));
      const ped = endDay === 0 ? lastDayOfMonth(py, pm) : Math.min(endDay, lastDayOfMonth(py, pm));
      periodEndFull = ymd(py, pm, ped);
    }
  }

  const to = refYmd < periodEndFull ? refYmd : periodEndFull;

  let creditDate: string;
  if (cycle.creditDayOfMonth > 0) {
    const [ty, tm] = periodEndFull.split('-').map(Number);
    const cm = tm === 12 ? 1 : tm + 1;
    const cy = tm === 12 ? ty + 1 : ty;
    creditDate = ymd(cy, cm, Math.min(cycle.creditDayOfMonth, lastDayOfMonth(cy, cm)));
  } else {
    creditDate = addDaysYmd(periodEndFull, cycle.creditDaysAfterPeriodEnd);
  }

  return { from, to, creditDate, periodEndFull };
}

/** Sales window for incentive month label (YYYY-MM = month of period end). */
export function resolveIncentiveSalesPeriod(
  cycle: HrmIncentiveCycleConfig,
  refYmd = istTodayYmd(),
): { month: string; salesFrom: string; salesTo: string; creditDate: string } {
  const payrollLike: HrmPayrollCycleConfig = {
    periodStartDay: cycle.salesPeriodStartDay,
    periodEndDay: cycle.salesPeriodEndDay,
    creditDayOfMonth: 0,
    creditDaysAfterPeriodEnd: 0,
  };
  const { periodEndFull } = resolvePayrollPeriod(payrollLike, refYmd);
  const [ey, em] = periodEndFull.split('-').map(Number);
  const month = `${ey}-${pad2(em)}`;

  const startDay = cycle.salesPeriodStartDay;
  const endDay = cycle.salesPeriodEndDay;
  let salesFrom: string;
  let salesTo: string;

  if (startDay === 1 && endDay === 0) {
    salesFrom = ymd(ey, em, 1);
    salesTo = ymd(ey, em, lastDayOfMonth(ey, em));
  } else {
    const { from, periodEndFull: fullEnd } = resolvePayrollPeriod(payrollLike, periodEndFull);
    salesFrom = from;
    salesTo = fullEnd;
  }

  const cm = em === 12 ? 1 : em + 1;
  const cy = em === 12 ? ey + 1 : ey;
  const creditDate = ymd(cy, cm, Math.min(cycle.creditDayOfMonth, lastDayOfMonth(cy, cm)));

  return { month, salesFrom, salesTo, creditDate };
}
