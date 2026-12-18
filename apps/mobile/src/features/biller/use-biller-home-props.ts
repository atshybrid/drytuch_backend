import { useCallback, useMemo } from 'react';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Alert } from 'react-native';
import type { BillerHomeViewProps } from './BillerHome';
import type { BillerBill, PayKey, ShortcutKey } from './types';
import type { BranchStackParamList } from '../../navigation/types';
import type { BillerAttendanceSummary } from '../../hooks/use-biller-self-attendance-summary';
import type { BranchCounterTodayPayload } from '../../lib/branch-counter-types';
import type { BillerCounterBlockReason } from '../../hooks/use-biller-counter-gate';
import type { BillerShiftStep } from '../../hooks/use-biller-shift-flow';
import type { BillerShiftTimeAlert } from '../../lib/biller-shift-time';
import { shiftTimeAlertIsCritical } from '../../lib/biller-shift-time';
import {
  counterOpeningCash,
  isCounterOpenForToday,
  isQuietStaleCounter,
} from '../../lib/branch-counter-utils';
import { counterIsOpenForBilling } from '../../hooks/use-branch-counter-desk';
import { todayIso } from '../../lib/format';
import {
  billerOpenCounterBlockedByAttendance,
} from '../../lib/biller-counter-attendance-order';
import { navigateBillerFaceEnroll, navigateBillerFacePunch } from '../../lib/biller-attendance-nav';
import {
  navigateToBillerAttendanceTab,
  navigateToBillerBillTab,
} from '../../lib/biller-shift-nav';
import { navigateTabScreen } from '../../navigation/nested-tab-nav';
import type { BillerSalesBillRow } from '../../components/manufacturing/biller-desk-ui';

function timeLabelToMin(label: string | null | undefined): number | undefined {
  if (!label) return undefined;
  const m = label.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return undefined;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function formatOpenedAt(iso?: string | null) {
  if (!iso) return undefined;
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    });
  } catch {
    return undefined;
  }
}

function mapPaymentMode(mode: string): PayKey {
  const u = mode.toUpperCase();
  if (u.includes('UPI') || u.includes('QR')) return 'upi';
  if (u.includes('CARD') || u === 'BANK' || u.includes('DEBIT') || u.includes('CREDIT')) return 'card';
  return 'cash';
}

export function mapSalesRowToBillerBill(row: BillerSalesBillRow): BillerBill {
  const pay: Partial<Record<PayKey, number>> = {};
  if (row.payments?.length) {
    for (const p of row.payments) {
      const key = mapPaymentMode(p.paymentMode ?? 'CASH');
      pay[key] = (pay[key] ?? 0) + Number(p.amount ?? 0);
    }
  } else {
    const key = mapPaymentMode(row.paymentMode ?? row.paymentLabel ?? 'CASH');
    pay[key] = row.grandTotal;
  }
  const date = row.billDate.slice(0, 10);
  return {
    id: row.id,
    no: row.billNo,
    date,
    time: '12:00',
    pay,
    total: row.grandTotal,
  };
}

type Input = {
  navigation: NativeStackNavigationProp<BranchStackParamList>;
  userName: string;
  branchName: string;
  branchCode: string;
  contextLine?: string;
  payload: BranchCounterTodayPayload;
  displayPayload: BranchCounterTodayPayload;
  blockReason: BillerCounterBlockReason;
  canBill: boolean;
  shiftStep: BillerShiftStep;
  attendance: BillerAttendanceSummary;
  recentBills: BillerSalesBillRow[];
  shiftTimeAlert: BillerShiftTimeAlert;
  refreshing: boolean;
  onRefresh: () => void;
  openCounterSheet: () => boolean;
  submitOpenCounter: (cash: number) => Promise<BranchCounterTodayPayload | null | undefined>;
  goBillTab: () => void;
};

export function useBillerHomeProps(input: Input): BillerHomeViewProps {
  const {
    navigation,
    userName,
    branchName,
    branchCode,
    contextLine,
    payload,
    displayPayload,
    blockReason,
    canBill,
    shiftStep,
    attendance,
    recentBills,
    shiftTimeAlert,
    refreshing,
    onRefresh,
    openCounterSheet,
    submitOpenCounter,
    goBillTab,
  } = input;

  const counterOpen = isCounterOpenForToday(payload) || counterIsOpenForBilling(payload);
  const session = payload.staleSession ?? payload.session;
  const totals = displayPayload.shiftTotals;
  const openingCash = counterOpeningCash(payload);

  const openCounterWithGates = useCallback(
    async (cash: number): Promise<boolean> => {
      if (counterOpen || canBill) return true;

      if (shiftStep === 'handover' || (blockReason === 'stale_shift' && !isQuietStaleCounter(payload))) {
        Alert.alert(
          'Close previous shift',
          'Settle the open counter (cash handover) before opening today.',
          [
            { text: 'Cash handover', onPress: () => navigation.navigate('BranchCounterHandover') },
            { text: 'Cancel', style: 'cancel' },
          ],
        );
        return false;
      }
      if (shiftStep === 'pending_approval' || blockReason === 'pending_approval') {
        Alert.alert('Handover pending', 'Manager must approve your last settlement before a new counter.');
        return false;
      }
      if (shiftStep === 'face_setup') {
        navigateBillerFaceEnroll(navigation, attendance);
        return false;
      }
      if (shiftStep === 'check_in') {
        navigateBillerFacePunch(navigation, attendance, 'CHECK_IN', 'open_counter');
        return false;
      }

      const attBlock = billerOpenCounterBlockedByAttendance(attendance);
      if (attBlock) {
        Alert.alert('Check in first', attBlock);
        return false;
      }

      if (!payload.permissions.canOpenCounter) {
        Alert.alert(
          'Cannot open counter',
          'Pull down to refresh. If handover is pending, wait for manager approval in Biller counters.',
        );
        return false;
      }

      const next = await submitOpenCounter(cash);
      const opened = next != null && (isCounterOpenForToday(next) || counterIsOpenForBilling(next));
      if (opened) goBillTab();
      return opened;
    },
    [
      counterOpen,
      canBill,
      shiftStep,
      blockReason,
      payload,
      attendance,
      navigation,
      submitOpenCounter,
      goBillTab,
    ],
  );

  const onStartBilling = useCallback(() => {
    if (canBill) {
      goBillTab();
      return;
    }
    if (shiftStep === 'handover') {
      navigation.navigate('BranchCounterHandover');
      return;
    }
    if (shiftStep === 'pending_approval') {
      Alert.alert('Handover pending', 'Manager must approve your last settlement before billing.');
      return;
    }
    if (shiftStep === 'face_setup') {
      navigateBillerFaceEnroll(navigation, attendance);
      return;
    }
    if (shiftStep === 'check_in') {
      navigateBillerFacePunch(navigation, attendance, 'CHECK_IN', 'open_counter');
      return;
    }
    if (shiftStep === 'open_counter') {
      const attBlock = billerOpenCounterBlockedByAttendance(attendance);
      if (attBlock) {
        Alert.alert('Check in first', attBlock);
        return;
      }
      openCounterSheet();
      return;
    }
    goBillTab();
  }, [canBill, shiftStep, navigation, attendance, openCounterSheet, goBillTab]);

  const onPunch = useCallback(() => {
    if (!attendance.nextPunch || attendance.nextPunch === 'DONE') return;
    if (attendance.nextPunch === 'CHECK_OUT' && blockReason === 'none' && counterOpen) {
      navigation.navigate('BranchCounterHandover');
      return;
    }
    navigateBillerFacePunch(navigation, attendance, attendance.nextPunch);
  }, [attendance, navigation, blockReason, counterOpen]);

  const onShortcut = useCallback(
    (key: ShortcutKey) => {
      switch (key) {
        case 'billing':
          onStartBilling();
          break;
        case 'reports':
          navigation.navigate('BranchSalesReport');
          break;
        case 'attendance':
          navigateToBillerAttendanceTab(navigation);
          break;
        case 'expenses':
          navigation.navigate('BranchExpenses', { openAdd: true });
          break;
        case 'customers':
          goBillTab();
          break;
        case 'stock':
          navigateTabScreen(navigation, 'BranchTabs', 'BranchMore');
          break;
        default:
          break;
      }
    },
    [navigation, onStartBilling, goBillTab],
  );

  const bills = useMemo(() => recentBills.map(mapSalesRowToBillerBill), [recentBills]);

  const shiftBanner = useMemo(() => {
    if (!shiftTimeAlert.title || !shiftTimeAlertIsCritical(shiftTimeAlert.kind)) return null;
    return { title: shiftTimeAlert.title, message: shiftTimeAlert.message };
  }, [shiftTimeAlert]);

  return {
    user: { name: userName },
    branch: { name: branchName, code: branchCode },
    contextLine,
    todayISO: todayIso(),
    counter: {
      isOpen: counterOpen,
      openingCash,
      yesterdayClosed: Number(totals?.netHandoverCash ?? totals?.expectedCashInDrawer ?? 0),
      openedAt: formatOpenedAt(session?.openedAt),
      drawerTotal: Number(totals?.expectedCashInDrawer ?? openingCash),
    },
    attendance: {
      shiftStartMin: 10 * 60,
      shiftEndMin: 20 * 60,
      checkInMin: timeLabelToMin(attendance.checkInAt),
      checkOutMin: timeLabelToMin(attendance.checkOutAt),
    },
    bills,
    onOpenCounter: openCounterWithGates,
    onCloseCounter: () => navigation.navigate('BranchCounterHandover'),
    onFaceAttendance: onPunch,
    onNewBill: onStartBilling,
    onViewAll: () => navigation.navigate('BranchSalesReport'),
    onReprint: () => {
      Alert.alert('Reprint', 'Open the bill from Sales report to reprint.');
    },
    onShare: () => {
      Alert.alert('Share', 'Open the bill from Sales report to share.');
    },
    onShortcut,
    refreshing,
    onRefresh,
    shiftBanner,
  };
}
