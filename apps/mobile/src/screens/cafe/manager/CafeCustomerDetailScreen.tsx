import React, { useCallback, useState } from 'react';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Divider, List, Text } from 'react-native-paper';
import { cafeApi } from '../../../lib/api';
import { formatInr } from '../../../lib/format';
import { daysAgoIst, todayIst } from '../../../lib/cafe-date-ist';
import { unwrapData } from '../../../lib/unwrap';
import { AppScreen, RefreshControl } from '../../../components/ui/AppScreen';
import { LoadingState } from '../../../components/ui';
import { CafeStackParamList } from '../../../navigation/types';

type Route = RouteProp<CafeStackParamList, 'CafeCustomerDetail'>;

export function CafeCustomerDetailScreen() {
  const route = useRoute<Route>();
  const customerId = route.params.customerId;
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const [loading, setLoading] = useState(true);
  const [customer, setCustomer] = useState<{
    name: string;
    mobile: string;
    email: string;
    companyName: string;
    creditLimit: number;
    creditUsed: number;
  } | null>(null);
  const [passes, setPasses] = useState<Array<{ id: string; plan: string; validTo: string; status: string }>>([]);
  const [bills, setBills] = useState<Array<{ id: string; billNo: string; total: number; pay: string; when: string }>>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [custRes, passRes, billRes] = await Promise.all([
        cafeApi.customers(),
        cafeApi.customerPasses(true),
        cafeApi.listBills(daysAgoIst(90), todayIst()),
      ]);
      const custData = unwrapData<{ customers?: Array<Record<string, unknown>> }>(custRes.data);
      const c = (custData.customers ?? []).find((x) => String(x.id) === customerId);
      if (!c) {
        setCustomer(null);
        return;
      }
      const name = String(c.name ?? '');
      const mobile = String(c.mobile ?? '');
      setCustomer({
        name,
        mobile,
        email: String(c.email ?? ''),
        companyName: String(c.companyName ?? ''),
        creditLimit: Number(c.creditLimit ?? 0),
        creditUsed: Number(c.creditUsed ?? 0),
      });
      const passData = unwrapData<{ passes?: Array<Record<string, unknown>> }>(passRes.data);
      setPasses(
        (passData.passes ?? [])
          .filter((p) => String((p.customer as { id?: string })?.id ?? '') === customerId)
          .map((p) => ({
            id: String(p.id),
            plan: String((p.plan as { name?: string })?.name ?? 'Pass'),
            validTo: String(p.validTo ?? '').slice(0, 10),
            status: String(p.status ?? ''),
          })),
      );
      const billData = unwrapData<{ bills?: Array<Record<string, unknown>> }>(billRes.data);
      setBills(
        (billData.bills ?? [])
          .filter((b) => {
            const order = b.order as { customerName?: string } | undefined;
            return order?.customerName === name || String(b.customerId ?? '') === customerId;
          })
          .slice(0, 20)
          .map((b) => ({
            id: String(b.id),
            billNo: String(b.billNo ?? '—'),
            total: Number(b.total ?? 0),
            pay: String(b.payMethod ?? ''),
            when: String(b.createdAt ?? '').slice(0, 16),
          })),
      );
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (loading && !customer) return <LoadingState />;
  if (!customer) return <AppScreen><Text>Customer not found</Text></AppScreen>;

  return (
    <AppScreen scroll refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}>
      <Text variant="headlineSmall" style={{ fontWeight: '800' }}>{customer.name}</Text>
      <Text variant="bodyLarge" style={{ opacity: 0.7, marginBottom: 8 }}>{customer.mobile}</Text>
      {customer.companyName ? <Text variant="bodyMedium">Company: {customer.companyName}</Text> : null}
      {customer.email ? <Text variant="bodyMedium">Email: {customer.email}</Text> : null}
      <Text variant="bodyMedium" style={{ marginTop: 8 }}>
        Credit: {formatInr(customer.creditUsed)} / {formatInr(customer.creditLimit)}
      </Text>
      <Button mode="outlined" icon="ticket" style={{ marginVertical: 16 }} onPress={() => navigation.navigate('CafePassSale', { presetMobile: customer.mobile, presetName: customer.name })}>
        Sell pass
      </Button>
      <Text variant="titleMedium" style={{ fontWeight: '800' }}>Passes</Text>
      {passes.length === 0 ? (
        <Text style={{ opacity: 0.6, marginBottom: 12 }}>No passes</Text>
      ) : (
        passes.map((p) => (
          <List.Item
            key={p.id}
            title={p.plan}
            description={`${p.status} · till ${p.validTo}`}
            onPress={() => navigation.navigate('CafePassDetail', { passId: p.id })}
          />
        ))
      )}
      <Divider style={{ marginVertical: 12 }} />
      <Text variant="titleMedium" style={{ fontWeight: '800' }}>Recent bills (90d)</Text>
      {bills.length === 0 ? (
        <Text style={{ opacity: 0.6 }}>No bills matched</Text>
      ) : (
        bills.map((b) => (
          <List.Item
            key={b.id}
            title={b.billNo}
            description={`${b.pay} · ${b.when}`}
            right={() => <Text>{formatInr(b.total)}</Text>}
            onPress={() => navigation.navigate('CafeBillDetail', { billId: b.id })}
          />
        ))
      )}
    </AppScreen>
  );
}
