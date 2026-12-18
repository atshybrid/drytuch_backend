import React, { useCallback, useMemo, useState } from 'react';
import { FlatList } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Searchbar, useTheme } from 'react-native-paper';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { AppScreen, RefreshControl } from '../../../components/ui/AppScreen';
import { EmptyState, LoadingState } from '../../../components/ui';
import { CafeStackParamList } from '../../../navigation/types';
import { CafeListCard, CafeScreenHeader } from '../../../components/cafe/CafeUiKit';

export function CafeCustomersScreen() {
  const theme = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Array<{ id: string; name: string; mobile: string; company: string }>>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await cafeApi.customers();
      const data = unwrapData<{ customers?: Array<Record<string, unknown>> }>(res.data);
      setRows(
        (data.customers ?? []).map((c) => ({
          id: String(c.id),
          name: String(c.name ?? ''),
          mobile: String(c.mobile ?? ''),
          company: String(c.companyName ?? ''),
        })),
      );
    } catch {
      setError('Could not load customers');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return rows;
    return rows.filter(
      (r) => r.name.toLowerCase().includes(t) || r.mobile.includes(t) || r.company.toLowerCase().includes(t),
    );
  }, [rows, q]);

  if (loading && !rows.length && !error) return <LoadingState />;

  return (
    <AppScreen style={{ flex: 1 }} padded>
      <CafeScreenHeader title="Customers" subtitle="Walk-in, pass, and credit customers" />
      <Searchbar
        placeholder="Search name or mobile"
        value={q}
        onChangeText={setQ}
        elevation={0}
        style={{ marginBottom: 12, backgroundColor: theme.colors.surfaceVariant, borderRadius: 14 }}
        inputStyle={{ fontSize: 15 }}
      />
      <FlatList
        data={filtered}
        keyExtractor={(r) => r.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        ListEmptyComponent={<EmptyState message={error ?? 'No customers'} />}
        renderItem={({ item }) => (
          <CafeListCard
            icon="account"
            title={item.name}
            subtitle={[item.mobile, item.company].filter(Boolean).join(' · ')}
            onPress={() => navigation.navigate('CafeCustomerDetail', { customerId: item.id })}
          />
        )}
      />
    </AppScreen>
  );
}
