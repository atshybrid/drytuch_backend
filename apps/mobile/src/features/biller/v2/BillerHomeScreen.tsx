// Presentational. Lives inside the existing bottom tab bar (do not render a tab bar here). The center "New bill" FAB belongs to that tab bar and calls the same onNewBill route.
import React, { useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { B } from './theme';
import { BillerHomeData, Cash } from './types';
import { DayFlowCard, EmptyDay, Header, InsightsCard, PaymentsCard, RecentBills, TodayCard } from './parts';
import { CashSheet } from './CashSheet';
import { CloseSheet } from './CloseSheet';

type Props = {
  data: BillerHomeData;
  defaultHandoverManagerId?: string | null;
  onCheckIn: () => void;
  onOpenCounter: (opening: number, cash: Cash) => Promise<boolean>;
  openCounterSubmitting?: boolean;
  onCloseCounter: (counted: number, cash: Cash, managerId: string) => Promise<void>;
  onNewBill: () => void;
  onBell: () => void;
  refreshing?: boolean;
  onRefresh?: () => void;
};
export function BillerHomeScreen({
  data,
  defaultHandoverManagerId,
  onCheckIn,
  onOpenCounter,
  onCloseCounter,
  onNewBill,
  onBell,
  refreshing,
  onRefresh,
  openCounterSubmitting,
}: Props) {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<null | 'open' | 'close'>(null);
  const bills = data.sales.bills;
  return (
    <View style={{ flex: 1, backgroundColor: B.bg }}>
      <ScrollView
        contentContainerStyle={{
          padding: 18,
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 110,
        }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          onRefresh ? (
            <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={B.green} />
          ) : undefined
        }
      >
        <Header d={data} onBell={onBell} />
        <TodayCard d={data} />
        <DayFlowCard d={data} onCheckIn={onCheckIn} onOpen={() => setMode('open')} onBill={onNewBill} onClose={() => setMode('close')} />
        {bills.length ? <><PaymentsCard d={data} /><InsightsCard d={data} /><RecentBills d={data} /></> : <EmptyDay checkedIn={data.attendance.checkedIn} />}
      </ScrollView>
      {mode === 'open' && (
        <CashSheet
          key="open"
          visible
          mode="open"
          reference={data.counter.yesterdayClosed}
          submitting={openCounterSubmitting}
          onClose={() => setMode(null)}
          onConfirm={async (t, c) => {
            const ok = await onOpenCounter(t, c);
            if (ok) setMode(null);
          }}
        />
      )}
      {mode === 'close' && (
        <CloseSheet
          key="close"
          visible
          bills={bills}
          openingCash={data.counter.openingCash}
          managers={data.managers}
          defaultManagerId={defaultHandoverManagerId}
          onClose={() => setMode(null)}
          onSend={async (t, c, id) => {
            await onCloseCounter(t, c, id);
            setMode(null);
          }}
        />
      )}
    </View>);
}
export default BillerHomeScreen;
