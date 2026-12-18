export function formatInr(n: number) {
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

/** Calendar date YYYY-MM-DD in Asia/Kolkata (matches manufacturing API). */
export function istCalendarDate(d = new Date()): string {
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export function addIstCalendarDays(dateStr: string, deltaDays: number): string {
  const d = new Date(`${dateStr.slice(0, 10)}T12:00:00+05:30`);
  d.setTime(d.getTime() + deltaDays * 86_400_000);
  return istCalendarDate(d);
}

export function monthStart() {
  const today = istCalendarDate();
  return `${today.slice(0, 7)}-01`;
}

/** Last calendar month in IST (e.g. October when today is November). */
export function lastMonthPeriod(): { from: string; to: string } {
  const fromThisMonth = monthStart();
  const to = addIstCalendarDays(fromThisMonth, -1);
  const from = `${to.slice(0, 7)}-01`;
  return { from, to };
}

export function formatPeriodRangeLabel(from: string, to: string): string {
  const fmt = (iso: string) =>
    new Date(`${iso.slice(0, 10)}T12:00:00+05:30`).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  if (from === to) return fmt(from);
  return `${fmt(from)} – ${fmt(to)}`;
}

export function todayIso() {
  return istCalendarDate();
}

export function yesterdayIso() {
  return addIstCalendarDays(istCalendarDate(), -1);
}

export function daysAgoIso(days: number) {
  return addIstCalendarDays(istCalendarDate(), -days);
}

export function relativeTime(iso: string) {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function formatBranchType(type?: string) {
  if (!type) return 'Branch';
  return type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Clock time in IST for attendance punches (matches manufacturing API work day). */
export function formatIstTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  });
}

/** Bill list: calendar date + clock time in IST. */
export function formatIstDateTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const date = d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
  const time = formatIstTime(iso);
  return `${date} · ${time}`;
}
