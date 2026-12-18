/** Inclusive calendar days between ISO date strings (YYYY-MM-DD). */
export function inclusiveLeaveDays(fromDate: string, toDate: string): number {
  const from = fromDate.trim().slice(0, 10);
  const to = (toDate.trim() || fromDate).slice(0, 10);
  const a = new Date(`${from}T12:00:00`);
  const b = new Date(`${to}T12:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 1;
  const diff = Math.floor((b.getTime() - a.getTime()) / 86400000);
  return Math.max(1, diff + 1);
}
