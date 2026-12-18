import type { Range } from './CommandCenter';

/** IST calendar dates for command center sales API (YYYY-MM-DD). */
export function commandCenterPeriod(range: Range): { from: string; to: string; days: number } {
  const to = new Date();
  const toStr = to.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  if (range === 'today') return { from: toStr, to: toStr, days: 1 };
  const start = new Date();
  const days = range === '30d' ? 30 : 7;
  start.setDate(start.getDate() - (days - 1));
  const fromStr = start.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return { from: fromStr, to: toStr, days };
}

/** Default ₹50k/month retail outlet target — prorated to the selected range. */
export function outletTargetForRange(range: Range): number {
  const monthly = 50_000;
  if (range === 'today') return Math.round(monthly / 30);
  if (range === '7d') return Math.round((monthly * 7) / 30);
  return monthly;
}
