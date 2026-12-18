/** NPCI UPI deep link — same fields as manufacturing invoice print (`buildUpiPayUri`). */
export function buildUpiPayUri(opts: {
  vpa: string;
  payeeName: string;
  amount?: number;
  note?: string;
  transactionRef?: string;
  merchantCode?: string;
}): string {
  const params = new URLSearchParams();
  params.set('pa', opts.vpa.trim());
  params.set('pn', opts.payeeName.trim().slice(0, 80) || 'Merchant');
  params.set('cu', 'INR');
  if (opts.amount != null && opts.amount > 0) {
    params.set('am', opts.amount.toFixed(2));
  }
  if (opts.note?.trim()) {
    params.set('tn', opts.note.trim().slice(0, 100));
  }
  if (opts.transactionRef?.trim()) {
    params.set('tr', opts.transactionRef.trim().slice(0, 35));
  }
  if (opts.merchantCode?.trim()) {
    params.set('mc', opts.merchantCode.trim().slice(0, 4));
  }
  return `upi://pay?${params.toString()}`;
}
