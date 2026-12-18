import { addIstCalendarDays, todayIso } from '../../../lib/format';

export type HrThisWeekItem = {
  id: string;
  employeeId: string;
  kind: 'doc' | 'user';
  title: string;
  sub: string;
  sortKey: string;
};

function formatDayLabel(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00+05:30`);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
}

function md(iso: string | undefined | null): string | null {
  if (!iso || iso.length < 10) return null;
  return iso.slice(5, 10);
}

/** Upcoming birthdays, work anniversaries, and agreement end dates (IST). */
export function buildHrThisWeekItems(
  employees: Array<Record<string, unknown>>,
  horizonDays = 14,
): HrThisWeekItem[] {
  const today = todayIso();
  const items: HrThisWeekItem[] = [];

  for (let offset = 0; offset <= horizonDays; offset += 1) {
    const dayIso = addIstCalendarDays(today, offset);
    const dayMd = dayIso.slice(5, 10);
    const dayLabel = formatDayLabel(dayIso);
    const y = Number(dayIso.slice(0, 4));

    for (const e of employees) {
      const name = String(e.fullName ?? 'Employee').trim();
      const id = String(e.id ?? name);

      const dobMd = md(e.dateOfBirth as string | undefined);
      if (dobMd === dayMd) {
        items.push({
          id: `bday-${id}-${dayIso}`,
          employeeId: id,
          kind: 'user',
          title: 'Birthday',
          sub: `${name} · ${dayLabel}`,
          sortKey: dayIso,
        });
      }

      const joined = (e.joinedAt as string | undefined)?.slice(0, 10);
      if (joined && md(joined) === dayMd) {
        const joinY = Number(joined.slice(0, 4));
        const years = y - joinY;
        if (years >= 1) {
          items.push({
            id: `ann-${id}-${dayIso}`,
            employeeId: id,
            kind: 'user',
            title: 'Work anniversary',
            sub: `${name} · ${dayLabel} · ${years} year${years === 1 ? '' : 's'}`,
            sortKey: dayIso,
          });
        }
      }

      const agreementEnd = (e.agreementEndDate as string | undefined)?.slice(0, 10);
      if (agreementEnd === dayIso) {
        items.push({
          id: `agr-${id}-${dayIso}`,
          employeeId: id,
          kind: 'doc',
          title: 'Agreement expires',
          sub: `${name} · ${dayLabel}`,
          sortKey: dayIso,
        });
      }
    }
  }

  return items.sort((a, b) => a.sortKey.localeCompare(b.sortKey) || a.title.localeCompare(b.title)).slice(0, 8);
}
