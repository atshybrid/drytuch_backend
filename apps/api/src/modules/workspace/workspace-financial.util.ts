export function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function istPeriodRange(from: string, to: string) {
  const start = new Date(`${from}T00:00:00+05:30`);
  const end = new Date(`${to}T23:59:59.999+05:30`);
  return { start, end };
}

export function defaultPeriod() {
  const now = new Date();
  const defaultFrom = new Date(now.getFullYear(), now.getMonth(), 1).toLocaleDateString(
    'en-CA',
    { timeZone: 'Asia/Kolkata' },
  );
  const defaultTo = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return { from: defaultFrom, to: defaultTo };
}

export function monthsInPeriod(from: string, to: string): string[] {
  const months: string[] = [];
  const start = new Date(`${from}T12:00:00`);
  const end = new Date(`${to}T12:00:00`);
  const cur = new Date(start.getFullYear(), start.getMonth(), 1);
  const endMonth = new Date(end.getFullYear(), end.getMonth(), 1);
  while (cur <= endMonth) {
    months.push(cur.toISOString().slice(0, 7));
    cur.setMonth(cur.getMonth() + 1);
  }
  return months;
}

export function landlordRentBreakdown(
  monthlyRent: number,
  gstPercent: number,
  landlordIssuesGstInvoice: boolean,
) {
  const base = round2(monthlyRent);
  if (!landlordIssuesGstInvoice || base <= 0) {
    return { taxable: 0, cgst: 0, sgst: 0, igst: 0, total: base, inputGst: 0 };
  }
  const taxable = base;
  const half = round2((taxable * gstPercent) / 100 / 2);
  const cgst = half;
  const sgst = half;
  const total = round2(taxable + cgst + sgst);
  return { taxable, cgst, sgst, igst: 0, total, inputGst: round2(cgst + sgst) };
}
