import { storeApi } from '@/lib/api/store';
import { ApiError } from '@/lib/api/client';
import type { StoreOrder } from '@/lib/api/types';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export type RazorpayCheckoutPrefill = {
  name: string;
  email: string;
  contact: string;
};

export type RazorpayCheckoutResult =
  | {
      ok: true;
      orderNumber: string;
      trackingNumber?: string | null;
      trackingUrl?: string | null;
    }
  | { ok: false; reason: 'dismissed' | 'verify_failed' | 'load_failed'; message?: string };

type OpenRazorpayOptions = {
  order: Pick<StoreOrder, 'id' | 'orderNumber' | 'total'>;
  brandName: string;
  prefill: RazorpayCheckoutPrefill;
  productIds: string[];
  cartItems: Array<{ productId: string; quantity: number }>;
  onPurchase?: (orderNumber: string, total: number) => void;
  /** When set, skips create API (used by openStoreCheckout). */
  paymentSession?: {
    razorpayOrderId: string;
    amount: number;
    currency: string;
    orderNumber: string;
    keyId: string;
  };
};

export async function openRazorpayCheckout(
  opts: OpenRazorpayOptions,
): Promise<RazorpayCheckoutResult> {
  const { order, brandName, prefill, onPurchase, paymentSession } = opts;

  let pay;
  try {
    pay = paymentSession ?? (await storeApi.razorpayCreate(order.id));
  } catch (err) {
    const msg =
      err instanceof ApiError ? err.message : 'Could not start Razorpay payment';
    return { ok: false, reason: 'load_failed', message: msg };
  }

  const scriptOk = await loadRazorpayScript();
  if (!scriptOk || !window.Razorpay) {
    return {
      ok: false,
      reason: 'load_failed',
      message: 'Failed to load Razorpay checkout. Check network or ad blockers.',
    };
  }

  return new Promise((resolve) => {
    const rzp = new window.Razorpay!({
      key: pay.keyId,
      amount: pay.amount,
      currency: pay.currency,
      name: brandName,
      description: `Order ${pay.orderNumber}`,
      order_id: pay.razorpayOrderId,
      prefill: {
        name: prefill.name,
        email: prefill.email,
        contact: prefill.contact,
      },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        try {
          const verified = await storeApi.razorpayVerify({
            orderId: order.id,
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          });
          // Pixel Purchase only after payment is verified — never on Pay click.
          onPurchase?.(verified.orderNumber || order.orderNumber, Number(order.total));
          resolve({
            ok: true,
            orderNumber: verified.orderNumber,
            trackingNumber: verified.trackingNumber,
            trackingUrl: verified.trackingUrl,
          });
        } catch (verifyErr) {
          resolve({
            ok: false,
            reason: 'verify_failed',
            message:
              verifyErr instanceof ApiError
                ? verifyErr.message
                : 'Payment verification failed',
          });
        }
      },
      modal: {
        ondismiss: () => {
          resolve({ ok: false, reason: 'dismissed' });
        },
      },
      theme: { color: '#1B4332' },
    });
    rzp.open();
  });
}
