import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../lib/auth-context';
import { getUserPermissions } from '../../lib/branch-permissions';
import { getBranchNavProfile } from '../../lib/branch-tab-config';
import { counterApiMessage } from '../../lib/branch-counter-errors';
import { canSubmitCounterHandover } from '../../lib/branch-counter-utils';
import { useBillerCounterGate } from '../../hooks/use-biller-counter-gate';
import { CloseCounterHandoverSheet } from '../../components/manufacturing/branch-manager-sales-ui';
import { useBranch } from '../../lib/branch-context';
import { BranchStackParamList } from '../../navigation/types';
import { enrichCounterPayloadShiftTotals } from '../../lib/counter-shift-display';
import type { BranchCounterTodayPayload } from '../../lib/branch-counter-types';

function handoverBlockedMessage(p: BranchCounterTodayPayload): string {
  if (p.billingStatus === 'CLOSED_PENDING') {
    return 'Your handover is already submitted and waiting for manager approval.';
  }
  if (p.billingStatus === 'OPEN_STALE') {
    return 'Finish the open shift handover below (yesterday’s counter is still open in the system).';
  }
  if ((p.shiftTotals?.billCount ?? 0) > 0) {
    return 'Counter is no longer open in the system (handover may be pending with manager, or the shift was auto-settled). Refresh Dashboard — if handover is pending, wait for manager approval.';
  }
  return 'Your counter is not open. Tap Start today on the dashboard before shift settlement.';
}

export function BranchCounterHandoverScreen() {
  const { branch } = useBranch();
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const { user } = useAuth();
  const navProfile = getBranchNavProfile(getUserPermissions(user), branch?.deskRole);
  const isManagerDesk = navProfile === 'manager';
  const { payload, loading, reload, closeCounter } = useBillerCounterGate(branch?.id);
  const [visible, setVisible] = useState(true);
  const [busy, setBusy] = useState(false);
  const [handoverPayload, setHandoverPayload] = useState<BranchCounterTodayPayload>(payload);

  const dismiss = useCallback(() => {
    setVisible(false);
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('BranchTabs');
  }, [navigation]);

  const enrichPayload = useCallback(
    async (base: BranchCounterTodayPayload) => {
      if (!branch?.id) {
        setHandoverPayload(base);
        return base;
      }
      const enriched = await enrichCounterPayloadShiftTotals(branch.id, base, { mineOnly: true });
      setHandoverPayload(enriched);
      return enriched;
    },
    [branch?.id],
  );

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        let next = await reload();
        let enriched = await enrichPayload(next);
        if (canSubmitCounterHandover(enriched)) return;
        Alert.alert('Cannot close counter', handoverBlockedMessage(enriched), [
          { text: 'OK', onPress: dismiss },
        ]);
      })();
    }, [reload, enrichPayload, dismiss]),
  );

  const displayPayload = useMemo(() => handoverPayload, [handoverPayload]);

  const resolveHandoverManagerId = (p: BranchCounterTodayPayload) => {
    const managers = p.handoverManagers ?? [];
    if (managers.length === 1) return managers[0]!.id;
    if (p.defaultHandoverManagerEmployeeId?.trim()) return p.defaultHandoverManagerEmployeeId.trim();
    const primary = managers.find((m) => m.isPrimary);
    if (primary) return primary.id;
    return managers[0]?.id;
  };

  const onSubmit = async (actualCash: number, notes: string, handoverManagerEmployeeId?: string) => {
    if (!canSubmitCounterHandover(displayPayload)) {
      Alert.alert('Cannot close counter', handoverBlockedMessage(displayPayload));
      return;
    }
    const managerId = handoverManagerEmployeeId?.trim() || resolveHandoverManagerId(displayPayload);
    setBusy(true);
    try {
      await closeCounter(actualCash, notes, managerId);
      Alert.alert(
        isManagerDesk ? 'Handover submitted' : 'Cash handover sent to branch manager',
        isManagerDesk
          ? 'Another branch manager must approve from Dashboard → Biller counters → Pending. You cannot approve your own handover.'
          : 'Your branch manager will approve the cash count in Biller counters → Pending. You can check out after approval.',
        [{ text: 'OK', onPress: dismiss }],
      );
    } catch (e) {
      Alert.alert('Could not close counter', counterApiMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)' }}>
      <Pressable style={{ flex: 1 }} onPress={dismiss} accessibilityRole="button" accessibilityLabel="Dismiss" />
      <CloseCounterHandoverSheet
        visible={visible}
        onClose={dismiss}
        payload={displayPayload}
        isManager={isManagerDesk}
        submitting={busy}
        onSubmit={onSubmit}
      />
    </View>
  );
}
