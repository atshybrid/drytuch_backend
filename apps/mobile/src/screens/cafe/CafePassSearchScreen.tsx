import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { Icon, Searchbar, Text, useTheme } from 'react-native-paper';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { CafeStackParamList } from '../../navigation/types';
import { LoadingState } from '../../components/ui';
import { parsePassRow, searchPasses, type CafePassRow, type PassUiStatus } from '../../lib/cafe-pass-types';
import { PassCardFromRow } from '../../components/cafe/passes/PassCard';

const GROUP_ORDER: PassUiStatus[] = ['ACTIVE', 'EXPIRING', 'UPCOMING', 'EXPIRED', 'INACTIVE'];

export function CafePassSearchScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [passes, setPasses] = useState<CafePassRow[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cafeApi.customerPasses(true);
      const data = unwrapData<{ passes?: Array<Record<string, unknown>> }>(res.data);
      setPasses((data.passes ?? []).map(parsePassRow));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const filtered = useMemo(() => searchPasses(passes, q), [passes, q]);

  const sections = useMemo(() => {
    const groups = new Map<PassUiStatus, CafePassRow[]>();
    for (const p of filtered) {
      const list = groups.get(p.status) ?? [];
      list.push(p);
      groups.set(p.status, list);
    }
    return GROUP_ORDER.filter((g) => (groups.get(g)?.length ?? 0) > 0).map((g) => ({
      title: g,
      items: groups.get(g) ?? [],
    }));
  }, [filtered]);

  const flatData = useMemo(
    () => sections.flatMap((s) => [{ type: 'header' as const, title: s.title }, ...s.items.map((i) => ({ type: 'pass' as const, pass: i }))]),
    [sections],
  );

  if (loading && !passes.length) return <LoadingState />;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background, paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 }}>
        <Pressable onPress={() => navigation.goBack()} style={{ padding: 8 }}>
          <Icon source="arrow-left" size={22} />
        </Pressable>
        <Searchbar
          placeholder="Customer, mobile, pass ID, plan…"
          value={q}
          onChangeText={setQ}
          autoFocus
          style={{ flex: 1, marginRight: 8, backgroundColor: theme.colors.surfaceVariant, borderRadius: 12, height: 44 }}
          inputStyle={{ fontSize: 14, minHeight: 0 }}
        />
      </View>
      <FlatList
        data={flatData}
        keyExtractor={(item, index) => (item.type === 'header' ? `h-${item.title}` : item.pass.id)}
        contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
        ListEmptyComponent={<Text style={{ textAlign: 'center', marginTop: 40, opacity: 0.6 }}>No matches</Text>}
        renderItem={({ item }) => {
          if (item.type === 'header') {
            return (
              <Text style={{ marginHorizontal: 16, marginTop: 16, marginBottom: 6, fontWeight: '800', fontSize: 12, opacity: 0.5 }}>
                {item.title}
              </Text>
            );
          }
          return (
            <PassCardFromRow
              row={item.pass}
              onPress={() => navigation.navigate('CafePassDetail', { passId: item.pass.id })}
            />
          );
        }}
      />
    </View>
  );
}
