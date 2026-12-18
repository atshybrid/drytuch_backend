/** Normalize thermal invoice barcode / manual entry for return-desk bill search. */

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isSupplyBillId(raw: string): boolean {
  return UUID_RE.test(raw.trim());
}

/** Query string for `searchRetailBillsForReturn` (not a UUID). */
export function invoiceScanToSearchQuery(scanned: string): string {
  const t = scanned.trim();
  if (!t) return '';
  const alnum = t.replace(/[^\w\-./+]/g, '').trim();
  if (alnum.length >= 2) return alnum;
  const digits = t.replace(/\D/g, '');
  if (digits.length >= 3) {
    const stripped = digits.replace(/^0+/, '');
    return stripped.length >= 2 ? stripped : digits;
  }
  return t;
}

/** Match scanned payload against displayed bill number (client filter fallback). */
export function billNoMatchesScan(billNo: string, scanned: string): boolean {
  const q = scanned.trim().toLowerCase();
  if (!q) return true;
  const no = billNo.trim().toLowerCase();
  if (no.includes(q)) return true;
  const qDigits = q.replace(/\D/g, '');
  if (qDigits.length >= 3) {
    const noDigits = no.replace(/\D/g, '');
    const qNorm = qDigits.replace(/^0+/, '') || qDigits;
    if (noDigits.includes(qDigits) || noDigits.includes(qNorm)) return true;
  }
  const searchQ = invoiceScanToSearchQuery(scanned).toLowerCase();
  return searchQ.length >= 2 && no.includes(searchQ);
}
