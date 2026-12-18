import React, { useCallback, useState } from 'react';
import { RouteProp, useFocusEffect, useRoute } from '@react-navigation/native';
import { Divider, List, Text } from 'react-native-paper';
import { cafeApi } from '../../../lib/api';
import { formatInr } from '../../../lib/format';
import { daysAgoIst, todayIst } from '../../../lib/cafe-date-ist';
import { unwrapData } from '../../../lib/unwrap';
import { AppScreen, RefreshControl } from '../../../components/ui/AppScreen';
import { LoadingState } from '../../../components/ui';
import { CafeStackParamList } from '../../../navigation/types';

type Route = RouteProp<CafeStackParamList, 'CafeBillDetail'>;

export function CafeBillDetailScreen() {
  const route = useRoute<Route>();
  const billId = route.params.billId;
  const [loading, setLoading] = useState(true);
  const [bill, setBill] = useState<{
    billNo: string;
    total: number;
    subtotal: number;
    tax: number;
    pay: string;
    when: string;
    token: string;
    customerName: string;
    lines: Array<{ name: string; qty: number; total: number }>;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cafeApi.listBills(daysAgoIst(90), todayIst());
      const data = unwrapData<{ bills?: Array<Record<string, unknown>> }>(res.data);
      const b = (data.bills ?? []).find((x) => String(x.id) === billId);
      if (!b) {
        setBill(null);
        return;
      }
      const order = b.order as {
        tokenNo?: string;
        customerName?: string;
        lines?: Array<{ itemName?: string; quantity?: number; lineTotal?: number }>;
      };
      setBill({
        billNo: String(b.billNo ?? '—'),
        total: Number(b.total ?? 0),
        subtotal: Number(b.subtotal ?? 0),
        tax: Number(b.taxAmount ?? 0),
        pay: String(b.payMethod ?? ''),
        when: String(b.createdAt ?? ''),
        token: String(order?.tokenNo ?? '—'),
        customerName: String(order?.customerName ?? '—'),
        lines: (order?.lines ?? []).map((l) => ({
          name: String(l.itemName ?? ''),
          qty: Number(l.quantity ?? 0),
          total: Number(l.lineTotal ?? 0),
        })),
      });
    } finally {
      setLoading(false);
    }
  }, [billId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (loading && !bill) return <LoadingState />;
  if (!bill) return <AppScreen><Text>Bill not found</Text></AppScreen>;

  return (
    <AppScreen scroll refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}>
      <Text variant="headlineSmall" style={{ fontWeight: '800' }}>{bill.billNo}</Text>
      <Text variant="bodyMedium" style={{ opacity: 0.7 }}>Token {bill.token} · {bill.pay}</Text>
      <Text variant="bodyMedium">{bill.customerName}</Text>
      <Text variant="bodySmall" style={{ opacity: 0.55, marginBottom: 12 }}>{bill.when}</Text>
      <Text variant="titleMedium" style={{ fontWeight: '800', marginBottom: 8 }}>Items</Text>
      {bill.lines.map((l, i) => (
        <React.Fragment key={`${l.name}-${i}`}>
          {i > 0 ? <Divider /> : null}
          <List.Item title={`${l.qty}× ${l.name}`} right={() => <Text>{formatInr(l.total)}</Text>} />
        </React.Fragment>
      ))}
      <Divider style={{ marginVertical: 12 }} />
      <List.Item title="Subtotal" right={() => <Text>{formatInr(bill.subtotal)}</Text>} />
      <List.Item title="Tax" right={() => <Text>{formatInr(bill.tax)}</Text>} />
      <List.Item title="Total" titleStyle={{ fontWeight: '800' }} right={() => <Text variant="titleMedium" style={{ fontWeight: '800' }}>{formatInr(bill.total)}</Text>} />
      <Text variant="bodySmall" style={{ opacity: 0.55, marginTop: 16 }}>
        Refunds and cancellations are not available on mobile — use server workflows when added.
      </Text>
    </AppScreen>
  );
}
