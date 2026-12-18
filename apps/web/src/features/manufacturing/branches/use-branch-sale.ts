'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import type { BranchCustomer } from '@/features/manufacturing/branches/branch-customer-picker';
import {
  billFromSupplyResponse,
  branchMetaFromRecord,
  openBranchThermalPreviewWindow,
  writeBranchThermalPreview,
  type BranchThermalBill,
  type BranchThermalPrintMeta,
} from '@/features/manufacturing/branches/branch-thermal-print';
import {
  branchSaleLineKey,
  parseOutletLots,
  type OutletLotOption,
} from '@/features/manufacturing/outlet-lot-options';

type GstTreatment = 'INCLUSIVE' | 'EXCLUSIVE';

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function parseDefaultGstTreatment(settings: unknown): GstTreatment {
  const cfg = (settings as { invoiceConfig?: { defaultGstTreatment?: string } } | undefined)?.invoiceConfig;
  return cfg?.defaultGstTreatment === 'INCLUSIVE' ? 'INCLUSIVE' : 'EXCLUSIVE';
}

export type BranchSaleReceipt = {
  billNo: string;
  grandTotal: number;
  thermalBill: BranchThermalBill;
  branchMeta: BranchThermalPrintMeta;
};

export type BranchSaleStockItem = {
  variantId: string;
  productName: string;
  variantName: string;
  sku: string | null;
  quantity: number;
  unitCost: number;
  gstPercent: number;
  imageUrl?: string | null;
  lotNo?: string | null;
  expiryDate?: string | null;
  outletLots?: OutletLotOption[];
};

export type BranchSaleCartLine = {
  variantId: string;
  qty: number;
  rate: number;
  productionBatchId?: string | null;
  lotNo?: string | null;
  expiryDate?: string | null;
};

export type { OutletLotOption };

export function useBranchSale({
  branchId,
  warehouseId,
  branchName,
}: {
  branchId: string;
  warehouseId: string;
  branchName: string;
}) {
  const [customer, setCustomer] = useState<BranchCustomer>({
    partnerId: null,
    customerName: 'Walk-in customer',
  });
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI'>('CASH');
  const [upiTransactionRef, setUpiTransactionRef] = useState('');
  const [upiCollectOpen, setUpiCollectOpen] = useState(false);
  const [cart, setCart] = useState<BranchSaleCartLine[]>([]);
  const [lastReceipt, setLastReceipt] = useState<BranchSaleReceipt | null>(null);
  const qc = useQueryClient();

  const deskQ = useQuery({
    queryKey: ['mfg-payment-collect-desk'],
    queryFn: () => manufacturingApi.getPaymentCollectDesk(),
    staleTime: 60_000,
  });
  const upiDynamicQrEnabled = deskQ.data?.upiDynamicQrEnabled !== false;
  const razorpayCheckoutEnabled = deskQ.data?.razorpayCheckoutEnabled === true;

  const stockQ = useQuery({
    queryKey: ['mfg-wh-stock-branch-sale', warehouseId],
    queryFn: () => manufacturingApi.warehouseStock(warehouseId, 'FINISHED_GOOD'),
  });

  const branchQ = useQuery({
    queryKey: ['mfg-retail-branch', branchId],
    queryFn: () => manufacturingApi.getRetailBranch(branchId),
  });

  const settingsQ = useQuery({
    queryKey: ['mfg-settings'],
    queryFn: manufacturingApi.settings,
  });

  const gstTreatment = useMemo(
    () => parseDefaultGstTreatment(settingsQ.data?.settings),
    [settingsQ.data?.settings],
  );

  const catalog = useMemo(() => {
    const items = (stockQ.data?.items ?? []) as Array<Record<string, unknown>>;
    return items.map((item) => ({
      variantId: String(item.variantId),
      productName: String(item.productName ?? ''),
      variantName: String(item.variantName ?? ''),
      sku: (item.sku as string | null) ?? null,
      quantity: Number(item.quantity ?? 0),
      unitCost: Number(item.unitCost ?? 0),
      gstPercent: Number(item.gstPercent ?? 18),
      lotNo: item.lotNo != null ? String(item.lotNo) : null,
      expiryDate: item.expiryDate != null ? String(item.expiryDate) : null,
      outletLots: parseOutletLots(item),
    })) as BranchSaleStockItem[];
  }, [stockQ.data]);

  const catalogMap = useMemo(() => new Map(catalog.map((c) => [c.variantId, c])), [catalog]);

  const cartQty = (variantId: string) =>
    cart.filter((l) => l.variantId === variantId).reduce((s, l) => s + l.qty, 0);

  const outletLotsFor = (variantId: string) => catalogMap.get(variantId)?.outletLots ?? [];

  const setCartQty = (
    lineKey: string,
    qty: number,
    opts?: { variantId?: string; defaultRate?: number; productionBatchId?: string | null },
  ) => {
    const variantId = opts?.variantId ?? lineKey.split(':')[0];
    const item = catalogMap.get(variantId);
    if (!item) return;
    const productionBatchId = opts?.productionBatchId ?? (lineKey.includes(':') ? lineKey.split(':')[1] || null : null);
    const lot = item.outletLots?.find((l) => l.productionBatchId === productionBatchId);
    const max = lot?.quantityRemaining ?? item.quantity;
    const nextQty = Math.min(Math.max(qty, 0), max > 0 ? max : qty);
    if (nextQty <= 0) {
      setCart((rows) => rows.filter((r) => branchSaleLineKey(r.variantId, r.productionBatchId) !== lineKey));
      return;
    }
    setCart((rows) => {
      const i = rows.findIndex((r) => branchSaleLineKey(r.variantId, r.productionBatchId) === lineKey);
      if (i >= 0) {
        return rows.map((r, idx) => (idx === i ? { ...r, qty: nextQty } : r));
      }
      return [
        ...rows,
        {
          variantId,
          qty: nextQty,
          rate: opts?.defaultRate ?? item.unitCost,
          productionBatchId: productionBatchId || null,
          lotNo: lot?.batchNo ?? lot?.lotNo ?? item.lotNo,
          expiryDate: lot?.expiryDate ?? item.expiryDate,
        },
      ];
    });
  };

  const setCartRate = (lineKey: string, rate: number) => {
    setCart((rows) =>
      rows.map((r) =>
        branchSaleLineKey(r.variantId, r.productionBatchId) === lineKey ? { ...r, rate } : r,
      ),
    );
  };

  const setCartLot = (lineKey: string, lot: OutletLotOption) => {
    setCart((rows) =>
      rows.map((r) => {
        if (branchSaleLineKey(r.variantId, r.productionBatchId) !== lineKey) return r;
        const capped = Math.min(r.qty, lot.quantityRemaining);
        return {
          ...r,
          productionBatchId: lot.productionBatchId,
          lotNo: lot.batchNo ?? lot.lotNo,
          expiryDate: lot.expiryDate,
          qty: capped > 0 ? capped : r.qty,
        };
      }),
    );
  };

  const removeFromCart = (lineKey: string) => {
    setCart((rows) => rows.filter((r) => branchSaleLineKey(r.variantId, r.productionBatchId) !== lineKey));
  };

  const addOne = (variantId: string, lot?: OutletLotOption): 'pick_lot' | 'added' => {
    const item = catalogMap.get(variantId);
    if (!item) return 'added';
    const lots = item.outletLots ?? [];
    if (!lot && lots.length > 1) return 'pick_lot';
    const chosen = lot ?? (lots.length === 1 ? lots[0] : undefined);
    const lineKey = branchSaleLineKey(variantId, chosen?.productionBatchId);
    const current = cart.find((l) => branchSaleLineKey(l.variantId, l.productionBatchId) === lineKey)?.qty ?? 0;
    const max = chosen?.quantityRemaining ?? item.quantity;
    if (current >= max) {
      toast.error(`Only ${max} in stock${chosen ? ` for batch ${chosen.batchNo ?? chosen.lotNo}` : ''}`);
      return 'added';
    }
    setCartQty(lineKey, current + 1, {
      variantId,
      defaultRate: item.unitCost,
      productionBatchId: chosen?.productionBatchId ?? null,
    });
    return 'added';
  };

  const totals = useMemo(() => {
    let taxable = 0;
    let tax = 0;
    let grand = 0;
    let units = 0;
    for (const line of cart) {
      const item = catalogMap.get(line.variantId);
      if (!item) continue;
      const qty = line.qty;
      const rate = line.rate || item.unitCost;
      const gross = round2(qty * rate);
      const pct = item.gstPercent;
      let lineTaxable: number;
      let lineTax: number;
      let lineGrand: number;
      if (gstTreatment === 'INCLUSIVE' && pct > 0) {
        lineTaxable = round2(gross / (1 + pct / 100));
        lineTax = round2(gross - lineTaxable);
        lineGrand = gross;
      } else {
        lineTaxable = gross;
        lineTax = round2(lineTaxable * (pct / 100));
        lineGrand = round2(lineTaxable + lineTax);
      }
      taxable += lineTaxable;
      tax += lineTax;
      grand += lineGrand;
      units += qty;
    }
    return {
      taxable: round2(taxable),
      tax: round2(tax),
      grand: round2(grand),
      units,
      lineCount: cart.length,
      gstTreatment,
    };
  }, [cart, catalogMap, gstTreatment]);

  const resetSale = () => {
    setCart([]);
    setCustomer({ partnerId: null, customerName: 'Walk-in customer' });
    setPaymentMode('CASH');
    setUpiTransactionRef('');
    setUpiCollectOpen(false);
  };

  const startNewSale = () => {
    setLastReceipt(null);
    resetSale();
  };

  const reprintLastReceipt = () => {
    if (!lastReceipt) return false;
    const win = openBranchThermalPreviewWindow(lastReceipt.billNo);
    return writeBranchThermalPreview(win, lastReceipt.branchMeta, lastReceipt.thermalBill);
  };

  type UpiPaymentExtra = {
    cashfreeOrderId?: string;
    razorpayOrderId?: string;
    razorpayPaymentId?: string;
    razorpaySignature?: string;
    transactionRef?: string;
    paymentAwaitingApproval?: boolean;
  };

  const saveM = useMutation({
    mutationFn: async ({
      previewWin: _previewWin,
      upi,
    }: {
      previewWin: Window | null;
      upi?: UpiPaymentExtra;
    }) => {
      const billLines = cart
        .filter((l) => l.qty > 0)
        .map((l) => {
          const item = catalogMap.get(l.variantId)!;
          return {
            tenantProductVariantId: l.variantId,
            productName: `${item.productName} — ${item.variantName}`,
            quantity: l.qty,
            rate: l.rate || item.unitCost,
            uom: 'PCS',
            ...(l.productionBatchId ? { productionBatchId: l.productionBatchId } : {}),
          };
        });
      if (!billLines.length) throw new Error('Add at least one product');
      return manufacturingApi.createSupplyBill({
        retailBranchId: branchId,
        warehouseId,
        ...(customer.partnerId ? { partnerId: customer.partnerId } : {}),
        customerName: customer.customerName.trim() || 'Walk-in customer',
        saleChannel: 'RETAIL_BRANCH',
        paymentMode,
        gstTreatment,
        lines: billLines,
        ...(paymentMode === 'UPI' && upi?.cashfreeOrderId
          ? { cashfreeOrderId: upi.cashfreeOrderId }
          : {}),
        ...(paymentMode === 'UPI' && upi?.razorpayOrderId && upi?.razorpayPaymentId
          ? {
              razorpayOrderId: upi.razorpayOrderId,
              razorpayPaymentId: upi.razorpayPaymentId,
              razorpaySignature: upi.razorpaySignature,
            }
          : {}),
        ...(paymentMode === 'UPI' && upi?.paymentAwaitingApproval
          ? {
              paymentAwaitingApproval: true,
              transactionRef: upi.transactionRef,
            }
          : {}),
      });
    },
    onSuccess: (res, { previewWin }) => {
      const branch = branchQ.data?.branch as Record<string, unknown> | undefined;
      const profile = (branch?.branchProfile ?? {}) as Record<string, unknown>;
      const bill = (res as { bill?: Record<string, unknown> })?.bill;
      const thermalOn = profile.thermalPrintEnabled !== false;

      if (bill) {
        const meta = branch ? branchMetaFromRecord(branch) : { name: branchName };
        const thermalBill = billFromSupplyResponse(bill);
        setLastReceipt({
          billNo: thermalBill.billNo,
          grandTotal: thermalBill.grandTotal,
          thermalBill,
          branchMeta: meta,
        });

        if (thermalOn) {
          const ok = writeBranchThermalPreview(previewWin, meta, thermalBill);
          if (!ok) {
            toast.error('Allow pop-ups — tap Print receipt on success screen');
          }
        } else if (previewWin && !previewWin.closed) {
          previewWin.close();
        }
      } else if (previewWin && !previewWin.closed) {
        previewWin.close();
      }

      resetSale();
      void qc.invalidateQueries({ queryKey: ['mfg-wh-stock-branch-sale', warehouseId] });
      void qc.invalidateQueries({ queryKey: ['mfg-retail-branch', branchId] });
    },
    onError: (e, { previewWin }) => {
      if (previewWin && !previewWin.closed) previewWin.close();
      toast.error(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Sale failed');
    },
  });

  const runSave = (previewWin: Window | null, upi?: UpiPaymentExtra) => {
    saveM.mutate({ previewWin, upi });
  };

  const completeSale = () => {
    if (!cart.length || totals.grand <= 0) {
      toast.error('Add products with price before billing');
      return;
    }
    if (paymentMode === 'UPI') {
      if (razorpayCheckoutEnabled || upiDynamicQrEnabled) {
        setUpiCollectOpen(true);
        return;
      }
      const digits = upiTransactionRef.replace(/\D/g, '').slice(-5);
      if (digits.length < 5) {
        toast.error('Enter UPI transaction ID (last 5 digits minimum)');
        return;
      }
      const previewWin = openBranchThermalPreviewWindow('Branch receipt');
      runSave(previewWin, {
        paymentAwaitingApproval: true,
        transactionRef: `UPI-${digits}`,
      });
      return;
    }
    const previewWin = openBranchThermalPreviewWindow('Branch receipt');
    runSave(previewWin);
  };

  const onUpiCollected = (result: {
    kind: 'razorpay';
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature?: string;
  } | {
    kind: 'cashfree';
    cashfreeOrderId: string;
  } | {
    kind: 'manual';
    transactionRef: string;
  }) => {
    setUpiCollectOpen(false);
    const previewWin = openBranchThermalPreviewWindow('Branch receipt');
    if (result.kind === 'razorpay') {
      runSave(previewWin, {
        razorpayOrderId: result.razorpayOrderId,
        razorpayPaymentId: result.razorpayPaymentId,
        razorpaySignature: result.razorpaySignature,
      });
    } else if (result.kind === 'cashfree') {
      runSave(previewWin, { cashfreeOrderId: result.cashfreeOrderId });
    } else {
      runSave(previewWin, {
        paymentAwaitingApproval: true,
        transactionRef: result.transactionRef,
      });
    }
  };

  return {
    customer,
    setCustomer,
    paymentMode,
    setPaymentMode,
    upiDynamicQrEnabled,
    razorpayCheckoutEnabled,
    upiTransactionRef,
    setUpiTransactionRef,
    upiCollectOpen,
    setUpiCollectOpen,
    onUpiCollected,
    cart,
    catalog,
    catalogMap,
    cartQty,
    setCartQty,
    setCartRate,
    removeFromCart,
    addOne,
    outletLotsFor,
    setCartLot,
    branchSaleLineKey,
    totals,
    stockQ,
    branchQ,
    saveM,
    completeSale,
    resetSale,
    startNewSale,
    lastReceipt,
    reprintLastReceipt,
    branchName,
    branchId,
  };
}
