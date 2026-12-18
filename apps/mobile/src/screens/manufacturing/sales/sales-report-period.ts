import { addIstCalendarDays, istCalendarDate, monthStart, todayIso } from '../../../lib/format';
import type { TreasuryPeriod } from '../../../components/manufacturing/treasury-period-picker';

export type SalesReportPeriodPreset = 'today' | 'week' | 'month';

/** Rolling 7 days incl. today (IST), aligned with manufacturing API. */
export function salesPeriodForPreset(preset: SalesReportPeriodPreset): TreasuryPeriod {
  const to = todayIso();
  if (preset === 'today') return { from: to, to };
  if (preset === 'week') return { from: addIstCalendarDays(to, -6), to };
  return { from: monthStart(), to };
}

/** Date picker → YYYY-MM-DD in IST (not UTC). */
export function calendarDateFromPicker(date: Date): string {
  return istCalendarDate(date);
}

export function normalizeSalesPeriod(period: TreasuryPeriod): TreasuryPeriod {
  const from = period.from.slice(0, 10);
  const to = period.to.slice(0, 10);
  if (from <= to) return { from, to };
  return { from: to, to: from };
}
