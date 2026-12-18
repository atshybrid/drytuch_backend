import { storeApi } from '@/lib/api/store';
import { ApiError } from '@/lib/api/client';
import type { StoreOrder } from '@/lib/api/types';
import { openRazorpayCheckout, type RazorpayCheckoutPrefill, type RazorpayCheckoutResult } from '@/lib/razorpay-checkout';

declare global {
  interface Window {
    Cashfree?: (opts: { mode: 'sandbox' | 'production' }) => {
      checkout: (opts: {
        paymentSessionId: string;
        redirectTarget?: '_self' | '_blank';
      }) => Promise<{ error?: { message?: string } }>;
    };
  }
}

export type StoreCheckoutPrefill = RazorpayCheckoutPrefill;

export type StoreCheckoutResult = RazorpayCheckoutResult;

function loadCashfreeScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Cashfree) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    script.onload = () => resolve(Boolean(window.Cashfree));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

async function pollCashfreePaid(orderId: string, attempts = 24): Promise<boolean> {
  for (let i = 0; i < attempts; i++) {
    const st = await storeApi.paymentStatus(orderId);
    if (st.paymentStatus === 'PAID' || st.paymentStatus === 'PARTIAL') {
      return true;
    }
    await new Promise((r) => setTimeout(r, 2500));
  }
  return false;
}

type OpenStoreCheckoutOptions = {
  order: Pick<StoreOrder, 'id' | 'orderNumber' | 'total'>;
  brandName: string;
  prefill: StoreCheckoutPrefill;
  productIds: string[];
  cartItems: Array<{ productId: string; quantity: number }>;
  returnUrl?: string;
  onPurchase?: (orderNumber: string, total: number) => void;
};

/** Store checkout — Razorpay or Cashfree from admin payment gateway setting. */
export async function openStoreCheckout(
  opts: OpenStoreCheckoutOptions,
): Promise<StoreCheckoutResult> {
  const { order, brandName, prefill, onPurchase } = opts;
  const trackReturn =
    opts.returnUrl ??
    (typeof window !== 'undefined'
      ? `${window.location.origin}/track?orderNumber=${encodeURIComponent(order.orderNumber)}&email=${encodeURIComponent(prefill.email)}`
      : undefined);

  let session;
  try {
    session = await storeApi.paymentCreate(order.id, trackReturn);
  } catch (err) {
    const msg =
      err instanceof ApiError ? err.message : 'Could not start online payment';
    return { ok: false, reason: 'load_failed', message: msg };
  }

  if (session.gateway === 'CASHFREE' && session.paymentSessionId) {
    const scriptOk = await loadCashfreeScript();
    if (!scriptOk || !window.Cashfree) {
      return {
        ok: false,
        reason: 'load_failed',
        message: 'Failed to load Cashfree checkout.',
      };
    }
    const mode = session.cashfreeMode === 'production' ? 'production' : 'sandbox';
    const cashfree = window.Cashfree({ mode });
    try {
      const result = await cashfree.checkout({
        paymentSessionId: session.paymentSessionId,
        redirectTarget: '_self',
      });
      if (result?.error) {
        return {
          ok: false,
          reason: 'verify_failed',
          message: result.error.message ?? 'Cashfree checkout failed',
        };
      }
    } catch {
      return { ok: false, reason: 'dismissed' };
    }

    const paid = await pollCashfreePaid(order.id);
    if (!paid) {
      return {
        ok: false,
        reason: 'verify_failed',
        message: 'Payment not confirmed yet. Refresh track order or try again.',
      };
    }
    onPurchase?.(order.orderNumber, Number(order.total));
    return { ok: true, orderNumber: order.orderNumber };
  }

  return openRazorpayCheckout({
    order,
    brandName,
    prefill,
    productIds: opts.productIds,
    cartItems: opts.cartItems,
    onPurchase,
    paymentSession: session.gateway === 'RAZORPAY' ? session : undefined,
  });
}
