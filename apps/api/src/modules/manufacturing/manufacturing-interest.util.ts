export type InterestTierInput = {
  fromDays: number;
  toDays: number | null;
  annualRatePercent: number;
};

export function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d: Date, days: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
}

/** Days overdue after grace period (1-based from first overdue day). */
export function overdueDaysFromDue(dueDate: Date, graceDays: number, asOf: Date) {
  const interestStart = addDays(startOfDay(dueDate), graceDays + 1);
  if (asOf < interestStart) return 0;
  return Math.floor((startOfDay(asOf).getTime() - interestStart.getTime()) / 86_400_000) + 1;
}

/** Rate for a given overdue-day count — tiered slabs, fallback to slab default annual rate. */
export function rateForOverdueDay(
  tiers: InterestTierInput[],
  overdueDay: number,
  fallbackAnnualRate: number,
): number {
  if (overdueDay <= 0) return 0;
  const ordered = [...tiers].sort((a, b) => a.fromDays - b.fromDays);
  for (const tier of ordered) {
    const inRange =
      overdueDay >= tier.fromDays &&
      (tier.toDays == null || overdueDay <= tier.toDays);
    if (inRange) return tier.annualRatePercent;
  }
  return fallbackAnnualRate;
}

/**
 * Tiered daily accrual on outstanding balance.
 * Each day uses the annual rate for that day's overdue bucket.
 */
export function calculateTieredInterest(
  balanceDue: number,
  dueDate: Date,
  graceDays: number,
  chargeFrom: Date,
  chargeTo: Date,
  tiers: InterestTierInput[],
  fallbackAnnualRate: number,
): number {
  if (balanceDue <= 0) return 0;
  let total = 0;
  const cursor = startOfDay(chargeFrom);
  const end = startOfDay(chargeTo);
  while (cursor <= end) {
    const od = overdueDaysFromDue(dueDate, graceDays, cursor);
    const rate = rateForOverdueDay(tiers, od, fallbackAnnualRate);
    if (rate > 0 && od > 0) {
      total += balanceDue * (rate / 100 / 365);
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return round2(total);
}

export function computeInterestGst(interestAmount: number, gstApplicable: boolean, gstRatePercent: number) {
  if (!gstApplicable || interestAmount <= 0 || gstRatePercent <= 0) {
    return { gstAmount: 0, totalWithGst: interestAmount };
  }
  const gstAmount = round2(interestAmount * gstRatePercent / 100);
  return { gstAmount, totalWithGst: round2(interestAmount + gstAmount) };
}

export function computeTrustPointsForSettlement(input: {
  interestBefore: number;
  interestCollected: number;
  interestWaived: number;
}) {
  const { interestBefore, interestCollected, interestWaived } = input;
  if (interestBefore <= 0) return 0;

  const settledRatio = (interestCollected + interestWaived) / interestBefore;
  if (settledRatio < 0.99) return 0;

  if (interestWaived <= 0 && interestCollected >= interestBefore * 0.99) {
    return 15;
  }

  if (interestCollected > 0 && interestWaived > 0) {
    const payRatio = interestCollected / interestBefore;
    return Math.max(5, Math.min(12, Math.round(5 + payRatio * 7)));
  }

  if (interestWaived >= interestBefore * 0.99) return 0;
  return 3;
}
