import { useCallback, useEffect, useState } from 'react';
import { manufacturingApi } from '../lib/api';
import { unwrapData } from '../lib/unwrap';

export type MyRetailDiscountCoupon = {
  id: string;
  code: string;
  discountPercent: number;
  customerName?: string | null;
  employeeName?: string | null;
  notes?: string | null;
  usesRemaining: number;
  discountAmount?: number;
  kind?: 'employee' | 'customer';
};

export type SaleDiscountCustomerContext = {
  /** Walk-in sale — no registered customer on the bill */
  isWalkIn: boolean;
  partnerId?: string;
  mobile?: string;
};

export function customerReadyForStaffDiscount(customer?: SaleDiscountCustomerContext): boolean {
  if (!customer || customer.isWalkIn) return false;
  const mobile = customer.mobile?.replace(/\D/g, '').slice(-10) ?? '';
  return mobile.length === 10;
}

export function useMyRetailDiscountCoupons(
  branchId: string | undefined,
  customer?: SaleDiscountCustomerContext,
) {
  const [coupons, setCoupons] = useState<MyRetailDiscountCoupon[]>([]);
  const [staffDiscountRequiresCustomer, setStaffDiscountRequiresCustomer] = useState(false);
  const [loading, setLoading] = useState(false);

  const customerKey = customer
    ? `${customer.isWalkIn ? 'w' : 'c'}:${customer.partnerId ?? ''}:${customer.mobile ?? ''}`
    : 'none';

  const reload = useCallback(async () => {
    if (!branchId) {
      setCoupons([]);
      setStaffDiscountRequiresCustomer(false);
      return;
    }
    setLoading(true);
    try {
      const isWalkIn = Boolean(customer?.isWalkIn);
      const mobile = customer?.mobile?.replace(/\D/g, '').slice(-10) || undefined;
      const res = await manufacturingApi.listMyRetailDiscountCodes(branchId, {
        walkIn: isWalkIn,
        partnerId: isWalkIn ? undefined : customer?.partnerId,
        customerMobile: isWalkIn ? undefined : mobile,
      });
      const data = unwrapData<{
        codes?: MyRetailDiscountCoupon[];
        staffDiscountRequiresCustomer?: boolean;
      }>(res.data);
      setCoupons(data.codes ?? []);
      setStaffDiscountRequiresCustomer(Boolean(data.staffDiscountRequiresCustomer));
    } catch (e) {
      if (__DEV__) {
        console.warn('[useMyRetailDiscountCoupons]', e instanceof Error ? e.message : e);
      }
      setCoupons([]);
      setStaffDiscountRequiresCustomer(!customerReadyForStaffDiscount(customer));
    } finally {
      setLoading(false);
    }
  }, [branchId, customerKey, customer?.isWalkIn, customer?.partnerId, customer?.mobile]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { coupons, staffDiscountRequiresCustomer, loading, reload };
}
