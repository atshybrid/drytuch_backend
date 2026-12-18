import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Card, Divider, List, Text } from 'react-native-paper';
import { cafeApi } from '../../lib/api';
import { formatInr } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import { LoadingState } from '../../components/ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type KitchenDay = {
  date?: string;
  sales?: {
    billCount?: number;
    revenue?: number;
    platesSold?: Array<{ name: string; qty: number; revenue: number }>;
  };
  stock?: {
    materials?: Array<{ id: string; name: string; unit: string; currentStock: number; low: boolean }>;
    rawUsedToday?: Array<{ name: string; unit: string; qty: number; cost: number }>;
    purchaseCostToday?: number;
    consumptionCostToday?: number;
  };
  profit?: { grossProfit?: number; cogs?: number; hint?: string };
};

function todayIst(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function monthStartIst(): string {
  const now = new Date();
  const d = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  return new Date(d.getFullYear(), d.getMonth(), 1).toLocaleDateString('en-CA', {
    timeZone: 'Asia/Kolkata',
  });
}

export function CafeMorningScreen() {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [day, setDay] = useState<KitchenDay | null>(null);
  const [pnl, setPnl] = useState<{
    netProfit?: number;
    laborCost?: number;
    marginPct?: number;
  } | null>(null);

  const loadDay = useCallback(async () => {
    const date = todayIst();
    const [kitchenRes, plRes] = await Promise.all([
      cafeApi.kitchenDay(date),
      cafeApi.profitLoss(monthStartIst(), todayIst()),
    ]);
    const kitchen = unwrapData<KitchenDay>(kitchenRes.data);
    const pl = unwrapData<{
      profit?: { netProfit?: number; marginPct?: number };
      expenses?: { laborCost?: number };
    }>(plRes.data);
    setDay(kitchen);
    setPnl({
      netProfit: pl.profit?.netProfit,
      laborCost: pl.expenses?.laborCost,
      marginPct: pl.profit?.marginPct,
    });
    return kitchen;
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      await loadDay();
    } catch {
      setDay(null);
      setPnl(null);
    } finally {
      setLoading(false);
    }
  }, [loadDay]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const plates = useMemo(() => day?.sales?.platesSold ?? [], [day]);
  const rawUsed = useMemo(() => day?.stock?.rawUsedToday ?? [], [day]);
  const materials = useMemo(() => day?.stock?.materials ?? [], [day]);

  if (loading && !day) return <LoadingState />;

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    >
      <Text variant="headlineSmall" style={{ fontWeight: '800' }}>Today · kitchen & profit</Text>
      <Text variant="bodyMedium" style={{ opacity: 0.65, marginBottom: 16 }}>
        Plates sold vs raw used · {day?.date ?? todayIst()}
      </Text>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
        <Card style={{ flex: 1, minWidth: '45%' }} mode="elevated">
          <Card.Content>
            <Text variant="labelLarge" style={{ opacity: 0.6 }}>Sales today</Text>
            <Text variant="titleLarge" style={{ fontWeight: '800' }}>
              {formatInr(day?.sales?.revenue ?? 0)}
            </Text>
            <Text variant="bodySmall">{day?.sales?.billCount ?? 0} bills</Text>
          </Card.Content>
        </Card>
        <Card style={{ flex: 1, minWidth: '45%' }} mode="elevated">
          <Card.Content>
            <Text variant="labelLarge" style={{ opacity: 0.6 }}>Gross profit today</Text>
            <Text variant="titleLarge" style={{ fontWeight: '800', color: '#15803d' }}>
              {formatInr(day?.profit?.grossProfit ?? 0)}
            </Text>
            <Text variant="bodySmall">COGS {formatInr(day?.profit?.cogs ?? 0)}</Text>
          </Card.Content>
        </Card>
        <Card style={{ flex: 1, minWidth: '45%' }} mode="outlined">
          <Card.Content>
            <Text variant="labelLarge" style={{ opacity: 0.6 }}>Purchase in</Text>
            <Text variant="titleMedium" style={{ fontWeight: '700' }}>
              {formatInr(day?.stock?.purchaseCostToday ?? 0)}
            </Text>
          </Card.Content>
        </Card>
        <Card style={{ flex: 1, minWidth: '45%' }} mode="outlined">
          <Card.Content>
            <Text variant="labelLarge" style={{ opacity: 0.6 }}>Raw consumed</Text>
            <Text variant="titleMedium" style={{ fontWeight: '700' }}>
              {formatInr(day?.stock?.consumptionCostToday ?? 0)}
            </Text>
          </Card.Content>
        </Card>
      </View>

      {pnl ? (
        <Card mode="outlined" style={{ marginBottom: 16 }}>
          <Card.Content>
            <Text variant="titleMedium" style={{ fontWeight: '800' }}>Month so far (with salary)</Text>
            <Text variant="bodyLarge" style={{ marginTop: 8 }}>
              Net profit {formatInr(pnl.netProfit ?? 0)} · staff cost {formatInr(pnl.laborCost ?? 0)}
            </Text>
            <Text variant="bodySmall" style={{ opacity: 0.65, marginTop: 4 }}>
              Margin {pnl.marginPct ?? 0}% · payroll from attendance days
            </Text>
          </Card.Content>
        </Card>
      ) : null}

      <Text variant="titleMedium" style={{ fontWeight: '800', marginBottom: 8 }}>
        Plates / items sold
      </Text>
      <Card mode="outlined" style={{ marginBottom: 16 }}>
        {plates.length === 0 ? (
          <Card.Content>
            <Text style={{ opacity: 0.6 }}>No bills yet today</Text>
          </Card.Content>
        ) : (
          <List.Section>
            {plates.slice(0, 15).map((p, i) => (
              <React.Fragment key={p.name}>
                {i > 0 ? <Divider /> : null}
                <List.Item
                  title={p.name}
                  description={formatInr(p.revenue)}
                  right={() => (
                    <Text variant="titleMedium" style={{ fontWeight: '800' }}>{p.qty}</Text>
                  )}
                />
              </React.Fragment>
            ))}
          </List.Section>
        )}
      </Card>

      <Text variant="titleMedium" style={{ fontWeight: '800', marginBottom: 8 }}>
        Raw stock used today
      </Text>
      <Card mode="outlined" style={{ marginBottom: 16 }}>
        {rawUsed.length === 0 ? (
          <Card.Content>
            <Text style={{ opacity: 0.6 }}>
              No consumption logged — add CONSUMPTION in inventory (web desk) when kitchen uses stock.
            </Text>
          </Card.Content>
        ) : (
          <List.Section>
            {rawUsed.map((r, i) => (
              <React.Fragment key={r.name}>
                {i > 0 ? <Divider /> : null}
                <List.Item
                  title={r.name}
                  description={r.cost > 0 ? formatInr(r.cost) : undefined}
                  right={() => (
                    <Text variant="bodyLarge">{r.qty} {r.unit}</Text>
                  )}
                />
              </React.Fragment>
            ))}
          </List.Section>
        )}
      </Card>

      <Text variant="titleMedium" style={{ fontWeight: '800', marginBottom: 8 }}>
        Purchase stock on hand
      </Text>
      <Card mode="outlined">
        {materials.length === 0 ? (
          <Card.Content>
            <Text style={{ opacity: 0.6 }}>Add raw materials in inventory</Text>
          </Card.Content>
        ) : (
          <List.Section>
            {materials.map((m, i) => (
              <React.Fragment key={m.id}>
                {i > 0 ? <Divider /> : null}
                <List.Item
                  title={m.name}
                  description={m.low ? 'Low stock' : undefined}
                  titleStyle={m.low ? { color: '#b45309' } : undefined}
                  right={() => (
                    <Text variant="bodyLarge">
                      {m.currentStock} {m.unit}
                    </Text>
                  )}
                />
              </React.Fragment>
            ))}
          </List.Section>
        )}
      </Card>

      {day?.profit?.hint ? (
        <Text variant="bodySmall" style={{ opacity: 0.55, marginTop: 16 }}>
          {day.profit.hint}
        </Text>
      ) : null}
    </ScrollView>
  );
}
