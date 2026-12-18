/** Reuse one pending payment-link bill per POS cart (avoids orphan OPEN bills on back/retry). */

type Session = {
  branchId: string;
  fingerprint: string;
  billId: string;
};

let active: Session | null = null;

export function posCartFingerprint(
  branchId: string,
  lines: Array<[number, number]>,
  total: number,
  couponCode: string,
): string {
  const lineKey = lines
    .slice()
    .sort((a, b) => a[0] - b[0])
    .map(([id, q]) => `${id}x${q}`)
    .join(',');
  return `${branchId}|${lineKey}|${total}|${couponCode.trim()}`;
}

export function getPosPendingUpiBillId(branchId: string, fingerprint: string): string | undefined {
  if (active?.branchId === branchId && active.fingerprint === fingerprint) return active.billId;
  return undefined;
}

export function setPosPendingUpiBillId(branchId: string, fingerprint: string, billId: string) {
  active = { branchId, fingerprint, billId };
}

export function clearPosPendingUpiBill() {
  active = null;
}
