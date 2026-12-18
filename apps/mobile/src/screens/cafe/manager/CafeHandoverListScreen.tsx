import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, useTheme } from 'react-native-paper';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { formatInr } from '../../../lib/format';
import { CafeStackParamList } from '../../../navigation/types';
import { cafeCanOperateCounterCash } from '../../../lib/cafe-permissions';
import { useAuth } from '../../../lib/auth-context';
import {
  CafeFinanceCompactHeader,
  CafeFinanceDivider,
  CafeFinanceFilterChip,
  CafeFinanceListRow,
  CafeFinanceStickyBar,
} from '../../../components/cafe/finance/CafeFinanceUi';
import { fmtFinanceDate } from '../../../lib/cafe-finance-format';
import { LoadingState } from '../../../components/ui';
import { RefreshControl } from '../../../components/ui/AppScreen';
import { todayIst } from '../../../lib/cafe-date-ist';

type Filter = 'all' | 'pending' | 'approved' | 'rejected';

export function CafeHandoverListScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { user } = useAuth();
  const canNew = cafeCanOperateCounterCash(user);

  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [summary, setSummary] = useState({ expected: 0, handed: 0, diff: 0 });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, previewRes] = await Promise.all([
        cafeApi.listCashHandovers(),
        cafeApi.handoverPreview(todayIst()).catch(() => ({ data: {} })),
      ]);
      const list = unwrapData<{ handovers?: Array<Record<string, unknown>> }>(listRes.data).handovers ?? [];
      setRows(list);
      const prev = unwrapData<{ preview?: Record<string, number> }>(previewRes.data).preview;
      const expected = Number(prev?.expectedCash ?? 0);
      const d = todayIst();
      const todayHanded = list
        .filter((h) => String(h.businessDate ?? '').startsWith(d) && h.status === 'APPROVED')
        .reduce((s, h) => s + Number(h.actualCash ?? 0), 0);
      setSummary({ expected, handed: todayHanded, diff: todayHanded - expected });
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const filtered = useMemo(() => {
    return rows.filter((h) => {
      const st = String(h.status ?? '').toUpperCase();
      if (filter === 'pending') return st === 'SUBMITTED';
      if (filter === 'approved') return st === 'APPROVED';
      if (filter === 'rejected') return st === 'REJECTED';
      return true;
    });
  }, [rows, filter]);

  if (loading && !rows.length) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <CafeFinanceCompactHeader title="Cash handover" subtitle="Counter opening & closing" />
        <LoadingState />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <CafeFinanceCompactHeader title="Cash handover" subtitle="Counter opening & closing" />
      <View style={{ paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.colors.outlineVariant }}>
        <Text style={{ fontSize: 12, fontWeight: '700', color: theme.colors.onSurfaceVariant, marginBottom: 6 }}>TODAY</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View>
            <Text style={{ fontSize: 11, color: theme.colors.onSurfaceVariant }}>Expected</Text>
            <Text style={{ fontSize: 14, fontWeight: '800' }}>{formatInr(summary.expected)}</Text>
          </View>
          <View>
            <Text style={{ fontSize: 11, color: theme.colors.onSurfaceVariant }}>Handed over</Text>
            <Text style={{ fontSize: 14, fontWeight: '800' }}>{formatInr(summary.handed)}</Text>
          </View>
          <View>
            <Text style={{ fontSize: 11, color: theme.colors.onSurfaceVariant }}>Difference</Text>
            <Text style={{ fontSize: 14, fontWeight: '800', color: summary.diff < 0 ? '#b91c1c' : theme.colors.onSurface }}>
              {formatInr(summary.diff)}
            </Text>
          </View>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 10 }}>
        {(['all', 'pending', 'approved', 'rejected'] as Filter[]).map((f) => (
          <CafeFinanceFilterChip
            key={f}
            label={f === 'all' ? 'All' : f.charAt(0).toUpperCase() + f.slice(1)}
            selected={filter === f}
            onPress={() => setFilter(f)}
          />
        ))}
      </View>
      <FlatList
        data={filtered}
        keyExtractor={(r) => String(r.id)}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        contentContainerStyle={{ paddingBottom: insets.bottom + (canNew ? 72 : 16) }}
        ItemSeparatorComponent={() => <CafeFinanceDivider inset={16} />}
        renderItem={({ item }) => (
          <CafeFinanceListRow
            title={`Counter · ${String(item.businessDate ?? '').slice(0, 10)}`}
            subtitle="Settlement record"
            meta={fmtFinanceDate(String(item.submittedAt ?? item.businessDate))}
            amount={formatInr(Number(item.actualCash ?? 0))}
            status={String(item.status ?? '')}
            onPress={() => navigation.navigate('CafeHandoverDetail', { handoverId: String(item.id) })}
          />
        )}
      />
      {canNew ? (
        <CafeFinanceStickyBar
          label="+ New handover"
          onPress={() => navigation.navigate('CafeCashHandover', { simple: true })}
        />
      ) : null}
    </View>
  );
}
