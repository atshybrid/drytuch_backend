/** Days between two YYYY-MM-DD dates (IST calendar days). */
export function passDaysBetween(from: string, to: string): number {
  const a = new Date(`${from}T00:00:00+05:30`).getTime();
  const b = new Date(`${to}T00:00:00+05:30`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 30;
  return Math.max(1, Math.round((b - a) / 86400000) + 1);
}

export function formatPassDateShort(iso: string): string {
  if (!iso || iso.length < 10) return iso;
  const d = new Date(`${iso.slice(0, 10)}T12:00:00+05:30`);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
