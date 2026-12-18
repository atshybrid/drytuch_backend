import {
  computeCashDiscountOnBill,
  daysSinceBillDate,
  matchCashDiscountSlab,
  round2,
  type CashDiscountSlabInput,
} from './manufacturing-cash-discount.util';
import {
  addDays,
  rateForOverdueDay,
  startOfDay,
  type InterestTierInput,
} from './manufacturing-interest.util';

export type SettlementPreview = {
  daysSinceBill: number;
  balanceDue: number;
  mode: 'discount' | 'interest' | 'standard';
  discountPercent?: number;
  discountAmount?: number;
  netCollect?: number;
  interestAmount?: number;
  interestDays?: number;
  annualRatePercent?: number;
  totalDue?: number;
  slabName?: string;
  reason?: string;
};

/** Last day (from bill date) that qualifies for any cash-discount slab. */
export function maxCashDiscountWindowDays(slabs: CashDiscountSlabInput[]): number {
  return slabs.reduce((max, slab) => Math.max(max, slab.maxDays), 0);
}

/**
 * Daily interest from the day after the cash-discount window ends.
 * `lateDay` = 1 on the first chargeable day (bill day = windowDays + 1).
 */
export function computeLatePaymentInterest(
  balanceDue: number,
  billDate: Date,
  paymentDate: Date,
  discountWindowDays: number,
  annualRatePercent: number,
  tiers: InterestTierInput[] = [],
): { interestAmount: number; daysCharged: number } {
  if (balanceDue <= 0 || discountWindowDays <= 0) {
    return { interestAmount: 0, daysCharged: 0 };
  }

  const interestStart = addDays(startOfDay(billDate), discountWindowDays + 1);
  const end = startOfDay(paymentDate);
  if (end < interestStart) return { interestAmount: 0, daysCharged: 0 };

  let total = 0;
  let daysCharged = 0;
  const cursor = new Date(interestStart);
  while (cursor <= end) {
    const lateDay =
      Math.floor((startOfDay(cursor).getTime() - interestStart.getTime()) / 86_400_000) + 1;
    const rate = rateForOverdueDay(tiers, lateDay, annualRatePercent);
    if (rate > 0) {
      total += balanceDue * (rate / 100 / 365);
      daysCharged++;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return { interestAmount: round2(total), daysCharged };
}

/** Discount OR late interest — never both. Timeline is from bill date. */
export function previewBillSettlement(input: {
  bill: {
    subtotal: number;
    taxAmount: number;
    grandTotal: number;
    balanceDue: number;
    billDate: Date;
  };
  paymentDate: Date;
  cashDiscountSlabs: CashDiscountSlabInput[];
  slabNames?: Array<{ maxDays: number; name: string }>;
  enableCashDiscount: boolean;
  enableOverdueInterest: boolean;
  annualRatePercent: number;
  interestTiers?: InterestTierInput[];
}): SettlementPreview {
  const {
    bill,
    paymentDate,
    cashDiscountSlabs,
    slabNames,
    enableCashDiscount,
    enableOverdueInterest,
    annualRatePercent,
    interestTiers,
  } = input;

  const days = daysSinceBillDate(bill.billDate, paymentDate);
  const balanceDue = bill.balanceDue;

  if (enableCashDiscount) {
    const matched = matchCashDiscountSlab(cashDiscountSlabs, days);
    if (matched) {
      const discount = computeCashDiscountOnBill(
        {
          subtotal: bill.subtotal,
          taxAmount: bill.taxAmount,
          grandTotal: bill.grandTotal,
        },
        matched.discountPercent,
      );
      const slabMeta = slabNames?.find((s) => s.maxDays === matched.maxDays);
      return {
        daysSinceBill: days,
        balanceDue,
        mode: 'discount',
        discountPercent: matched.discountPercent,
        discountAmount: discount.cashDiscountTotal,
        netCollect: round2(balanceDue - discount.cashDiscountTotal),
        slabName: slabMeta?.name ?? `Within ${matched.maxDays} days`,
      };
    }
  }

  const windowDays = maxCashDiscountWindowDays(cashDiscountSlabs);
  if (enableOverdueInterest && windowDays > 0 && days > windowDays) {
    const { interestAmount, daysCharged } = computeLatePaymentInterest(
      balanceDue,
      bill.billDate,
      paymentDate,
      windowDays,
      annualRatePercent,
      interestTiers ?? [],
    );
    if (interestAmount > 0) {
      return {
        daysSinceBill: days,
        balanceDue,
        mode: 'interest',
        interestAmount,
        interestDays: daysCharged,
        annualRatePercent,
        totalDue: round2(balanceDue + interestAmount),
        reason: `After ${windowDays} days from bill date`,
      };
    }
  }

  return {
    daysSinceBill: days,
    balanceDue,
    mode: 'standard',
    totalDue: balanceDue,
  };
}

export type SettlementExampleRow = {
  label: string;
  days: number;
  discount?: number;
  interest?: number;
  net: number;
  mode: SettlementPreview['mode'];
};

/** Illustrative rows for finance settings (₹1,00,000 due). */
export function settlementExampleRows(
  amount: number,
  slabs: CashDiscountSlabInput[],
  annualRatePercent: number,
  interestTiers: InterestTierInput[] = [],
): SettlementExampleRow[] {
  const billDate = new Date('2026-01-01T00:00:00');
  const samples: Array<{ label: string; days: number }> = [
    { label: 'Day 7 (≤7 days)', days: 7 },
    { label: 'Day 8 (8–15 days)', days: 8 },
    { label: 'Day 15', days: 15 },
    { label: 'Day 30', days: 30 },
    { label: 'Day 31 (interest starts)', days: 31 },
    { label: 'Day 45', days: 45 },
  ];

  return samples.map(({ label, days }) => {
    const paymentDate = addDays(billDate, days);
    const preview = previewBillSettlement({
      bill: {
        subtotal: round2(amount * 0.8475),
        taxAmount: round2(amount * 0.1525),
        grandTotal: amount,
        balanceDue: amount,
        billDate,
      },
      paymentDate,
      cashDiscountSlabs: slabs,
      enableCashDiscount: true,
      enableOverdueInterest: true,
      annualRatePercent,
      interestTiers,
    });
    return {
      label,
      days,
      discount: preview.discountAmount,
      interest: preview.interestAmount,
      net: preview.netCollect ?? preview.totalDue ?? amount,
      mode: preview.mode,
    };
  });
}
