import React, { useCallback, useState } from 'react';
import { Alert, Pressable, RefreshControl, View } from 'react-native';
import { CompositeNavigationProp, useFocusEffect, useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Badge, Text, useTheme } from 'react-native-paper';
import { useAuth } from '../../lib/auth-context';
import { useBranch } from '../../lib/branch-context';
import { counterApiMessage } from '../../lib/branch-counter-errors';
import type { OwnerInboxItem } from '../../hooks/use-owner-inbox';
import { useOwnerInboxContext } from '../../lib/owner-inbox-context';
import { useBranchCounterDesk } from '../../hooks/use-branch-counter-desk';
import { useManagerBillerCounters } from '../../hooks/use-manager-biller-counters';
import { useForcePendingCounterSheet } from '../../hooks/use-force-pending-counter-sheet';
import { BillerCountersSheet } from '../../components/branch-biller-counters-sheet';
import {
  ManagerDashboardScroll,
  ManagerTabHeader,
} from '../../components/manufacturing/branch-manager-dashboard';
import { MfgIcon } from '../../components/mfg-icons';
import { LoadingState } from '../../components/ui';
import { BranchStackParamList, BranchTabParamList } from '../../navigation/types';
import { navigateOwnerInboxItem } from '../../lib/mfg-owner-screen-nav';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';

type Nav = CompositeNavigationProp<
  BottomTabNavigationProp<BranchTabParamList, 'BranchHome'>,
  NativeStackNavigationProp<BranchStackParamList>
>;

const TONE_BG: Record<OwnerInboxItem['tone'], string> = {
  danger: '#FDECEA',
  warning: TRADE_DESK.kpi.cash.bg,
  info: TRADE_DESK.kpi.bills.bg,
};

const TONE_INK: Record<OwnerInboxItem['tone'], string> = {
  danger: TRADE_DESK.alert,
  warning: '#E65100',
  info: TRADE_DESK.forest,
};

function InboxRow({ item, onPress }: { item: OwnerInboxItem; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        marginHorizontal: spacing.lg,
        marginBottom: spacing.sm,
        padding: spacing.md,
        borderRadius: 16,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: TRADE_DESK.border,
        opacity: pressed ? 0.92 : 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
      })}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 12,
          backgroundColor: TONE_BG[item.tone],
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <MfgIcon name="inbox" size={22} color={TONE_INK[item.tone]} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '700', fontSize: 15, color: theme.colors.onSurface }}>{item.title}</Text>
        <Text style={{ fontSize: 13, color: TRADE_DESK.muted, marginTop: 2 }}>{item.subtitle}</Text>
      </View>
      <Badge size={26} style={{ backgroundColor: TONE_INK[item.tone] }}>{item.count}</Badge>
      <MfgIcon name="chevron-right" size={20} color={TRADE_DESK.muted} />
    </Pressable>
  );
}

export function OwnerInboxScreen() {
  const navigation = useNavigation<Nav>();
  const { user } = useAuth();
  const { branch, switching } = useBranch();
  const { items, totalPending, loading, refresh } = useOwnerInboxContext();
  const { approveSettlement } = useBranchCounterDesk(branch?.id);
  const managerCounters = useManagerBillerCounters(branch?.id ?? null);
  const [countersOpen, setCountersOpen] = useState(false);
  const [busyCounterId, setBusyCounterId] = useState<string | null>(null);
  useForcePendingCounterSheet(true, branch?.id, managerCounters, setCountersOpen);

  const companyName = user?.tenant?.businessName ?? 'Your company';

  useFocusEffect(
    useCallback(() => {
      void refresh();
      void managerCounters.loadPendingCount();
    }, [refresh, managerCounters.loadPendingCount]),
  );

  const onItem = useCallback(
    (item: OwnerInboxItem) => {
      if (item.openCounters) {
        void managerCounters.openSheet().then(() => setCountersOpen(true));
        return;
      }
      if (!item.route) return;
      if (!navigateOwnerInboxItem(navigation, item)) {
        navigation.navigate(item.route);
      }
    },
    [managerCounters.openSheet, navigation],
  );

  return (
    <>
      <ManagerDashboardScroll
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void refresh()} />}
      >
        <ManagerTabHeader
          title="Inbox"
          subtitle={totalPending > 0 ? `${totalPending} pending across branches` : 'All clear for now'}
          branchName={branch?.name ?? companyName}
          trailing={
            <Pressable
              onPress={() => navigation.navigate('OwnerGumasta')}
              accessibilityLabel="Gumasta AI"
              style={({ pressed }) => ({
                width: 44,
                height: 44,
                borderRadius: 14,
                backgroundColor: '#B9793A',
                alignItems: 'center',
                justifyContent: 'center',
                opacity: pressed ? 0.88 : 1,
              })}
            >
              <MfgIcon name="mic" size={22} color="#FFF6E8" />
            </Pressable>
          }
        />
        {switching ? <LoadingState label="Switching branch…" /> : null}
        {!loading && items.length === 0 ? (
          <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xl, alignItems: 'center' }}>
            <MfgIcon name="check" size={48} color={TRADE_DESK.forest} />
            <Text style={{ marginTop: spacing.md, fontWeight: '700', fontSize: 17 }}>Nothing waiting</Text>
            <Text style={{ marginTop: spacing.xs, color: TRADE_DESK.muted, textAlign: 'center' }}>
              Expenses, handovers, returns, and leave will show here when teams need your sign-off.
            </Text>
          </View>
        ) : (
          items.map((item) => <InboxRow key={item.id} item={item} onPress={() => onItem(item)} />)
        )}
      </ManagerDashboardScroll>
      <BillerCountersSheet
        visible={countersOpen}
        onClose={() => setCountersOpen(false)}
        scope={managerCounters.scope}
        counters={managerCounters.counters}
        pendingCount={managerCounters.pendingCount}
        loading={managerCounters.loading}
        onChangeScope={(s) => void managerCounters.changeScope(s)}
        actionBusyId={busyCounterId}
        onApprove={(id) => {
          setBusyCounterId(id);
          void approveSettlement(id, true, 'Approved from owner inbox')
            .then(async () => {
              const left = await managerCounters.loadPendingCount();
              await managerCounters.changeScope('pending');
              if (left <= 0) setCountersOpen(false);
              void refresh();
            })
            .catch((e) => Alert.alert('Failed', counterApiMessage(e)))
            .finally(() => setBusyCounterId(null));
        }}
        onReject={(id) => {
          setBusyCounterId(id);
          void approveSettlement(id, false, 'Rejected from owner inbox')
            .then(() => {
              void managerCounters.changeScope(managerCounters.scope);
              void managerCounters.loadPendingCount();
            })
            .catch((e) => Alert.alert('Failed', counterApiMessage(e)))
            .finally(() => setBusyCounterId(null));
        }}
      />
    </>
  );
}
