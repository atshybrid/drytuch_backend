import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import * as Haptics from '../pos/pos-haptics';
import { ChevronLeft, Download } from './daybook-icons';
import { Press, T, inr } from '../biller/ui';
import { Account, DayBookEntry, DayBookProps, Period, computeTotals } from './types';
import { NetHero } from './components/NetHero';
import { FlowCards } from './components/FlowCards';
import { BalanceChips } from './components/BalanceChips';
import { FilterChips, Filter } from './components/FilterChips';
import { DayGroup } from './components/DayGroup';
import { BusinessSalesMix, type BusinessSalesReport } from './BusinessSalesMix';

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

const label = (iso: string, today: string) =>
  iso === today
    ? `Today · ${new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
    : new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      });

export type DayBookScreenProps = DayBookProps & {
  branchName?: string;
  refreshing?: boolean;
  onRefresh?: () => void;
  businessSales?: BusinessSalesReport | null;
};

export function DayBookScreen(p: DayBookScreenProps) {
  const [period, setPeriod] = useState<Period>('month');
  const [filter, setFilter] = useState<Filter>('all');
  const [acc, setAcc] = useState<Account | null>(null);
  const [incTf, setIncTf] = useState(true);

  const inPeriod = useMemo(
    () =>
      p.entries.filter((e) =>
        period === 'today'
          ? e.date === p.todayISO
          : period === '7d'
            ? e.date >= addDays(p.todayISO, -6)
            : true,
      ),
    [p.entries, period, p.todayISO],
  );
  const t = computeTotals(inPeriod, incTf);
  const shown = useMemo(
    () =>
      inPeriod
        .filter(
          (e) =>
            !acc ||
            (e.kind === 'transfer' ? e.from === acc || e.to === acc : e.account === acc),
        )
        .filter(
          (e) =>
            filter === 'all' ||
            (filter === 'tf'
              ? e.kind === 'transfer'
              : filter === 'in'
                ? e.kind === 'sale'
                : e.kind === 'expense'),
        ),
    [inPeriod, acc, filter],
  );
  const groups = useMemo(() => {
    const g: Record<string, DayBookEntry[]> = {};
    [...shown]
      .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))
      .forEach((e) => {
        (g[e.date] ||= []).push(e);
      });
    return Object.entries(g).sort(([a], [b]) => b.localeCompare(a));
  }, [shown]);

  const knob = useSharedValue(incTf ? 1 : 0);
  const kn = useAnimatedStyle(() => ({ transform: [{ translateX: knob.value * 18 }] }));
  const toggle = () => {
    Haptics.selectionAsync();
    setIncTf(!incTf);
    knob.value = withSpring(incTf ? 0 : 1, { damping: 12 });
  };

  const onPeriod = (x: Period) => {
    setPeriod(x);
    p.onPeriodChange?.(x);
  };

  return (
    <View style={s.root}>
      <View style={s.bar}>
        <Press onPress={p.onBack} style={s.ib}>
          <ChevronLeft size={22} color="#EAF2EC" />
        </Press>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>Day book</Text>
          {p.branchName ? <Text style={s.sub}>{p.branchName}</Text> : null}
        </View>
        <Press onPress={p.onExport} style={s.ib}>
          <Download size={19} color="#EAF2EC" />
        </Press>
      </View>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          p.onRefresh ? (
            <RefreshControl refreshing={Boolean(p.refreshing)} onRefresh={p.onRefresh} />
          ) : undefined
        }
      >
        <Animated.View entering={FadeInDown.springify().damping(16)}>
          <NetHero net={t.net} inn={t.inn} out={t.out} period={period} onPeriod={onPeriod} />
        </Animated.View>
        <FlowCards
          inn={t.inn}
          out={t.out}
          nIn={t.nIn}
          nOut={t.nOut}
          filter={filter}
          onFilter={(f) => setFilter(filter === f ? 'all' : f)}
        />

        {p.businessSales ? <BusinessSalesMix report={p.businessSales} /> : null}

        <Animated.View entering={FadeInDown.delay(160).springify()} style={s.tr}>
          <View style={{ flex: 1 }}>
            <Text style={s.trt}>
              Include <Text style={{ fontWeight: '800', color: T.ink }}>internal transfers</Text> in totals
            </Text>
            <Text style={s.trs}>
              {t.tf ? `${inr(t.tf)} moved between your own accounts` : 'No transfers in this period'}
            </Text>
          </View>
          <Pressable onPress={toggle} style={[s.sw, incTf && { backgroundColor: T.honey }]}>
            <Animated.View style={[s.knob, kn]} />
          </Pressable>
        </Animated.View>

        <Text style={s.h2}>
          Current balances <Text style={s.h2s}>{acc ? `showing ${acc} only` : 'tap to filter'}</Text>
        </Text>
        <BalanceChips balances={p.balances} selected={acc} onSelect={setAcc} />

        <Text style={s.h2}>
          By day <Text style={s.h2s}>Sales, expenses & deposits — transfers shown once</Text>
        </Text>
        <FilterChips value={filter} onChange={setFilter} />
        {groups.length === 0 ? (
          <Animated.Text entering={FadeIn} style={s.empty}>No entries for this filter</Animated.Text>
        ) : (
          groups.map(([d, es], i) => (
            <DayGroup
              key={d + filter + (acc ?? '')}
              label={label(d, p.todayISO)}
              entries={es}
              includeTransfers={incTf}
              index={i}
              onOpen={p.onOpenEntry}
            />
          ))
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  bar: {
    backgroundColor: T.dock,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 52,
    paddingBottom: 14,
  },
  title: { color: '#EAF2EC', fontSize: 22, fontWeight: '800' },
  sub: { color: '#9FB8A8', fontSize: 12, marginTop: 2 },
  ib: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tr: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
    backgroundColor: T.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: T.line,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  trt: { fontSize: 12.5, color: T.muted },
  trs: { fontSize: 11.5, color: T.muted, marginTop: 2 },
  sw: { width: 44, height: 26, borderRadius: 13, backgroundColor: T.seg, padding: 3 },
  knob: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 2,
  },
  h2: { fontSize: 19, fontWeight: '800', color: T.ink, marginTop: 22, marginBottom: 10, marginLeft: 2 },
  h2s: { fontSize: 12, color: T.muted, fontWeight: '600' },
  empty: { textAlign: 'center', color: T.muted, paddingVertical: 30, fontSize: 14 },
});
