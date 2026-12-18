import React, { useCallback, useMemo, useState } from 'react';
import { FlatList } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { FAB, List, Searchbar, Text } from 'react-native-paper';
import { cafeApi } from '../../../lib/api';
import { formatInr } from '../../../lib/format';
import { unwrapData } from '../../../lib/unwrap';
import { AppScreen, RefreshControl } from '../../../components/ui/AppScreen';
import { EmptyState, LoadingState } from '../../../components/ui';
import { CafeStackParamList } from '../../../navigation/types';

type Row = {
  id: string;
  name: string;
  role: string;
  mobile: string;
  wageType: string;
  payLabel: string;
  faceEnrolled: boolean;
};

export function CafeStaffEmployeesScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Row[]>([]);
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await cafeApi.listStaff();
      const data = unwrapData<{ staff?: Array<Record<string, unknown>> }>(res.data);
      setRows(
        (data.staff ?? []).map((s) => {
          const wageType = String(s.wageType ?? 'MONTHLY');
          const payLabel =
            wageType === 'DAILY'
              ? `${formatInr(Number(s.dailyWage ?? 0))}/day`
              : `${formatInr(Number(s.baseSalary ?? 0))}/mo`;
          return {
            id: String(s.id),
            name: String(s.name ?? ''),
            role: String(s.role ?? ''),
            mobile: String(s.mobile ?? ''),
            wageType,
            payLabel,
            faceEnrolled: Boolean(s.photoUrl && s.faceDescriptorJson),
          };
        }),
      );
    } catch {
      setError('Could not load staff');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return rows;
    return rows.filter((r) => r.name.toLowerCase().includes(t) || r.mobile.includes(t) || r.role.toLowerCase().includes(t));
  }, [rows, q]);

  if (loading && !rows.length && !error) return <LoadingState />;

  return (
    <AppScreen style={{ flex: 1 }}>
      {error ? <Text style={{ color: '#b91c1c', marginBottom: 8 }}>{error}</Text> : null}
      <Searchbar placeholder="Search staff…" value={q} onChangeText={setQ} style={{ marginBottom: 8 }} />
      <FlatList
        data={filtered}
        keyExtractor={(r) => r.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        ListEmptyComponent={<EmptyState message="No employees on roster." />}
        renderItem={({ item }) => (
          <List.Item
            title={item.name}
            description={`${item.role} · ${item.payLabel}${item.faceEnrolled ? ' · face OK' : ' · upload face'}`}
            onPress={() => navigation.navigate('CafeStaffEmployeeForm', { staffId: item.id })}
            right={() => (item.mobile ? <Text>{item.mobile}</Text> : null)}
          />
        )}
      />
      <FAB icon="plus" style={{ position: 'absolute', right: 16, bottom: 16 }} onPress={() => navigation.navigate('CafeStaffEmployeeForm', {})} />
    </AppScreen>
  );
}
