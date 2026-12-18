import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { UpiCashfreeCollectView, type UpiCollectResult } from '../payment-collect/UpiCashfreeCollectView';
import { usePos } from './store';
import { usePosBridge, runCompleteSaleWithUi } from './pos-bridge';
import { kickoffPosBillPrint } from './pos-print-kickoff';
import { posFeedback } from './pos-feedback';
import type { Bill, SplitTenderLine, TenderMode } from './store';
import { nowLabel } from './store';
import { useUpiDynamicQrEnabled } from '../../hooks/use-upi-dynamic-qr-enabled';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { T } from '../../ui/pos-primitives';
import {
  clearPosPendingUpiBill,
  getPosPendingUpiBillId,
  posCartFingerprint,
  setPosPendingUpiBillId,
} from './pos-pending-upi-session';

type RouteParams = {
  amount?: number;
  paymentMode?: 'UPI' | 'Split';
  split?: SplitTenderLine[];
  supplyBillId?: string;
};

function parseSplitParam(raw: unknown): SplitTenderLine[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: SplitTenderLine[] = [];
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue;
    const mode = (row as { mode?: string }).mode;
    const amount = Number((row as { amount?: unknown }).amount);
    if (mode !== 'Cash' && mode !== 'UPI' && mode !== 'Card') continue;
    if (!Number.isFinite(amount) || amount <= 0) continue;
    out.push({ mode: mode as TenderMode, amount });
  }
  return out.length ? out : undefined;
}

export function UpiCollectScreen({ navigation, route }: { navigation: any; route: any }) {
  const params = (route.params ?? {}) as RouteParams;
  const splitLines = parseSplitParam(params.split);
  const isSplit = params.paymentMode === 'Split' && !!splitLines?.length;
  const amount = Number(params.amount ?? 0);
  const bridge = usePosBridge();
  const { s: st, c, d } = usePos();
  const saving = useRef(false);
  const pendingBillStarted = useRef(false);
  const [busy, setBusy] = useState(false);
  const [supplyBillId, setSupplyBillId] = useState<string | undefined>(params.supplyBillId);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const { upiDynamicQrEnabled, upiPaymentLinkEnabled, razorpayCheckoutEnabled, loading: deskLoading } =
    useUpiDynamicQrEnabled();

  const usePaymentLink = !razorpayCheckoutEnabled && upiPaymentLinkEnabled && !isSplit;

  const cartFingerprint = useMemo(
    () =>
      posCartFingerprint(
        bridge.branchId,
        c.lines.map((l) => [l.it.id, l.q] as [number, number]),
        c.total,
        st.coupon.code,
      ),
    [bridge.branchId, c.lines, c.total, st.coupon.code],
  );

  useEffect(() => {
    if (deskLoading || !usePaymentLink || supplyBillId) return;
    const cached = getPosPendingUpiBillId(bridge.branchId, cartFingerprint);
    if (cached) {
      setSupplyBillId(cached);
    }
  }, [bridge.branchId, cartFingerprint, deskLoading, supplyBillId, usePaymentLink]);

  const buildDraft = useCallback(
    (collect: UpiCollectResult): Bill => {
      const base: Bill = {
        no: `B-${st.nextNo}`,
        t: nowLabel(),
        c: st.cust.n,
        ph: st.cust.ph,
        m: isSplit ? 'Split' : 'UPI',
        tot: c.total,
        sub: c.sub,
        disc: c.disc,
        dtype: st.disc.on ? st.disc.type : '',
        dval: st.disc.on ? st.disc.val : 0,
        lines: c.lines.map((l) => [l.it.id, l.q]),
        ...(isSplit && splitLines ? { split: splitLines } : {}),
      };
      if (collect.kind === 'razorpay') {
        return {
          ...base,
          razorpayOrderId: collect.razorpayOrderId,
          razorpayPaymentId: collect.razorpayPaymentId,
          razorpaySignature: collect.razorpaySignature,
        };
      }
      if (collect.kind === 'cashfree') {
        return { ...base, cashfreeOrderId: collect.cashfreeOrderId };
      }
      return {
        ...base,
        transactionRef: collect.transactionRef,
        paymentProofUrl: collect.documentUrl,
        paymentProofName: collect.documentName,
      };
    },
    [c.disc, c.lines, c.sub, c.total, isSplit, splitLines, st.cust.n, st.cust.ph, st.disc, st.nextNo],
  );

  useEffect(() => {
    if (deskLoading || !usePaymentLink || supplyBillId) return;
    if (pendingBillStarted.current) return;
    pendingBillStarted.current = true;
    let cancelled = false;
    void (async () => {
      try {
        const draft: Bill = {
          no: `B-${st.nextNo}`,
          t: nowLabel(),
          c: st.cust.n,
          ph: st.cust.ph,
          m: 'UPI',
          tot: c.total,
          sub: c.sub,
          disc: c.disc,
          dtype: st.disc.on ? st.disc.type : '',
          dval: st.disc.on ? st.disc.val : 0,
          lines: c.lines.map((l) => [l.it.id, l.q]),
        };
        const pending = await bridge.createPendingUpiSupplyBill(draft);
        if (!cancelled) {
          setPosPendingUpiBillId(bridge.branchId, cartFingerprint, pending.billId);
          setSupplyBillId(pending.billId);
        }
      } catch {
        if (!cancelled) {
          Alert.alert('Could not start UPI', 'Save the bill failed. Check network and try again.');
          navigation.goBack();
        }
      } finally {
        if (cancelled) pendingBillStarted.current = false;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    bridge,
    c.disc,
    c.lines,
    c.sub,
    c.total,
    navigation,
    st.cust.n,
    st.cust.ph,
    st.disc,
    st.nextNo,
    supplyBillId,
    usePaymentLink,
    cartFingerprint,
    deskLoading,
  ]);

  const onCollected = async (collect: UpiCollectResult) => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      if (collect.kind === 'payment_link_paid') {
        clearPosPendingUpiBill();
        void posFeedback('success');
        const billNo =
          collect.apiPayload?.billNo != null ? String(collect.apiPayload.billNo) : collect.billId;
        const saved: Bill = {
          no: billNo,
          t: nowLabel(),
          c: st.cust.n,
          ph: st.cust.ph,
          m: 'UPI',
          tot: c.total,
          sub: c.sub,
          disc: c.disc,
          dtype: st.disc.on ? st.disc.type : '',
          dval: st.disc.on ? st.disc.val : 0,
          lines: c.lines.map((l) => [l.it.id, l.q]),
          apiPayload: collect.apiPayload,
        };
        d({ t: 'complete', bill: saved });
        if (collect.apiPayload) {
          bridge.printSavedBill(collect.apiPayload).catch(() => undefined);
          kickoffPosBillPrint(bridge, billNo, collect.apiPayload);
        }
        navigation.replace('Print', { no: billNo });
        return;
      }

      if (collect.kind === 'manual' && collect.existingBillId) {
        const payAmount = isSplit ? collectAmount : c.total;
        const res = await manufacturingApi.recordBillPayment(collect.existingBillId, {
          amount: payAmount,
          paymentMode: 'UPI',
          transactionRef: collect.transactionRef,
          documentUrl: collect.documentUrl,
          documentName: collect.documentName,
        });
        const data = unwrapData<{ bill?: Record<string, unknown> }>(res.data);
        const billPayload = data.bill;
        if (!billPayload) throw new Error('Bill not updated');
        const billNo =
          billPayload.billNo != null ? String(billPayload.billNo) : collect.existingBillId;
        void posFeedback('success');
        const saved: Bill = {
          no: billNo,
          t: nowLabel(),
          c: st.cust.n,
          ph: st.cust.ph,
          m: isSplit ? 'Split' : 'UPI',
          tot: c.total,
          sub: c.sub,
          disc: c.disc,
          dtype: st.disc.on ? st.disc.type : '',
          dval: st.disc.on ? st.disc.val : 0,
          lines: c.lines.map((l) => [l.it.id, l.q]),
          ...(isSplit && splitLines ? { split: splitLines } : {}),
          apiPayload: billPayload,
        };
        d({ t: 'complete', bill: saved });
        bridge.printSavedBill(billPayload).catch(() => undefined);
        kickoffPosBillPrint(bridge, billNo, billPayload);
        navigation.replace('Print', { no: billNo });
        clearPosPendingUpiBill();
        return;
      }

      const draft = buildDraft(collect);
      const saved = await runCompleteSaleWithUi(bridge, draft);
      clearPosPendingUpiBill();
      void posFeedback('success');
      d({ t: 'complete', bill: saved });
      kickoffPosBillPrint(bridge, saved.no, saved.apiPayload);
      navigation.replace('Print', { no: saved.no });
    } catch (e) {
      saving.current = false;
      setBusy(false);
      Alert.alert('Sale failed', e instanceof Error ? e.message : 'Could not complete payment');
    }
  };

  const digits = st.cust.ph?.replace(/\D/g, '').slice(-10);
  const collectAmount = amount > 0 ? amount : c.total;

  if (deskLoading || (usePaymentLink && !supplyBillId)) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: T.bg }}>
        <ActivityIndicator color={T.honey} size="large" />
      </View>
    );
  }

  return (
    <UpiCashfreeCollectView
      retailBranchId={bridge.branchId}
      amountInr={collectAmount}
      customerMobile={digits || undefined}
      customerName={st.cust.n}
      supplyBillId={usePaymentLink ? supplyBillId : undefined}
      upiPaymentLinkEnabled={usePaymentLink}
      onClose={() => {
        if (!busy && !mediaPickerOpen) navigation.goBack();
      }}
      onMediaPickerActiveChange={setMediaPickerOpen}
      onCollected={(r) => void onCollected(r)}
      dynamicQrEnabled={upiDynamicQrEnabled}
    />
  );
}
