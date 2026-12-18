/** Calendar-day distance to expiry (negative = already expired). Uses local date at render time. */
export const STOCK_EXPIRY_WARN_DAYS = 30;

export function daysUntilExpiry(
  expiryDate: string | null | undefined,
  at = new Date(),
): number | null {
  const raw = expiryDate?.trim();
  if (!raw) return null;
  const parts = raw.slice(0, 10).split('-').map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [y, m, d] = parts;
  const exp = new Date(y, m - 1, d);
  const today = new Date(at.getFullYear(), at.getMonth(), at.getDate());
  const ms = exp.getTime() - today.getTime();
  return Math.round(ms / (24 * 60 * 60 * 1000));
}

export function formatExpiryCountdown(days: number): string {
  if (days < 0) {
    const n = Math.abs(days);
    return `Expired ${n} day${n === 1 ? '' : 's'} ago`;
  }
  if (days === 0) return 'Expires today';
  if (days === 1) return '1 day to expiry';
  return `${days} days to expiry`;
}

export function formatExpiryDateLabel(expiryDate: string): string {
  const d = new Date(expiryDate.slice(0, 10));
  if (Number.isNaN(d.getTime())) return expiryDate.slice(0, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function isExpiryUrgent(days: number | null, warnDays = STOCK_EXPIRY_WARN_DAYS): boolean {
  return days !== null && days < warnDays;
}

export function minDaysUntilExpiry(dates: Array<string | null | undefined>): number | null {
  let min: number | null = null;
  for (const d of dates) {
    const days = daysUntilExpiry(d);
    if (days === null) continue;
    if (min === null || days < min) min = days;
  }
  return min;
}
