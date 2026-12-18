'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw, X } from 'lucide-react';
import { toast } from 'sonner';
import { formatInr } from '@/lib/utils';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { MfgBtn, MfgField, MfgInput } from '@/components/manufacturing/manufacturing-ui';
import { RetailUpiChannelBadge } from '@/components/manufacturing/retail-upi-payment-ui';
import {
  createMfgRazorpaySession,
  openMfgRazorpayCheckout,
  type MfgRazorpaySession,
} from '@/lib/mfg-razorpay-checkout';

export type BranchUpiCollectResult =
  | {
      kind: 'razorpay';
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature?: string;
    }
  | { kind: 'cashfree'; cashfreeOrderId: string }
  | { kind: 'manual'; transactionRef: string };

type Props = {
  open: boolean;
  onClose: () => void;
  retailBranchId: string;
  amountInr: number;
  customerName?: string;
  customerMobile?: string;
  dynamicQrEnabled: boolean;
  razorpayCheckoutEnabled?: boolean;
  onCollected: (result: BranchUpiCollectResult) => void;
};

type QrPayload = {
  orderId: string;
  amountInr: number;
  qrBase64?: string | null;
  legalEntityId?: string | null;
};

export function BranchUpiCollectDialog({
  open,
  onClose,
  retailBranchId,
  amountInr,
  customerName,
  customerMobile,
  dynamicQrEnabled,
  razorpayCheckoutEnabled = false,
  onCollected,
}: Props) {
  const [phase, setPhase] = useState<'loading' | 'razorpay' | 'qr' | 'manual'>(
    razorpayCheckoutEnabled ? 'razorpay' : dynamicQrEnabled ? 'loading' : 'manual',
  );
  const [qr, setQr] = useState<QrPayload | null>(null);
  const [rzp, setRzp] = useState<MfgRazorpaySession | null>(null);
  const [loadError, setLoadError] = useState('');
  const [statusHint, setStatusHint] = useState('Waiting for payment…');
  const [manualDigits, setManualDigits] = useState('');
  const [paying, setPaying] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const paidRef = useRef(false);

  const stopPoll = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const loadQr = useCallback(async () => {
    setPhase('loading');
    setLoadError('');
    try {
      const data = await manufacturingApi.createRetailCashfreeUpiQr({
        retailBranchId,
        amountInr,
        customerName,
        customerMobile,
      });
      if (!data.qrBase64) throw new Error('Cashfree did not return a QR image');
      setQr({
        orderId: data.orderId,
        amountInr: data.amountInr,
        qrBase64: data.qrBase64,
        legalEntityId: data.legalEntityId ?? null,
      });
      setPhase('qr');
      setStatusHint('Ask customer to scan with any UPI app');
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Could not load QR';
      setLoadError(msg);
      setPhase('manual');
      setStatusHint('Enter UPI reference after customer pays');
    }
  }, [amountInr, customerMobile, customerName, retailBranchId]);

  const finishRazorpay = useCallback(
    (paid: {
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature?: string;
    }) => {
      if (paidRef.current) return;
      paidRef.current = true;
      stopPoll();
      onCollected({ kind: 'razorpay', ...paid });
    },
    [onCollected, stopPoll],
  );

  const loadRazorpayQr = useCallback(async () => {
    setPhase('loading');
    setLoadError('');
    setRzp(null);
    paidRef.current = false;
    setStatusHint('Creating Razorpay QR…');
    const created = await createMfgRazorpaySession({
      retailBranchId,
      amountInr,
      customerName,
      customerMobile,
    });
    if (!created.ok) {
      setLoadError(created.message);
      setPhase('razorpay');
      setStatusHint('Could not create QR — try checkout or enter UPI reference');
      return;
    }
    setRzp(created.session);
    setPhase('razorpay');
    setStatusHint(
      created.session.qrCollectMode === 'payment_link'
        ? 'Scan may open browser — enable UPI QR Codes in Razorpay Dashboard for direct app pay'
        : created.session.qrImageUrl || created.session.qrUrl
          ? 'Ask customer to scan with GPay / PhonePe / any UPI app'
          : 'QR not available — open checkout on this screen',
    );
  }, [amountInr, customerMobile, customerName, retailBranchId]);

  const payRazorpay = useCallback(async () => {
    setPaying(true);
    setLoadError('');
    setStatusHint('Opening Razorpay…');
    try {
      const result = await openMfgRazorpayCheckout({
        retailBranchId,
        amountInr,
        customerName,
        customerMobile,
        existingSession: rzp ?? undefined,
      });
      if (result.ok) {
        finishRazorpay({
          razorpayOrderId: result.razorpayOrderId,
          razorpayPaymentId: result.razorpayPaymentId,
          razorpaySignature: result.razorpaySignature,
        });
        return;
      }
      if (result.reason === 'dismissed') {
        setStatusHint('Checkout closed — wait for QR payment or try again');
      } else {
        setLoadError(result.message || 'Payment failed');
        setStatusHint('Razorpay did not complete');
      }
    } finally {
      setPaying(false);
    }
  }, [amountInr, customerMobile, customerName, finishRazorpay, retailBranchId, rzp]);

  useEffect(() => {
    if (!open) {
      stopPoll();
      return;
    }
    setManualDigits('');
    setLoadError('');
    paidRef.current = false;
    if (razorpayCheckoutEnabled) {
      void loadRazorpayQr();
      return;
    }
    if (!dynamicQrEnabled) {
      setPhase('manual');
      setStatusHint('Enter last 5 digits of UPI transaction ID');
      return;
    }
    void loadQr();
    return () => stopPoll();
  }, [open, dynamicQrEnabled, razorpayCheckoutEnabled, loadQr, loadRazorpayQr, stopPoll]);

  useEffect(() => {
    if (!open || phase !== 'qr' || !qr?.orderId) return;
    stopPoll();
    pollRef.current = setInterval(() => {
      void (async () => {
        try {
          const st = await manufacturingApi.getCashfreeOrderStatus(
            qr.orderId,
            qr.legalEntityId ?? undefined,
          );
          if (st.paid) {
            stopPoll();
            onCollected({ kind: 'cashfree', cashfreeOrderId: qr.orderId });
          } else if (st.orderStatus) {
            setStatusHint(`Status: ${st.orderStatus}`);
          }
        } catch {
          // keep polling
        }
      })();
    }, 3500);
    return () => stopPoll();
  }, [open, phase, qr, onCollected, stopPoll]);

  useEffect(() => {
    if (!open || phase !== 'razorpay' || !rzp?.orderId) return;
    stopPoll();
    pollRef.current = setInterval(() => {
      void (async () => {
        try {
          const st = await manufacturingApi.getRazorpayCollectOrderStatus(rzp.orderId, {
            paymentLinkId: rzp.paymentLinkId ?? undefined,
            qrId: rzp.qrId ?? undefined,
          });
          if (st.paid && st.paymentId) {
            finishRazorpay({
              razorpayOrderId: rzp.orderId,
              razorpayPaymentId: st.paymentId,
            });
          } else if (st.orderStatus) {
            setStatusHint(`Waiting for customer to pay… (${st.orderStatus})`);
          }
        } catch {
          /* keep polling */
        }
      })();
    }, 1200);
    return () => stopPoll();
  }, [open, phase, rzp, finishRazorpay, stopPoll]);

  const submitManual = () => {
    const digits = manualDigits.replace(/\D/g, '').slice(-5);
    if (digits.length < 5) {
      toast.error('Enter at least 5 digits from the UPI transaction ID');
      return;
    }
    onCollected({ kind: 'manual', transactionRef: `UPI-${digits}` });
  };

  if (!open) return null;

  const qrSrc = qr?.qrBase64
    ? qr.qrBase64.startsWith('data:')
      ? qr.qrBase64
      : `data:image/png;base64,${qr.qrBase64}`
    : null;

  const rzpQrSrc = rzp?.qrImageUrl
    ? rzp.qrImageUrl.startsWith('data:') || rzp.qrImageUrl.startsWith('http')
      ? rzp.qrImageUrl
      : `data:image/png;base64,${rzp.qrImageUrl}`
    : null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/45 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
          <div>
            <p className="font-bold text-stone-900">UPI · {formatInr(amountInr)}</p>
            <div className="flex flex-wrap items-center gap-2 mt-0.5">
              {phase === 'razorpay' ? (
                <RetailUpiChannelBadge channel="razorpay" size="xs" short />
              ) : phase === 'qr' ? (
                <RetailUpiChannelBadge channel="cashfree" size="xs" short />
              ) : phase === 'manual' ? (
                <RetailUpiChannelBadge channel="manual_ref" size="xs" short />
              ) : null}
              <p className="text-xs text-stone-500">{statusHint}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-lg hover:bg-stone-100" aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto">
          {phase === 'loading' ? (
            <div className="flex flex-col items-center gap-3 py-8 text-stone-600">
              <Loader2 className="animate-spin" size={28} />
              <p className="text-sm">Loading payment QR…</p>
            </div>
          ) : null}

          {phase === 'razorpay' ? (
            <div className="space-y-3">
              {rzpQrSrc ? (
                <div className="flex flex-col items-center gap-3">
                  <img
                    src={rzpQrSrc}
                    alt="Razorpay UPI QR"
                    className="w-56 h-56 rounded-xl border border-stone-200 bg-white"
                  />
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 text-sm text-emerald-800 font-medium"
                    onClick={() => void loadRazorpayQr()}
                  >
                    <RefreshCw size={16} />
                    Refresh QR
                  </button>
                </div>
              ) : (
                <p className="text-sm text-stone-600">
                  Ask the customer to pay with Razorpay checkout if the QR does not appear.
                </p>
              )}
              {loadError ? (
                <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3">{loadError}</p>
              ) : null}
              <MfgBtn className="w-full" onClick={() => void payRazorpay()} disabled={paying}>
                {paying ? 'Waiting for Razorpay…' : `Pay ${formatInr(amountInr)} in this browser`}
              </MfgBtn>
              <button
                type="button"
                className="w-full text-sm text-stone-600 underline"
                onClick={() => {
                  stopPoll();
                  setPhase('manual');
                  setStatusHint('Manual UPI reference');
                }}
              >
                Customer paid already? Enter transaction ID
              </button>
            </div>
          ) : null}

          {phase === 'qr' && qrSrc ? (
            <div className="flex flex-col items-center gap-3">
              <img src={qrSrc} alt="UPI QR code" className="w-56 h-56 rounded-xl border border-stone-200" />
              <button
                type="button"
                className="inline-flex items-center gap-2 text-sm text-emerald-800 font-medium"
                onClick={() => void loadQr()}
              >
                <RefreshCw size={16} />
                Refresh QR
              </button>
            </div>
          ) : null}

          {phase === 'manual' ? (
            <div className="space-y-3">
              {loadError ? (
                <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3">{loadError}</p>
              ) : null}
              <MfgField label="UPI transaction ID (last 5 digits minimum)">
                <MfgInput
                  inputMode="numeric"
                  value={manualDigits}
                  onChange={(e) => setManualDigits(e.target.value)}
                  placeholder="e.g. 12345"
                  autoComplete="off"
                />
              </MfgField>
              <p className="text-xs text-stone-500">
                Bill saves as pending until accounts approves the UPI on web (Sales → pending payments).
              </p>
              <MfgBtn className="w-full" onClick={submitManual}>
                Confirm UPI & complete sale
              </MfgBtn>
            </div>
          ) : null}

          {dynamicQrEnabled && phase === 'qr' ? (
            <button
              type="button"
              className="w-full text-sm text-stone-600 underline"
              onClick={() => {
                setPhase('manual');
                stopPoll();
                setStatusHint('Manual UPI reference');
              }}
            >
              Customer paid already? Enter transaction ID
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
