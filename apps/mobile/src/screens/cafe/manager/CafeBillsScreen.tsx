import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Chip, List, Searchbar, Text } from 'react-native-paper';
import { cafeApi } from '../../../lib/api';
import { formatInr } from '../../../lib/format';
import { daysAgoIst, todayIst } from '../../../lib/cafe-date-ist';
import { unwrapData } from '../../../lib/unwrap';
import { AppScreen, RefreshControl } from '../../../components/ui/AppScreen';
import { EmptyState, LoadingState } from '../../../components/ui';
import { CafeStackParamList } from '../../../navigation/types';

type Range = 'today' | 'week' | 'month';
type PayFilter = 'ALL' | 'CASH' | 'UPI' | 'CARD' | 'PASS';

type BillRow = {
  id: string;
  billNo: string;
  total: number;
  pay: string;
  token: string;
  customerName: string;
  when: string;
};

export function CafeBillsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<Range>('today');
  const [payFilter, setPayFilter] = useState<PayFilter>('ALL');
  const [q, setQ] = useState('');
  const [bills, setBills] = useState<BillRow[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    const to = todayIst();
    const from = range === 'today' ? to : range === 'week' ? daysAgoIst(7) : daysAgoIst(30);
    try {
      const res = await cafeApi.listBills(from, to);
      const data = unwrapData<{ bills?: Array<Record<string, unknown>> }>(res.data);
      setBills(
        (data.bills ?? []).map((b) => {
          const order = b.order as { tokenNo?: string; customerName?: string } | undefined;
          return {
            id: String(b.id),
            billNo: String(b.billNo ?? '—'),
            total: Number(b.total ?? 0),
            pay: String(b.payMethod ?? ''),
            token: String(order?.tokenNo ?? '—'),
            customerName: String(order?.customerName ?? ''),
            when: String(b.createdAt ?? '').slice(0, 16),
          };
        }),
      );
    } finally {
      setLoading(false);
    }
  }, [range]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return bills.filter((b) => {
      if (payFilter !== 'ALL' && b.pay !== payFilter) return false;
      if (!t) return true;
      return (
        b.billNo.toLowerCase().includes(t) ||
        b.customerName.toLowerCase().includes(t) ||
        b.token.toLowerCase().includes(t)
      );
    });
  }, [bills, q, payFilter]);

  if (loading && !bills.length) return <LoadingState />;

  const payFilters: PayFilter[] = ['ALL', 'CASH', 'UPI', 'CARD', 'PASS'];

  return (
    <AppScreen style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
        {(['today', 'week', 'month'] as Range[]).map((r) => (
          <Chip key={r} selected={range === r} onPress={() => setRange(r)} compact>
            {r === 'today' ? 'Today' : r === 'week' ? '7 days' : '30 days'}
          </Chip>
        ))}
      </View>
      <Searchbar placeholder="Bill no, token, customer…" value={q} onChangeText={setQ} style={{ marginBottom: 8 }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
        {payFilters.map((f) => (
          <Chip key={f} selected={payFilter === f} onPress={() => setPayFilter(f)} compact>
            {f === 'ALL' ? 'All pay' : f}
          </Chip>
        ))}
      </View>
      <FlatList
        data={filtered}
        keyExtractor={(b) => b.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        ListEmptyComponent={<EmptyState message="No bills in this period" />}
        renderItem={({ item }) => (
          <List.Item
            title={`${item.billNo} · Token ${item.token}`}
            description={`${item.pay}${item.customerName ? ` · ${item.customerName}` : ''} · ${item.when}`}
            right={() => <Text variant="titleMedium">{formatInr(item.total)}</Text>}
            onPress={() => navigation.navigate('CafeBillDetail', { billId: item.id })}
          />
        )}
      />
    </AppScreen>
  );
}
