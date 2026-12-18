import React, { useCallback, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Card, Text } from 'react-native-paper';
import { cafeApi } from '../../../lib/api';
import { formatInr } from '../../../lib/format';
import { unwrapData } from '../../../lib/unwrap';
import { AppScreen, RefreshControl } from '../../../components/ui/AppScreen';
import { LoadingState } from '../../../components/ui';
import { CafeStackParamList } from '../../../navigation/types';

function todayIst() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export function CafeReportsHubScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({ revenue: 0, bills: 0, avg: 0 });

  const load = useCallback(async () => {
    setLoading(true);
    const d = todayIst();
    try {
      const res = await cafeApi.analytics(d, d);
      const data = unwrapData<{
        summary?: { totalRevenue?: number; billCount?: number; avgTicket?: number };
      }>(res.data);
      setSummary({
        revenue: Number(data.summary?.totalRevenue ?? 0),
        bills: Number(data.summary?.billCount ?? 0),
        avg: Number(data.summary?.avgTicket ?? 0),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading) return <LoadingState />;

  return (
    <AppScreen scroll refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <Card mode="elevated" style={{ marginBottom: 16 }}>
        <Card.Content>
          <Text variant="titleMedium" style={{ fontWeight: '800' }}>Today analytics</Text>
          <Text variant="bodyLarge">Revenue {formatInr(summary.revenue)}</Text>
          <Text variant="bodyMedium">Bills {summary.bills} · Avg {formatInr(summary.avg)}</Text>
        </Card.Content>
      </Card>
      <Button mode="contained-tonal" onPress={() => navigation.navigate('CafeMorning')} style={{ marginBottom: 8 }}>
        Kitchen day & profit detail
      </Button>
      <Button mode="outlined" onPress={() => navigation.navigate('CafeBills')}>
        View bill list
      </Button>
      <Text variant="bodySmall" style={{ marginTop: 16, opacity: 0.55 }}>
        Full GST / accounting reports: web cafe → Accounting
      </Text>
    </AppScreen>
  );
}
