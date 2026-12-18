import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { formatInr } from '../../../lib/format';
import { CafeStackParamList } from '../../../navigation/types';
import { LoadingState } from '../../../components/ui';
import { parsePassPlan, type CafePassPlanRow } from '../../../lib/cafe-pass-types';
import { canManagePassPlans } from '../../../lib/cafe-pass-access';
import { useAuth } from '../../../lib/auth-context';

export function CafePassPlansScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { user } = useAuth();
  const canCreate = canManagePassPlans(user);

  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState<CafePassPlanRow[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cafeApi.passPlans();
      const data = unwrapData<{ plans?: Array<Record<string, unknown>> }>(res.data);
      setPlans((data.plans ?? []).map(parsePassPlan));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (loading && !plans.length) return <LoadingState message="Loading plans…" />;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background, paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, marginBottom: 12 }}>
        <Pressable onPress={() => navigation.goBack()} style={{ padding: 8, marginLeft: -8 }}>
          <Icon source="arrow-left" size={22} />
        </Pressable>
        <Text style={{ flex: 1, fontSize: 18, fontWeight: '800' }}>Pass plans</Text>
        {canCreate ? (
          <Pressable onPress={() => navigation.navigate('CafePassPlanForm', undefined)} style={{ padding: 8 }}>
            <Icon source="plus" size={24} />
          </Pressable>
        ) : null}
      </View>
      <Text style={{ marginHorizontal: 16, marginBottom: 12, fontSize: 12, color: theme.colors.onSurfaceVariant }}>
        Edit and deactivate plans are available on web admin — mobile supports create and view active plans.
      </Text>
      <FlatList
        data={plans}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 16 }}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => canCreate && navigation.navigate('CafePassPlanForm', { planId: item.id })}
            style={{
              padding: 14,
              marginBottom: 10,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: theme.colors.outlineVariant,
              backgroundColor: theme.colors.surface,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontWeight: '800', fontSize: 16 }}>{item.name}</Text>
              <Text style={{ fontWeight: '900', color: '#9a3412' }}>{formatInr(item.priceMonthly)}</Text>
            </View>
            <Text style={{ marginTop: 6, fontSize: 13, color: theme.colors.onSurfaceVariant }}>
              {item.rulesSummary[0] ?? '30 days · per plan rules'}
            </Text>
            <Text style={{ marginTop: 8, fontSize: 11, fontWeight: '700', color: '#15803d' }}>Active</Text>
          </Pressable>
        )}
      />
    </View>
  );
}
