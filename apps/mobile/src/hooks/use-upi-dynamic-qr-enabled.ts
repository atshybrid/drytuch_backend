import { useCallback, useEffect, useState } from 'react';
import { manufacturingApi } from '../lib/api';
import { unwrapData } from '../lib/unwrap';

type DeskConfig = {
  upiDynamicQrEnabled?: boolean;
  upiPaymentLinkEnabled?: boolean;
  razorpayCheckoutEnabled?: boolean;
};

type DeskCache = {
  dynamic: boolean;
  paymentLink: boolean;
  razorpay: boolean;
};

let cached: DeskCache | null = null;
let cacheAt = 0;
const CACHE_MS = 60_000;

export function clearUpiDynamicQrDeskCache() {
  cached = null;
  cacheAt = 0;
}

export function useUpiDynamicQrEnabled() {
  const [enabled, setEnabled] = useState(cached?.dynamic ?? true);
  const [paymentLinkEnabled, setPaymentLinkEnabled] = useState(cached?.paymentLink ?? true);
  const [razorpayCheckoutEnabled, setRazorpayCheckoutEnabled] = useState(cached?.razorpay ?? false);
  const [loading, setLoading] = useState(cached === null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await manufacturingApi.getPaymentCollectDesk();
      const data = unwrapData<DeskConfig>(res.data);
      const dynamic = data.upiDynamicQrEnabled !== false;
      const link = data.upiPaymentLinkEnabled !== false;
      const razorpay = data.razorpayCheckoutEnabled === true;
      cached = { dynamic, paymentLink: link, razorpay };
      cacheAt = Date.now();
      setEnabled(dynamic);
      setPaymentLinkEnabled(link);
      setRazorpayCheckoutEnabled(razorpay);
    } catch {
      setEnabled(false);
      setPaymentLinkEnabled(false);
      setRazorpayCheckoutEnabled(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (cached !== null && Date.now() - cacheAt < CACHE_MS) {
      setEnabled(cached.dynamic);
      setPaymentLinkEnabled(cached.paymentLink);
      setRazorpayCheckoutEnabled(cached.razorpay);
      setLoading(false);
      return;
    }
    void reload();
  }, [reload]);

  return {
    upiDynamicQrEnabled: enabled,
    upiPaymentLinkEnabled: paymentLinkEnabled,
    razorpayCheckoutEnabled,
    loading,
    reload,
  };
}
