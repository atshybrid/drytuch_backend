import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { ManagerDashboardScroll } from '../../components/manufacturing/branch-manager-dashboard';
import { StockInboundRequestCard } from '../../components/branch-stock-inbound-ui';
import type { StockRequest } from './stock/stock-types';
import { LoadingState } from '../../components/ui';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';
import type { BranchStackParamList } from '../../navigation/types';
import { MfgIcon } from '../../components/mfg-icons';

export function OwnerStockRequestsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [requests, setRequests] = useState<StockRequest[]>([]);

  const load = useCallback(async (soft = false) => {
    if (soft) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await manufacturingApi.listRetailBranchStockRequests({ status: 'PENDING' });
      const data = unwrapData<{ requests?: StockRequest[] }>(res.data);
      setRequests(data.requests ?? []);
    } catch {
      setRequests([]);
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

  if (loading && !requests.length) {
    return <LoadingState message="Loading stock requests…" />;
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
          <Text style={{ fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.75)' }}>OWNER</Text>
          <Text style={{ fontSize: 22, fontWeight: '800', color: '#fff', marginTop: 4 }}>Branch stock requests</Text>
          <Text style={{ fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.85)', marginTop: 6 }}>
            {requests.length} pending — tap to pick batch, qty & rate
          </Text>
        </View>
        {requests.map((req) => (
          <Pressable
            key={req.id}
            onPress={() => navigation.navigate('OwnerStockRequestDetail', { requestId: req.id })}
            style={{ marginBottom: spacing.sm }}
          >
            <StockInboundRequestCard req={req} onPress={() => navigation.navigate('OwnerStockRequestDetail', { requestId: req.id })} />
            {req.retailBranch?.name ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginHorizontal: spacing.lg,
                  marginTop: -4,
                  marginBottom: spacing.md,
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted }}>
                  {req.retailBranch.name}
                  {req.retailBranch.code ? ` · ${req.retailBranch.code}` : ''}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: TRADE_DESK.forest }}>Review</Text>
                  <MfgIcon name="chevron-right" size={14} color={TRADE_DESK.forest} />
                </View>
              </View>
            ) : null}
          </Pressable>
        ))}
        {!requests.length ? (
          <Text style={{ textAlign: 'center', color: TRADE_DESK.muted, padding: spacing.xl, fontWeight: '600' }}>
            No pending stock requests.
          </Text>
        ) : null}
      </ManagerDashboardScroll>
    </View>
  );
}
