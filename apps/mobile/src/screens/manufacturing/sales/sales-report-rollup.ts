import type { SalesReportBillRow } from '../../../components/manufacturing/branch-sales-report-ui';

export type SalesPaymentMix = {
  cash: number;
  upi: number;
  card: number;
  other: number;
};

function modeBucket(mode: string): keyof SalesPaymentMix {
  const m = mode.toUpperCase();
  if (m === 'CASH') return 'cash';
  if (m === 'UPI') return 'upi';
  if (m === 'CARD' || m === 'BANK' || m === 'DEBIT' || m === 'CREDIT') return 'card';
  return 'other';
}

/** Sum cash / UPI / card from bill payment lines (split bills included). */
export function rollupSalesPaymentMix(bills: SalesReportBillRow[]): SalesPaymentMix {
  const mix: SalesPaymentMix = { cash: 0, upi: 0, card: 0, other: 0 };
  for (const bill of bills) {
    const lines =
      bill.payments?.length
        ? bill.payments
        : [{ paymentMode: bill.paymentMode, amount: bill.grandTotal }];
    for (const p of lines) {
      const amt = Number(p.amount ?? 0);
      if (!Number.isFinite(amt) || amt <= 0) continue;
      const bucket = modeBucket(String(p.paymentMode ?? bill.paymentMode ?? 'CASH'));
      mix[bucket] += amt;
    }
  }
  return mix;
}
