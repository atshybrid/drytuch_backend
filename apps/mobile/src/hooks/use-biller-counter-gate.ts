import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useBranch } from '../lib/branch-context';
import { useBranchCounterDesk } from './use-branch-counter-desk';
import { canProceedToBilling, isCounterOpenForToday, isQuietStaleCounter } from '../lib/branch-counter-utils';
import { counterApiMessage } from '../lib/branch-counter-errors';
import type { BranchCounterTodayPayload } from '../lib/branch-counter-types';
import type { BranchStackParamList } from '../navigation/types';
import { BillerCounterContext, useBillerCounterContext } from '../lib/biller-counter-context';

export type BillerCounterBlockReason =
  | 'none'
  | 'pending_approval'
  | 'stale_shift'
  | 'not_open'
  | 'wrong_date';

/** UI gate from server counter state (not manager billing privilege). */
export function resolveBillerCounterBlock(p: BranchCounterTodayPayload): BillerCounterBlockReason {
  if (p.billingStatus === 'CLOSED_PENDING') return 'pending_approval';
  if (p.billingStatus === 'OPEN_STALE') return 'stale_shift';
  if (p.billingStatus === 'OPEN') return 'none';
  return 'not_open';
}

/** Bill tab / new sale — billers need OPEN counter; managers may bill without opening (server rules). */
export function resolveBillerCanBill(p: BranchCounterTodayPayload): boolean {
  return canProceedToBilling(p);
}

export type BillerCounterGateValue = ReturnType<typeof useBillerCounterGateState>;

export function BillerCounterProvider({
  branchId,
  children,
}: {
  branchId: string;
  children: React.ReactNode;
}) {
  const value = useBillerCounterGateState(branchId);
  return React.createElement(BillerCounterContext.Provider, { value }, children);
}

export function useBillerCounterGate(branchId?: string | null | undefined) {
  const shared = useBillerCounterContext();
  const local = useBillerCounterGateState(branchId ?? null, Boolean(shared));
  return shared ?? local;
}

export function useBillerCounterGateState(
  branchId: string | null | undefined,
  /** When true, parent `BillerCounterProvider` owns desk state — skip duplicate API hooks. */
  skipDesk = false,
) {
  const { branch } = useBranch();
  const effectiveBranchId = skipDesk ? null : branchId ?? branch?.id ?? null;
  const { payload, loading, reload, openCounter, closeCounter } = useBranchCounterDesk(effectiveBranchId);
  const [openSheet, setOpenSheet] = useState(false);
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    if (skipDesk || !effectiveBranchId) return;
    void reload();
  }, [skipDesk, effectiveBranchId, reload]);

  const blockReason = useMemo(() => resolveBillerCounterBlock(payload), [payload]);
  const canBill = useMemo(() => resolveBillerCanBill(payload), [payload]);
  const counterOpenToday = isCounterOpenForToday(payload);

  const openCounterSheet = useCallback(() => {
    const block = resolveBillerCounterBlock(payload);
    const mayOpen =
      payload.permissions.canOpenCounter &&
      (block === 'not_open' || (block === 'stale_shift' && isQuietStaleCounter(payload)));
    if (!mayOpen) return false;
    setOpenSheet(true);
    return true;
  }, [payload]);

  const dismissOpenSheet = useCallback(() => setOpenSheet(false), []);

  useEffect(() => {
    if (blockReason === 'none') {
      setOpenSheet(false);
      return;
    }
    if (blockReason === 'stale_shift' && isQuietStaleCounter(payload)) {
      return;
    }
    if (
      blockReason === 'stale_shift' ||
      blockReason === 'wrong_date' ||
      blockReason === 'pending_approval'
    ) {
      setOpenSheet(false);
    }
  }, [blockReason, payload]);

  const submitOpenCounter = useCallback(
    async (openingCash: number) => {
      setOpening(true);
      try {
        const next = await openCounter(openingCash);
        setOpenSheet(false);
        return next;
      } catch (e) {
        setOpenSheet(false);
        const msg = counterApiMessage(e);
        const quiet = isQuietStaleCounter(payload);
        if (/still open|STALE|settle|close/i.test(msg) && !quiet) {
          const staleDate = payload.blockingSessionDate || payload.businessDate;
          Alert.alert(
            'Cash handover needed',
            staleDate
              ? `${staleDate} has sales or cash to settle. Use Cash handover on Dashboard, then start ${payload.todayCalendarDate || 'today'}.`
              : 'Finish the previous shift handover on Dashboard, then start today’s counter.',
            [{ text: 'OK' }],
          );
        } else {
          Alert.alert(
            quiet ? 'Could not start today’s counter' : 'Could not open counter',
            quiet
              ? `${msg}\n\nIf this keeps happening, restart the Gumasta API on the server (dev: pnpm dev:api) and try again.`
              : msg,
            [{ text: 'OK' }],
          );
        }
        return null;
      } finally {
        setOpening(false);
      }
    },
    [openCounter, payload, payload.blockingSessionDate, payload.businessDate, payload.todayCalendarDate],
  );

  const ensureCounterForBilling = useCallback(
    (navigation: NativeStackNavigationProp<BranchStackParamList>) => {
      if (canBill) return true;
      if (blockReason === 'stale_shift' || blockReason === 'wrong_date') {
        Alert.alert(
          'Close previous shift',
          'Settle the open counter (cash handover) before billing today.',
          [
            { text: 'Close counter', onPress: () => navigation.navigate('BranchCounterHandover') },
            { text: 'Cancel', style: 'cancel' },
          ],
        );
        return false;
      }
      if (blockReason === 'pending_approval') {
        Alert.alert('Handover pending', 'Manager must approve your last settlement before a new counter.');
        return false;
      }
      setOpenSheet(true);
      return false;
    },
    [blockReason, canBill],
  );

  return useMemo(
    () => ({
      payload,
      loading,
      reload,
      blockReason,
      canBill,
      counterOpenToday,
      openSheet,
      opening,
      openCounterSheet,
      dismissOpenSheet,
      submitOpenCounter,
      ensureCounterForBilling,
      closeCounter,
      openCounter,
    }),
    [
      payload,
      loading,
      reload,
      blockReason,
      canBill,
      counterOpenToday,
      openSheet,
      opening,
      openCounterSheet,
      dismissOpenSheet,
      submitOpenCounter,
      ensureCounterForBilling,
      closeCounter,
      openCounter,
    ],
  );
}
