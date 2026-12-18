import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { manufacturingApi } from '../../lib/api';
import { formatInr } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import { ManagerDashboardScroll } from '../../components/manufacturing/branch-manager-dashboard';
import { LoadingState } from '../../components/ui';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';

type PoRow = {
  id: string;
  poNo?: string;
  status?: string;
  orderDate?: string;
  totalAmount?: number;
  buyerLegalEntityName?: string;
  sellerLegalEntityName?: string;
};

function needsAttention(status?: string): boolean {
  const s = String(status ?? '').toUpperCase();
  return s === 'PENDING_L1' || s === 'PENDING_L2' || s === 'DRAFT';
}

export function OwnerInterCompanyPoScreen() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [orders, setOrders] = useState<PoRow[]>([]);

  const load = useCallback(async (soft = false) => {
    if (soft) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await manufacturingApi.listInterCompanyPurchaseOrders({ role: 'all' });
      const data = unwrapData<{ purchaseOrders?: PoRow[] }>(res.data);
      const list = (data.purchaseOrders ?? []).filter((o) => needsAttention(o.status));
      setOrders(list);
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const pendingCount = useMemo(() => orders.length, [orders]);

  if (loading && !orders.length) {
    return <LoadingState message="Loading factory POs…" />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <ManagerDashboardScroll
        topInset={0}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
      >
        <View
          style={{
            marginHorizontal: spacing.lg,
            marginTop: spacing.md,
            backgroundColor: TRADE_DESK.forest,
            borderRadius: 18,
            padding: spacing.lg,
          }}
        >
          <Text style={{ fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.75)' }}>FACTORY · IC PO</Text>
          <Text style={{ fontSize: 22, fontWeight: '800', color: '#fff', marginTop: 4 }}>Child company orders</Text>
          <Text style={{ fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.85)', marginTop: 6 }}>
            {pendingCount} need approval or plant action
          </Text>
        </View>
        {orders.map((po) => (
          <View
            key={po.id}
            style={{
              marginHorizontal: spacing.lg,
              marginTop: spacing.md,
              padding: spacing.md,
              borderRadius: 16,
              backgroundColor: TRADE_DESK.surface,
              borderWidth: 1,
              borderColor: TRADE_DESK.border,
            }}
          >
            <Text style={{ fontSize: 15, fontWeight: '800', color: TRADE_DESK.forest }}>{po.poNo ?? po.id.slice(0, 8)}</Text>
            <Text style={{ fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted, marginTop: 4 }}>
              {po.buyerLegalEntityName ?? 'Buyer'} → {po.sellerLegalEntityName ?? 'Factory'}
            </Text>
            <Text style={{ fontSize: 13, fontWeight: '600', color: TRADE_DESK.text, marginTop: 6 }}>
              {po.status?.replace(/_/g, ' ') ?? '—'}
              {po.totalAmount != null ? ` · ${formatInr(po.totalAmount)}` : ''}
            </Text>
            {po.orderDate ? (
              <Text style={{ fontSize: 12, color: TRADE_DESK.muted, marginTop: 4 }}>Order {po.orderDate}</Text>
            ) : null}
          </View>
        ))}
        {!orders.length ? (
          <Text style={{ textAlign: 'center', color: TRADE_DESK.muted, padding: spacing.xl, fontWeight: '600' }}>
            No inter-company POs waiting right now.
          </Text>
        ) : null}
      </ManagerDashboardScroll>
    </View>
  );
}
