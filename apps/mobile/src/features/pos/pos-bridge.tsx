import React, { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import { Alert } from 'react-native';
import { ApiError } from '@gumasta/mobile-api';
import { API_BASE_URL } from '../../config';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { useBranchSalePrint, prefetchRetailBranchForPrint } from '../../hooks/use-branch-sale-print';
import { isSalePrinterReady } from '../../lib/printer-sale-ready';
import { usePrinter } from '../../lib/printer-context';
import type { CatalogProduct } from '../../screens/manufacturing/sales/sale-types';
import type { Bill, Customer, PayMode, TenderMode } from './store';
import { calc, usePos } from './store';

export type PosBridgeValue = {
  branchId: string;
  branchLabel: string;
  gstTreatment: string;
  catalog: CatalogProduct[];
  printerReady: boolean;
  completeSale: (draft: Bill) => Promise<Bill>;
  /** OPEN bill + pending UPI row — for Cashfree payment-link QR before webhook confirms. */
  createPendingUpiSupplyBill: (draft: Bill) => Promise<{
    billId: string;
    billNo: string;
    apiPayload: Record<string, unknown>;
  }>;
  printSavedBill: (billPayload: Record<string, unknown>) => Promise<void>;
  lookupCustomers: (digits: string) => Promise<Customer[]>;
  quickCreateCustomer: (name: string, mobile: string) => Promise<Customer>;
  validateDiscountCode: (
    code: string,
    customer?: { partnerId?: string; mobile?: string },
  ) => Promise<{ code: string; pct: number; flat?: number }>;
};

const PosBridgeCtx = createContext<PosBridgeValue | null>(null);

export function usePosBridge() {
  const v = useContext(PosBridgeCtx);
  if (!v) throw new Error('usePosBridge outside PosBridgeProvider');
  return v;
}

function payModeToApi(m: PayMode): 'CASH' | 'UPI' | 'BANK' | 'SPLIT' {
  if (m === 'Cash') return 'CASH';
  if (m === 'UPI') return 'UPI';
  if (m === 'Card') return 'BANK';
  return 'SPLIT';
}

function tenderModeToApi(m: TenderMode): 'CASH' | 'UPI' | 'BANK' {
  if (m === 'Cash') return 'CASH';
  if (m === 'UPI') return 'UPI';
  return 'BANK';
}

function splitPaymentsFromBill(draft: Bill) {
  if (draft.m !== 'Split') return undefined;
  if (draft.split?.length) {
    return draft.split.map((l) => ({
      paymentMode: tenderModeToApi(l.mode),
      amount: l.amount,
    }));
  }
  if (draft.sc != null && draft.su != null) {
    return [
      { paymentMode: 'CASH' as const, amount: draft.sc },
      { paymentMode: 'UPI' as const, amount: draft.su },
    ];
  }
  return undefined;
}

export function PosBridgeProvider({
  branchId,
  branchLabel,
  gstTreatment,
  catalog,
  children,
  onAfterSale,
}: {
  branchId: string;
  branchLabel: string;
  gstTreatment: string;
  catalog: CatalogProduct[];
  children: React.ReactNode;
  onAfterSale?: () => void;
}) {
  const { s } = usePos();
  const { config, nativeAvailable } = usePrinter();
  const printBranchBill = useBranchSalePrint();
  const printerReady = isSalePrinterReady(nativeAvailable, config);

  useEffect(() => {
    prefetchRetailBranchForPrint(branchId);
  }, [branchId]);

  const completeSale = useCallback(
    async (draft: Bill): Promise<Bill> => {
      const cart = Object.fromEntries(draft.lines.map(([id, q]) => [id, q]));
      const c = calc({ ...s, cart });
      const couponApplied = s.coupon.applied && Boolean(s.coupon.code.trim());
      const cust = s.cust;
      const digits = cust.ph?.replace(/\D/g, '').slice(-10);

      const payments = splitPaymentsFromBill(draft);

      const res = await manufacturingApi.createSupplyBill({
        retailBranchId: branchId,
        partnerId: cust.partnerId,
        customerName: digits ? `${cust.n} (${digits})` : cust.n,
        customerMobile: digits || undefined,
        saleChannel: 'RETAIL_BRANCH',
        paymentMode: payModeToApi(draft.m),
        payments,
        transactionRef: draft.transactionRef?.trim() || undefined,
        cashfreeOrderId: draft.cashfreeOrderId?.trim() || undefined,
        razorpayOrderId: draft.razorpayOrderId?.trim() || undefined,
        razorpayPaymentId: draft.razorpayPaymentId?.trim() || undefined,
        razorpaySignature: draft.razorpaySignature?.trim() || undefined,
        paymentAwaitingApproval: draft.paymentAwaitingApproval === true,
        paymentProofUrl: draft.paymentProofUrl?.trim() || undefined,
        paymentProofName: draft.paymentProofName?.trim() || undefined,
        gstTreatment,
        discountCode: couponApplied ? s.coupon.code.trim() : undefined,
        lines: c.lines.map((l) => ({
          tenantProductVariantId: l.it.variantId,
          productName: l.it.n,
          quantity: l.q,
          rate: l.it.p,
          uom: 'PCS',
          ...(l.it.productionBatchId ? { productionBatchId: l.it.productionBatchId } : {}),
        })),
      });
      const data = unwrapData<{ bill?: Record<string, unknown> }>(res.data);
      const billPayload = data.bill;
      if (!billPayload) throw new Error('Bill not saved');
      const billNo = billPayload.billNo != null ? String(billPayload.billNo) : draft.no;
      onAfterSale?.();
      return {
        ...draft,
        no: billNo,
        apiPayload: billPayload,
      };
    },
    [branchId, gstTreatment, onAfterSale, s],
  );

  const createPendingUpiSupplyBill = useCallback(
    async (draft: Bill): Promise<{ billId: string; billNo: string; apiPayload: Record<string, unknown> }> => {
      const cart = Object.fromEntries(draft.lines.map(([id, q]) => [id, q]));
      const c = calc({ ...s, cart });
      const couponApplied = s.coupon.applied && Boolean(s.coupon.code.trim());
      const cust = s.cust;
      const digits = cust.ph?.replace(/\D/g, '').slice(-10);

      const res = await manufacturingApi.createSupplyBill({
        retailBranchId: branchId,
        partnerId: cust.partnerId,
        customerName: digits ? `${cust.n} (${digits})` : cust.n,
        customerMobile: digits || undefined,
        saleChannel: 'RETAIL_BRANCH',
        paymentMode: 'UPI',
        paymentAwaitingApproval: true,
        gstTreatment,
        discountCode: couponApplied ? s.coupon.code.trim() : undefined,
        lines: c.lines.map((l) => ({
          tenantProductVariantId: l.it.variantId,
          productName: l.it.n,
          quantity: l.q,
          rate: l.it.p,
          uom: 'PCS',
          ...(l.it.productionBatchId ? { productionBatchId: l.it.productionBatchId } : {}),
        })),
      });
      const data = unwrapData<{ bill?: Record<string, unknown> }>(res.data);
      const billPayload = data.bill;
      if (!billPayload?.id) throw new Error('Bill not saved');
      return {
        billId: String(billPayload.id),
        billNo: billPayload.billNo != null ? String(billPayload.billNo) : draft.no,
        apiPayload: billPayload,
      };
    },
    [branchId, gstTreatment, s],
  );

  const printSavedBill = useCallback(
    async (billPayload: Record<string, unknown>) => {
      if (!printerReady) throw new Error('PRINTER_OFFLINE');
      await printBranchBill(branchId, billPayload);
    },
    [branchId, printBranchBill, printerReady],
  );

  const lookupCustomers = useCallback(async (digits: string): Promise<Customer[]> => {
    const res = await manufacturingApi.listCustomers(digits);
    const data = unwrapData<{ partners?: Array<Record<string, unknown>> }>(res.data);
    const partners = data.partners ?? [];
    let seq = 1;
    return partners.map((p) => {
      seq += 1;
      return {
        id: seq,
        partnerId: String(p.id),
        n: String(p.displayName ?? 'Customer'),
        ph: String(p.mobile ?? digits),
        due: 0,
      };
    });
  }, []);

  const validateDiscountCode = useCallback(
    async (code: string, customer?: { partnerId?: string; mobile?: string }) => {
      const res = await manufacturingApi.validateRetailDiscountCode(branchId, {
        code: code.trim(),
        partnerId: customer?.partnerId,
        customerMobile: customer?.mobile?.replace(/\D/g, '').slice(-10) || undefined,
      });
      const data = unwrapData<{ discountPercent?: number; discountAmount?: number; code?: string }>(res.data);
      const flat = Number(data.discountAmount ?? 0);
      const pct = Number(data.discountPercent ?? 0);
      if (flat <= 0 && pct <= 0) throw new Error('Code not valid');
      return { pct, flat: flat > 0 ? flat : undefined, code: data.code?.trim() || code.trim() };
    },
    [branchId],
  );

  const quickCreateCustomer = useCallback(async (name: string, mobile: string): Promise<Customer> => {
    const res = await manufacturingApi.quickCreateCustomer({ displayName: name.trim(), mobile });
    const data = unwrapData<{ partner?: Record<string, unknown> }>(res.data);
    const p = data.partner;
    if (!p?.id) throw new Error('Could not save customer');
    return {
      id: Date.now(),
      partnerId: String(p.id),
      n: String(p.displayName ?? name),
      ph: mobile,
      due: 0,
    };
  }, []);

  const value = useMemo(
    () => ({
      branchId,
      branchLabel,
      gstTreatment,
      catalog,
      printerReady,
      completeSale,
      createPendingUpiSupplyBill,
      printSavedBill,
      lookupCustomers,
      quickCreateCustomer,
      validateDiscountCode,
    }),
    [
      branchId,
      branchLabel,
      gstTreatment,
      catalog,
      printerReady,
      completeSale,
      createPendingUpiSupplyBill,
      printSavedBill,
      lookupCustomers,
      quickCreateCustomer,
      validateDiscountCode,
    ],
  );

  return <PosBridgeCtx.Provider value={value}>{children}</PosBridgeCtx.Provider>;
}

export async function runCompleteSaleWithUi(bridge: PosBridgeValue, draft: Bill): Promise<Bill> {
  try {
    return await bridge.completeSale(draft);
  } catch (e) {
    let msg = e instanceof Error ? e.message : 'Could not save bill';
    if (e instanceof ApiError && e.status === 0) {
      msg = `Network error — API not reachable (${API_BASE_URL}).`;
    }
    Alert.alert('Sale failed', msg);
    throw e;
  }
}
