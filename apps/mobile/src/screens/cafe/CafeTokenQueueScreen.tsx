import React, { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Text } from 'react-native-paper';
import { cafeApi } from '../../lib/api';
import { mapCafeTokenQueueResponse, type CafeOrderWorkflow } from '../../lib/cafe-map-token-queue';
import { AppScreen, RefreshControl } from '../../components/ui/AppScreen';
import { LoadingState } from '../../components/ui';
import {
  CafePendingTokensList,
  type PendingTokenRow,
} from '../../components/cafe/CafePendingTokensList';
import { useAuth } from '../../lib/auth-context';
import { cafeCanBilling } from '../../lib/cafe-permissions';
import { sortCafeDeskTokens } from '../../lib/cafe-sort-tokens';

export function CafeTokenQueueScreen() {
  const { user } = useAuth();
  const canManage = cafeCanBilling(user);
  const [loading, setLoading] = useState(true);
  const [tokens, setTokens] = useState<PendingTokenRow[]>([]);
  const [orderWorkflow, setOrderWorkflow] = useState<CafeOrderWorkflow>('STANDARD');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cafeApi.tokenQueue();
      const mapped = mapCafeTokenQueueResponse(res.data);
      setTokens(mapped.tokens);
      setOrderWorkflow(mapped.orderWorkflow);
    } catch {
      setTokens([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const sorted = useMemo(() => sortCafeDeskTokens(tokens), [tokens]);

  if (loading && !tokens.length) return <LoadingState />;

  return (
    <AppScreen
      scroll
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
    >
      <Text variant="headlineSmall" style={{ fontWeight: '800', marginBottom: 4 }}>
        {orderWorkflow === 'SIMPLE' ? 'Order manager' : "Today's tokens"}
      </Text>
      <Text variant="bodyMedium" style={{ opacity: 0.65, marginBottom: 12 }}>
        {orderWorkflow === 'SIMPLE'
          ? 'Mark ready when kitchen finishes · call customer · complete pickup or delivery'
          : 'Bill → kitchen → ready → hand to customer'}
      </Text>
      <CafePendingTokensList
        tokens={sorted}
        canManage={canManage}
        fullList
        orderWorkflow={orderWorkflow}
        onMarkReady={async (orderId) => {
          try {
            await cafeApi.markOrderReady(orderId);
          } finally {
            await load();
          }
        }}
        onServed={async (orderId) => {
          try {
            await cafeApi.serveOrder(orderId);
          } finally {
            await load();
          }
        }}
      />
    </AppScreen>
  );
}
