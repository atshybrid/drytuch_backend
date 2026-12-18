import {
  billPaymentBreakdown,
  formatRetailPaymentModeLabel,
  normalizeSplitPaymentAmounts,
  splitPaymentsWithinTolerance,
  sumBillPaymentBreakdowns,
} from './mfg-retail-payment-breakdown.util';

describe('mfg-retail-payment-breakdown', () => {
  it('aggregates split tender rows', () => {
    const row = billPaymentBreakdown({
      paymentMode: 'SPLIT',
      grandTotal: 313.95,
      payments: [
        { paymentMode: 'CASH', amount: 300 },
        { paymentMode: 'UPI', amount: 13.95 },
      ],
    });
    expect(row).toEqual({ cash: 300, upi: 13.95, card: 0, other: 0 });
  });

  it('normalizes paise drift on last tender', () => {
    const out = normalizeSplitPaymentAmounts(
      [
        { paymentMode: 'CASH', amount: 300 },
        { paymentMode: 'UPI', amount: 14 },
      ],
      313.95,
    );
    expect(out[0].amount).toBe(300);
    expect(out[1].amount).toBe(13.95);
    expect(out.reduce((s, r) => s + r.amount, 0)).toBe(313.95);
  });

  it('accepts split within tolerance then normalizes', () => {
    expect(
      splitPaymentsWithinTolerance([{ amount: 300 }, { amount: 14 }], 313.95),
    ).toBe(true);
  });

  it('labels UPI as Razorpay or manual from payment metadata', () => {
    expect(
      formatRetailPaymentModeLabel({
        paymentMode: 'UPI',
        payments: [
          {
            paymentMode: 'UPI',
            amount: 1500,
            notes: 'Razorpay PG · pay_abc123',
            transactionRef: 'pay_abc123',
          },
        ],
      }),
    ).toBe('Razorpay ₹1,500');

    expect(
      formatRetailPaymentModeLabel({
        paymentMode: 'UPI',
        payments: [
          {
            paymentMode: 'UPI',
            amount: 2450,
            notes: 'Manual UPI · payment proof',
            documentUrl: '/uploads/x.png',
          },
        ],
      }),
    ).toBe('Manual · photo ₹2,450');
  });

  it('sums dashboard breakdown across bills', () => {
    const total = sumBillPaymentBreakdowns([
      { paymentMode: 'CASH', grandTotal: 100 },
      {
        paymentMode: 'SPLIT',
        grandTotal: 314,
        payments: [{ paymentMode: 'CASH', amount: 200 }, { paymentMode: 'UPI', amount: 114 }],
      },
    ]);
    expect(total.cash).toBe(300);
    expect(total.upi).toBe(114);
  });
});
