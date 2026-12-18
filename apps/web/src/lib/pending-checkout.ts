const PENDING_KEY = 'gumasta_pending_checkout';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type PendingCheckout = {
  orderId: string;
  orderNumber: string;
  total: number;
  email: string;
  cartFingerprint: string;
  createdAt: number;
};

export function cartFingerprint(
  items: Array<{ productId: string; quantity: number }>,
): string {
  return items
    .map((i) => `${i.productId}:${i.quantity}`)
    .sort()
    .join('|');
}

export function loadPendingCheckout(): PendingCheckout | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingCheckout;
    if (Date.now() - parsed.createdAt > MAX_AGE_MS) {
      sessionStorage.removeItem(PENDING_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function savePendingCheckout(data: PendingCheckout) {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(data));
}

export function clearPendingCheckout() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(PENDING_KEY);
}

export function canReusePendingCheckout(
  pending: PendingCheckout | null,
  email: string,
  fingerprint: string,
): boolean {
  if (!pending) return false;
  if (pending.email.toLowerCase() !== email.toLowerCase()) return false;
  if (pending.cartFingerprint !== fingerprint) return false;
  if (Date.now() - pending.createdAt > MAX_AGE_MS) return false;
  return true;
}
