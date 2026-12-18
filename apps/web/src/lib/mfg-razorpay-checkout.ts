import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { loadRazorpayScript } from '@/lib/razorpay-checkout';

export type MfgRazorpayCollectResult =
  | {
      ok: true;
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    }
  | { ok: false; reason: 'dismissed' | 'failed' | 'load_failed'; message?: string };

export type MfgRazorpaySession = {
  orderId: string;
  amount: number;
  amountInr?: number;
  currency: string;
  keyId: string;
  qrId?: string | null;
  qrImageUrl?: string | null;
  qrUrl?: string | null;
  paymentLinkId?: string | null;
  qrCollectMode?: 'upi_qr' | 'payment_link';
};

export async function createMfgRazorpaySession(opts: {
  retailBranchId: string;
  amountInr: number;
  customerName?: string;
  customerMobile?: string;
}): Promise<{ ok: true; session: MfgRazorpaySession } | { ok: false; message: string }> {
  try {
    const session = await manufacturingApi.createRazorpayCollectOrder({
      retailBranchId: opts.retailBranchId,
      amountInr: opts.amountInr,
      customerName: opts.customerName,
      customerMobile: opts.customerMobile,
    });
    return { ok: true, session };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof ApiError ? err.message : 'Could not start Razorpay payment',
    };
  }
}

export async function openMfgRazorpayCheckout(opts: {
  retailBranchId: string;
  amountInr: number;
  customerName?: string;
  customerMobile?: string;
  brandName?: string;
  existingSession?: MfgRazorpaySession;
}): Promise<MfgRazorpayCollectResult> {
  let session: MfgRazorpaySession;
  if (opts.existingSession) {
    session = opts.existingSession;
  } else {
    const created = await createMfgRazorpaySession(opts);
    if (!created.ok) {
      return { ok: false, reason: 'load_failed', message: created.message };
    }
    session = created.session;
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
      key: session.keyId,
      amount: session.amount,
      currency: session.currency || 'INR',
      name: opts.brandName ?? 'Gumasta',
      description: `UPI collect · ₹${opts.amountInr.toFixed(2)}`,
      order_id: session.orderId,
      prefill: {
        name: opts.customerName ?? '',
        contact: opts.customerMobile ?? '',
      },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        try {
          await manufacturingApi.verifyRazorpayCollect({
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          });
          resolve({
            ok: true,
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          });
        } catch (verifyErr) {
          resolve({
            ok: false,
            reason: 'failed',
            message:
              verifyErr instanceof ApiError ? verifyErr.message : 'Payment verification failed',
          });
        }
      },
      modal: {
        ondismiss: () => {
          resolve({ ok: false, reason: 'dismissed' });
        },
      },
      theme: { color: '#065F46' },
    });
    const maybeRzp = rzp as { on?: (ev: string, cb: (resp: { error?: { description?: string } }) => void) => void };
    maybeRzp.on?.('payment.failed', (resp) => {
      resolve({
        ok: false,
        reason: 'failed',
        message: resp.error?.description || 'Payment failed',
      });
    });
    rzp.open();
  });
}
