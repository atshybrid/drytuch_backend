// Presentational. Lives inside the existing bottom tab bar (do not render a tab bar here). The center "New bill" FAB belongs to that tab bar and calls the same onNewBill route.
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { B } from './theme';
import { BillerHomeData, Cash } from './types';
import { DayFlowCard, EmptyDay, Header, InsightsCard, PaymentsCard, RecentBills, TodayCard } from './parts';
import { CashSheet } from './CashSheet';
import { CloseSheet } from './CloseSheet';

type Props = { data: BillerHomeData; onCheckIn: () => void; onOpenCounter: (opening: number, cash: Cash) => Promise<void>; onCloseCounter: (counted: number, cash: Cash, managerId: string) => Promise<void>; onNewBill: () => void; onBell: () => void };
export function BillerHomeScreen({ data, onCheckIn, onOpenCounter, onCloseCounter, onNewBill, onBell }: Props) {
  const [mode, setMode] = useState<null | 'open' | 'close'>(null);
  const bills = data.sales.bills;
  return (
    <View style={{ flex: 1, backgroundColor: B.bg }}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingTop: 56, paddingBottom: 110 }} showsVerticalScrollIndicator={false}>
        <Header d={data} onBell={onBell} />
        <TodayCard d={data} />
        <DayFlowCard d={data} onCheckIn={onCheckIn} onOpen={() => setMode('open')} onBill={onNewBill} onClose={() => setMode('close')} />
        {bills.length ? <><PaymentsCard d={data} /><InsightsCard d={data} /><RecentBills d={data} /></> : <EmptyDay checkedIn={data.attendance.checkedIn} />}
      </ScrollView>
      {mode === 'open' && <CashSheet key="open" visible mode="open" reference={data.counter.yesterdayClosed} onClose={() => setMode(null)} onConfirm={async (t, c) => { await onOpenCounter(t, c); setMode(null); }} />}
      {mode === 'close' && <CloseSheet key="close" visible bills={bills} openingCash={data.counter.openingCash} managers={data.managers} onClose={() => setMode(null)} onSend={async (t, c, id) => { await onCloseCounter(t, c, id); setMode(null); }} />}
    </View>);
}
export default BillerHomeScreen;
