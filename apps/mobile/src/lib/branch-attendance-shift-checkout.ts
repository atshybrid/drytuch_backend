const DEFAULT_WORK_END = '21:30';

export function parseWorkEndMinutes(workEnd?: string): number {
  const raw = (workEnd ?? DEFAULT_WORK_END).trim();
  const [h, m] = raw.split(':').map((x) => Number(x));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 21 * 60 + 30;
  return h * 60 + m;
}

export function istMinutesNow(): number {
  const parts = new Date()
    .toLocaleString('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
    .split(':');
  return Number(parts[0]) * 60 + Number(parts[1]);
}

export function formatWorkEndLabel(workEnd?: string): string {
  const raw = (workEnd ?? DEFAULT_WORK_END).trim();
  const [h, m] = raw.split(':').map((x) => Number(x));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return '9:30 PM';
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
}

/** True when current IST time is before branch shift end (early leave → half day risk). */
export function isBeforeBranchShiftEnd(branchWorkEnd?: string): boolean {
  return istMinutesNow() < parseWorkEndMinutes(branchWorkEnd);
}
