import {
  businessDateFromDb,
  dbDateFromIstCalendar,
  istCalendarDate,
  resolveTransactionDateToday,
  retailSaleCalendarDay,
} from './manufacturing-date.util';

describe('manufacturing-date.util', () => {
  it('stores IST calendar day on @db.Date without UTC rollback', () => {
    const today = istCalendarDate(new Date('2026-09-30T08:00:00.000Z'));
    const stored = resolveTransactionDateToday();
    expect(businessDateFromDb(stored)).toBe(today);
  });

  it('dbDateFromIstCalendar matches businessDateFromDb round-trip', () => {
    const d = dbDateFromIstCalendar('2026-09-30');
    expect(businessDateFromDb(d)).toBe('2026-09-30');
  });

  it('retailSaleCalendarDay prefers created-at when bill date lags', () => {
    const billDate = dbDateFromIstCalendar('2026-09-29');
    const createdAt = new Date('2026-09-30T08:21:00.000Z');
    expect(retailSaleCalendarDay(billDate, createdAt)).toBe('2026-09-30');
  });
});
