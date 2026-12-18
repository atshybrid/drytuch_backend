import { BadRequestException } from '@nestjs/common';

/** Calendar date YYYY-MM-DD in Asia/Kolkata */
export function istCalendarDate(d = new Date()): string {
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

/**
 * Prisma `@db.Date` stores the UTC calendar day. Use noon UTC so the stored date
 * matches the IST retail calendar day (IST midnight would truncate to previous UTC day).
 */
export function dbDateFromIstCalendar(dateStr: string): Date {
  const day = dateStr.slice(0, 10);
  return new Date(`${day}T12:00:00.000Z`);
}

/** Business day label for Prisma `@db.Date` columns (UTC calendar day in DB). */
export function businessDateFromDb(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** IST midnight instant — use for `timestamptz` range filters (createdAt, punchedAt). */
export function parseIstCalendarDate(dateStr: string): Date {
  const day = dateStr.slice(0, 10);
  return new Date(`${day}T00:00:00+05:30`);
}

export function addIstCalendarDays(dateStr: string, deltaDays: number): string {
  const d = parseIstCalendarDate(dateStr);
  d.setTime(d.getTime() + deltaDays * 86_400_000);
  return istCalendarDate(d);
}

/**
 * Retail branch desk: attribute sale to the later of bill date vs created-at IST day
 * (fixes legacy bills where `@db.Date` was one day behind the actual sale).
 */
export function retailSaleCalendarDay(billDate: Date, createdAt: Date): string {
  const byBill = businessDateFromDb(billDate);
  const byCreated = istCalendarDate(createdAt);
  return byBill > byCreated ? byBill : byCreated;
}

/**
 * Sales bills, collections & ledger entries must post on the business day they happen.
 * Backdating distorts cash-discount slabs, scheme windows, interest accrual & GST period.
 */
export function resolveTransactionDateToday(requested?: string): Date {
  const today = istCalendarDate();
  if (!requested) {
    return dbDateFromIstCalendar(today);
  }
  const req = requested.slice(0, 10);
  if (req !== today) {
    throw new BadRequestException(
      req < today
        ? 'Backdated transactions are not allowed. Use today\'s date — backdating affects ledger, schemes, cash discount & GST.'
        : 'Future-dated transactions are not allowed.',
    );
  }
  return dbDateFromIstCalendar(today);
}
