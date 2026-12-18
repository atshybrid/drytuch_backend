const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function isoToday(): string {
  return new Date().toISOString().slice(0, 10);
}

export function parseIso(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T12:00:00`);
}

export function formatLeaveDay(iso: string): string {
  const d = parseIso(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function formatLeaveRange(from: string, to: string, days: number): string {
  const f = formatLeaveDay(from);
  const t = formatLeaveDay(to);
  const dayLabel = days === 1 ? '1 day' : `${days} days`;
  if (from.slice(0, 10) === to.slice(0, 10)) return `${f}, ${dayLabel}`;
  return `${f} → ${t}, ${dayLabel}`;
}

export function leaveTypeAbbrev(name: string, code?: string): string {
  const c = (code ?? '').trim().toUpperCase();
  if (c.length >= 2) return c.slice(0, 2);
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
  return (name.slice(0, 2) || 'LV').toUpperCase();
}

export function isLopType(name: string, code?: string): boolean {
  const c = (code ?? '').toUpperCase();
  const n = name.toLowerCase();
  return c === 'LOP' || c.includes('LOP') || n.includes('loss of pay') || n.includes('unpaid');
}

export function statusFromApi(raw: string): import('./types').LeaveRequestStatus {
  const s = raw.toLowerCase();
  if (s === 'pending' || s === 'approved' || s === 'rejected' || s === 'cancelled') return s;
  return 'pending';
}
