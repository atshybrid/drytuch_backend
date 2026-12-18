/** Classify retail UPI collections (Razorpay QR vs manual proof / ref). */

export type RetailUpiPaymentChannel =
  | 'razorpay'
  | 'cashfree'
  | 'manual_photo'
  | 'manual_ref'
  | 'other';

export type RetailUpiPaymentFields = {
  paymentMode?: string | null;
  notes?: string | null;
  transactionRef?: string | null;
  documentUrl?: string | null;
  documentName?: string | null;
};

export function classifyRetailUpiPayment(
  fields: RetailUpiPaymentFields,
): RetailUpiPaymentChannel | null {
  const mode = (fields.paymentMode ?? '').toUpperCase();
  if (mode !== 'UPI') return null;

  const notes = (fields.notes ?? '').toLowerCase();
  const ref = (fields.transactionRef ?? '').trim();

  if (notes.includes('razorpay') || ref.startsWith('pay_')) return 'razorpay';
  if (notes.includes('cashfree')) return 'cashfree';

  const hasDoc = Boolean(fields.documentUrl?.trim());
  if (notes.includes('manual upi') || hasDoc) return 'manual_photo';
  if (notes.includes('pending accounts') || notes.includes('upi pending')) return 'manual_ref';
  if (ref) return 'manual_ref';

  return 'other';
}

export function retailUpiChannelLabel(channel: RetailUpiPaymentChannel): string {
  switch (channel) {
    case 'razorpay':
      return 'Razorpay';
    case 'cashfree':
      return 'Cashfree QR';
    case 'manual_photo':
      return 'Manual · photo attached';
    case 'manual_ref':
      return 'Manual · UTR / ref';
    default:
      return 'UPI';
  }
}

export type RetailBillPaymentRow = {
  paymentMode?: string | null;
  amount?: number;
  notes?: string | null;
  transactionRef?: string | null;
  documentUrl?: string | null;
  documentName?: string | null;
};

export type RetailPayFilter =
  | 'all'
  | 'razorpay'
  | 'cashfree'
  | 'manual_photo'
  | 'manual_ref'
  | 'cash'
  | 'card'
  | 'upi_other';

export function primaryRetailUpiPayment(
  payments?: RetailBillPaymentRow[] | null,
): RetailBillPaymentRow | null {
  if (!payments?.length) return null;
  const upi = payments.filter(
    (p) => String(p.paymentMode ?? '').toUpperCase() === 'UPI' && Number(p.amount ?? 0) > 0,
  );
  if (!upi.length) return null;
  upi.sort((a, b) => Number(b.amount ?? 0) - Number(a.amount ?? 0));
  return upi[0];
}

/** Razorpay pay_* id, Cashfree order id, or manual UPI ref for display / CSV. */
export function formatRetailPaymentRef(
  payment: RetailBillPaymentRow | null | undefined,
): string | null {
  if (!payment) return null;
  const ref = payment.transactionRef?.trim();
  if (ref) return ref;
  const notes = payment.notes ?? '';
  const rzp = notes.match(/Razorpay\s+PG\s*·\s*(\S+)/i);
  if (rzp?.[1]) return rzp[1];
  const cf = notes.match(/Cashfree\s+PG\s*·\s*(\S+)/i);
  if (cf?.[1]) return cf[1];
  return null;
}

export function billPayFilterTags(bill: {
  paymentMode?: string;
  payments?: RetailBillPaymentRow[] | null;
}): RetailPayFilter[] {
  const rows = (bill.payments ?? []).filter((p) => Number(p.amount ?? 0) > 0);
  const tags = new Set<RetailPayFilter>();

  const addRow = (p: RetailBillPaymentRow) => {
    const mode = String(p.paymentMode ?? '').toUpperCase();
    if (mode === 'CASH') {
      tags.add('cash');
      return;
    }
    if (mode === 'BANK') {
      tags.add('card');
      return;
    }
    if (mode === 'UPI') {
      const ch = classifyRetailUpiPayment({
        paymentMode: p.paymentMode,
        notes: p.notes,
        transactionRef: p.transactionRef,
        documentUrl: p.documentUrl,
      });
      if (ch === 'razorpay') tags.add('razorpay');
      else if (ch === 'cashfree') tags.add('cashfree');
      else if (ch === 'manual_photo') tags.add('manual_photo');
      else if (ch === 'manual_ref') tags.add('manual_ref');
      else tags.add('upi_other');
    }
  };

  if (rows.length) {
    for (const p of rows) addRow(p);
    return [...tags];
  }

  const mode = String(bill.paymentMode ?? 'CASH').toUpperCase();
  if (mode === 'CASH') return ['cash'];
  if (mode === 'BANK') return ['card'];
  if (mode === 'UPI') return ['upi_other'];
  return ['all'];
}

export function billMatchesPayFilter(
  bill: { paymentMode?: string; payments?: RetailBillPaymentRow[] | null },
  filter: RetailPayFilter,
): boolean {
  if (filter === 'all') return true;
  const tags = billPayFilterTags(bill);
  return tags.includes(filter);
}

export function retailUpiChannelShortLabel(channel: RetailUpiPaymentChannel): string {
  switch (channel) {
    case 'razorpay':
      return 'Razorpay';
    case 'cashfree':
      return 'Cashfree';
    case 'manual_photo':
      return 'Manual + photo';
    case 'manual_ref':
      return 'Manual ref';
    default:
      return 'UPI';
  }
}
