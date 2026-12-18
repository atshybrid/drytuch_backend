/** Receipt thank-you (thermal UTF-8) — English only. */

export type ReceiptThankYou = {
  primary: string;
  secondary: string;
};

export function thankYouForBranchState(_state: string | null | undefined): ReceiptThankYou {
  return {
    primary: 'Thank you!',
    secondary: 'Visit again',
  };
}

/** CODE128-safe payload from bill number. */
export function barcodePayloadFromBillNo(billNo: string): string {
  const clean = billNo.replace(/[^\w\-./+]/g, '').trim();
  return clean.length >= 4 ? clean.slice(0, 40) : billNo.replace(/\s/g, '').slice(0, 40);
}
