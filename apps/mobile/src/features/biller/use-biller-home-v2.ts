import { useCallback, useMemo } from 'react';
import { Alert } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BillerHomeData, Bill, Manager, PayMode } from './v2/types';
import type { BranchStackParamList } from '../../navigation/types';
import type { BillerAttendanceSummary } from '../../hooks/use-biller-self-attendance-summary';
import type { BranchCounterTodayPayload } from '../../lib/branch-counter-types';
import type { BillerCounterBlockReason } from '../../hooks/use-biller-counter-gate';
import type { BillerShiftStep } from '../../hooks/use-biller-shift-flow';
import type { BillerSalesBillRow } from '../../components/manufacturing/biller-desk-ui';
import { counterOpeningCash, isCounterOpenForToday, isQuietStaleCounter } from '../../lib/branch-counter-utils';
import { counterIsOpenForBilling } from '../../hooks/use-branch-counter-desk';
import { counterShiftBusinessDate } from '../../lib/branch-counter-utils';
import { billerOpenCounterBlockedByAttendance } from '../../lib/biller-counter-attendance-order';
import { navigateBillerFaceEnroll, navigateBillerFacePunch } from '../../lib/biller-attendance-nav';
import { counterApiMessage } from '../../lib/branch-counter-errors';
import { formatInr } from '../../lib/format';

function greetingForHour(h: number): BillerHomeData['greeting'] {
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatHm(isoOrLabel?: string | null) {
  if (!isoOrLabel) return undefined;
  if (/^\d{1,2}:\d{2}/.test(isoOrLabel)) return isoOrLabel.slice(0, 5);
  try {
    return new Date(isoOrLabel).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    });
  } catch {
    return undefined;
  }
}

function mapPayMode(row: BillerSalesBillRow): PayMode {
  const raw = (row.paymentMode ?? row.paymentLabel ?? 'CASH').toUpperCase();
  if (raw.includes('UPI') || raw.includes('QR')) return 'UPI';
  if (raw.includes('CARD') || raw.includes('BANK')) return 'Card';
  return 'Cash';
}

function mapBill(row: BillerSalesBillRow): Bill {
  const d = new Date();
  return {
    id: row.id,
    label: row.billNo,
    amount: row.grandTotal,
    time: formatHm(row.billDate) ?? '12:00',
    mode: mapPayMode(row),
  };
}

type Input = {
  navigation: NativeStackNavigationProp<BranchStackParamList>;
  userName: string;
  branchLabel: string;
  payload: BranchCounterTodayPayload;
  displayPayload: BranchCounterTodayPayload;
  blockReason: BillerCounterBlockReason;
  canBill: boolean;
  shiftStep: BillerShiftStep;
  attendance: BillerAttendanceSummary;
  shiftBills: BillerSalesBillRow[];
  refreshing: boolean;
  onRefresh: () => void;
  submitOpenCounter: (cash: number) => Promise<BranchCounterTodayPayload | null | undefined>;
  closeCounter: (actualCash: number, notes?: string, handoverManagerEmployeeId?: string) => Promise<unknown>;
  goBillTab: () => void;
  openCounterSheet: () => boolean;
  onBell?: () => void;
};

export function useBillerHomeV2(input: Input) {
  const {
    navigation,
    userName,
    branchLabel,
    payload,
    displayPayload,
    blockReason,
    canBill,
    shiftStep,
    attendance,
    shiftBills,
    refreshing,
    onRefresh,
    submitOpenCounter,
    closeCounter,
    goBillTab,
    openCounterSheet,
    onBell,
  } = input;

  const counterOpen = isCounterOpenForToday(payload) || counterIsOpenForBilling(payload);
  const totals = displayPayload.shiftTotals;
  const openingCash = counterOpeningCash(payload);
  const session = payload.session ?? payload.staleSession;

  const managers: Manager[] = useMemo(() => {
    const rows = payload.handoverManagers ?? [];
    if (rows.length) {
      return rows.map((m) => ({
        id: m.id,
        name: m.name,
        role: m.isPrimary ? 'Branch manager' : m.role || 'Branch manager',
      }));
    }
    return [{ id: 'default', name: 'Branch manager', role: 'Branch manager' }];
  }, [payload.handoverManagers]);

  const data: BillerHomeData = useMemo(() => {
    const checkedIn = Boolean(attendance.checkInAt);
    const hour = new Date().getHours() + new Date().getMinutes() / 60;
    const bills = shiftBills.map(mapBill);
    const total = totals?.totalSales ?? bills.reduce((s, b) => s + b.amount, 0);

    let counterState: BillerHomeData['counter']['state'] = 'locked';
    if (!checkedIn) counterState = 'locked';
    else if (payload.billingStatus === 'CLOSED_PENDING' || blockReason === 'pending_approval') {
      counterState = 'pending';
    } else if (counterOpen && canBill) counterState = 'open';
    else if (counterOpen) counterState = 'closed';
    else if (attendance.checkOutAt) counterState = 'done';
    else counterState = 'closed';

    const pending = payload.pendingHandover;
    const mgrFromPending =
      pending?.managerName && pending.managerEmployeeId
        ? {
            id: pending.managerEmployeeId,
            name: pending.managerName,
            role: 'Branch manager',
          }
        : null;

    return {
      user: {
        name: userName,
        branchLabel,
        faceVerifiedToday: Boolean(attendance.faceReady && checkedIn),
      },
      greeting: greetingForHour(new Date().getHours()),
      attendance: {
        checkedIn,
        time: formatHm(attendance.checkInAt),
        shiftStart: '10:00',
        shiftEnd: '20:00',
      },
      counter: {
        state: counterState,
        since: formatHm(session?.openedAt),
        closedAt: formatHm(payload.pendingHandover?.sentAt ?? undefined),
        closeDiff: undefined,
        openingCash,
        yesterdayClosed: Number(totals?.netHandoverCash ?? totals?.expectedCashInDrawer ?? 0),
        handover:
          counterState === 'pending' && pending
            ? {
                amount: pending.amount,
                manager: mgrFromPending ?? managers[0]!,
                sentAt: pending.sentAt ?? '—',
              }
            : undefined,
      },
      sales: { total, bills },
      managers: managers[0]?.id === 'default' ? [] : managers,
      nowHour: hour,
    };
  }, [
    attendance,
    blockReason,
    branchLabel,
    canBill,
    counterOpen,
    managers,
    openingCash,
    payload,
    session,
    shiftBills,
    totals,
    userName,
  ]);

  const onCheckIn = useCallback(() => {
    if (shiftStep === 'face_setup') {
      navigateBillerFaceEnroll(navigation, attendance);
      return;
    }
    navigateBillerFacePunch(navigation, attendance, 'CHECK_IN', 'open_counter');
  }, [attendance, navigation, shiftStep]);

  const onOpenCounter = useCallback(
    async (opening: number) => {
      if (shiftStep === 'handover') {
        Alert.alert('Close previous shift', 'Settle the open counter before opening today.');
        return false;
      }
      if (shiftStep === 'pending_approval' || blockReason === 'pending_approval') {
        Alert.alert('Handover pending', 'Manager must approve your last settlement first.');
        return false;
      }
      const attBlock = billerOpenCounterBlockedByAttendance(attendance);
      if (attBlock) {
        Alert.alert('Check in first', attBlock);
        return false;
      }
      const next = await submitOpenCounter(opening);
      const opened =
        next != null && (isCounterOpenForToday(next) || counterIsOpenForBilling(next));
      if (opened) {
        Alert.alert(
          'Counter open',
          opening > 0
            ? `Opening cash ${formatInr(opening)} recorded.`
            : 'Counter is open — you can bill now.',
        );
        goBillTab();
        return true;
      }
      if (next != null) {
        Alert.alert(
          'Still not open',
          'Server did not confirm today’s counter. Pull down to refresh on Home, then try again.',
        );
      }
      return false;
    },
    [attendance, blockReason, goBillTab, shiftStep, submitOpenCounter],
  );

  const onCloseCounter = useCallback(
    async (counted: number, _cash: unknown, managerId: string) => {
      const employeeId =
        managerId !== 'default'
          ? managerId
          : payload.defaultHandoverManagerEmployeeId?.trim() ||
            payload.handoverManagers?.find((m) => m.isPrimary)?.id ||
            payload.handoverManagers?.[0]?.id ||
            null;
      if (!employeeId) {
        Alert.alert('No manager', 'Assign a branch manager on this outlet before handover.');
        return;
      }
      try {
        await closeCounter(counted, undefined, employeeId);
        Alert.alert(
          'Cash handover sent',
          `Waiting for ${data.managers.find((m) => m.id === managerId)?.name?.split(' ')[0] ?? 'manager'} to confirm receipt.`,
        );
        await onRefresh();
      } catch (e) {
        Alert.alert('Could not close counter', counterApiMessage(e));
        throw e;
      }
    },
    [closeCounter, data.managers, onRefresh, payload.defaultHandoverManagerEmployeeId, payload.handoverManagers],
  );

  const onNewBill = useCallback(() => {
    if (canBill) {
      goBillTab();
      return;
    }
    if (shiftStep === 'handover' || (blockReason === 'stale_shift' && !isQuietStaleCounter(payload))) {
      navigation.navigate('BranchCounterHandover');
      return;
    }
    if (shiftStep === 'pending_approval' || blockReason === 'pending_approval') {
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
    Alert.alert('Cannot bill yet', 'Finish attendance and open today’s counter first.');
  }, [
    attendance,
    blockReason,
    canBill,
    goBillTab,
    navigation,
    openCounterSheet,
    payload,
    shiftStep,
  ]);

  const effectiveManagers =
    data.managers.length > 0 ? data.managers : managers.filter((m) => m.id !== 'default');

  return {
    data: { ...data, managers: effectiveManagers.length ? effectiveManagers : managers },
    defaultHandoverManagerId: payload.defaultHandoverManagerEmployeeId,
    refreshing,
    onRefresh,
    onCheckIn,
    onOpenCounter,
    onCloseCounter,
    onNewBill,
    onBell: onBell ?? (() => undefined),
    shiftDate: counterShiftBusinessDate(payload),
  };
}
