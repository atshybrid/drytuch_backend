/** IST calendar day as YYYY-MM-DD */
export function todayIstDate() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export function istDayBounds(dateStr: string) {
  return {
    start: new Date(`${dateStr}T00:00:00+05:30`),
    end: new Date(`${dateStr}T23:59:59+05:30`),
  };
}

/** Unserved orders for one IST calendar day (desk / token board). */
export function cafeTodayLiveOrderWhere(tenantId: string, dateStr = todayIstDate()) {
  const { start, end } = istDayBounds(dateStr);
  return {
    tenantId,
    servedAt: null,
    status: { not: 'CANCELLED' as const },
    createdAt: { gte: start, lte: end },
  };
}
