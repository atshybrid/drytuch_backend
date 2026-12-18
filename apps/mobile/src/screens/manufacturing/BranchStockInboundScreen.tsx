import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { unwrapData } from '../../lib/unwrap';
import {
  StockInboundRequestCard,
  StockInboundStickyAppBar,
  StockInboundTabs,
  type InboundTab,
} from '../../components/branch-stock-inbound-ui';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { TradeDeskSafeScreen } from '../../components/trade-desk-safe-screen';
import { spacing } from '../../theme/design-tokens';
import { LoadingState } from '../../components/ui';
import { BranchStackParamList } from '../../navigation/types';
import type { StockRequest } from './stock/stock-types';
import { inboundTabForRequest } from './stock/stock-inbound-utils';

type StockInboundScreenProps = { embedded?: boolean; initialTab?: InboundTab };

export function BranchStockInboundScreen({ embedded = false, initialTab }: StockInboundScreenProps) {
  const { branch } = useBranch();
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const route = useRoute<RouteProp<BranchStackParamList, 'BranchStockInbound'>>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [requests, setRequests] = useState<StockRequest[]>([]);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<InboundTab>(initialTab ?? 'pending');

  useEffect(() => {
    if (embedded) return;
    if (route.params?.tab) setTab(route.params.tab);
  }, [embedded, route.params?.tab]);

  const load = useCallback(async () => {
    if (!branch) return;
    setLoading(true);
    try {
      const res = await manufacturingApi.listBranchStockRequests(branch.id);
      const data = unwrapData<{ requests?: StockRequest[] }>(res.data);
      setRequests(data.requests ?? []);
    } catch {
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, [branch]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const counts = useMemo(() => {
    const c: Record<InboundTab, number> = { pending: 0, transit: 0, completed: 0, all: requests.length };
    for (const r of requests) {
      const t = inboundTabForRequest(r);
      c[t] += 1;
    }
    return c;
  }, [requests]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (tab !== 'all' && inboundTabForRequest(r) !== tab) return false;
      if (!q) return true;
      const no = (r.requestNo ?? r.id).toLowerCase();
      const inLines = (r.lines ?? []).some((l) => (l.productName ?? '').toLowerCase().includes(q));
      const inDispatch = (r.dispatchLines ?? []).some((l) => (l.productName ?? '').toLowerCase().includes(q));
      return no.includes(q) || inLines || inDispatch;
    });
  }, [requests, tab, search]);

  if (loading && !requests.length) return <LoadingState message="Loading stock requests…" />;

  const Root = embedded ? View : TradeDeskSafeScreen;
  return (
    <Root style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <StockInboundStickyAppBar
        branchName={branch?.name ?? 'Branch'}
        search={search}
        onSearchChange={setSearch}
        onBack={embedded ? undefined : () => navigation.goBack()}
        title={embedded ? 'Received' : 'Stock received'}
      />
      <FlatList
        data={filtered}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ paddingBottom: spacing.xxxl, flexGrow: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load().finally(() => setRefreshing(false));
            }}
            tintColor={TRADE_DESK.forest}
          />
        }
        ListHeaderComponent={<StockInboundTabs counts={counts} active={tab} onChange={setTab} />}
        ListEmptyComponent={
          <Text style={{ textAlign: 'center', color: TRADE_DESK.muted, paddingVertical: 32, paddingHorizontal: spacing.lg }}>
            No requests in this tab.
          </Text>
        }
        renderItem={({ item: req }) => (
          <StockInboundRequestCard
            req={req}
            onPress={() => navigation.navigate('BranchStockReceive', { requestId: req.id })}
          />
        )}
      />
    </Root>
  );
}
