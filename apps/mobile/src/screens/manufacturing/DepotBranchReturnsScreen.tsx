import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { LoadingState } from '../../components/ui';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';
import { StockStatusBadge } from '../../components/stock-ui';
import { BOTTOM_NAV_SCROLL_PAD } from '../../features/nav/bottom-nav-tokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type ReturnRow = {
  id: string;
  returnNo?: string;
  status: string;
  branchName?: string;
  branchCode?: string;
  lines?: Array<{ productName?: string; quantity: number }>;
  notes?: string | null;
};

export function DepotBranchReturnsScreen({ embedded }: { embedded?: boolean } = {}) {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [status, setStatus] = useState('PENDING');
  const [rows, setRows] = useState<ReturnRow[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await manufacturingApi.tradeDepotDeskBranchStockReturns(status);
      const data = unwrapData<{ returns?: ReturnRow[] }>(res.data);
      setRows(data.returns ?? []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [status]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const approve = (id: string) => {
    Alert.alert('Approve return?', 'Outlet stock will be reduced and transfer dispatched to depot.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Approve',
        onPress: () => {
          void (async () => {
            try {
              await manufacturingApi.tradeDepotDeskApproveBranchStockReturn(id);
              await load();
            } catch (e) {
              Alert.alert('Failed', e instanceof Error ? e.message : 'Approve failed');
            }
          })();
        },
      },
    ]);
  };

  const reject = (id: string) => {
    Alert.alert('Reject return?', 'Branch will see rejected status.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reject',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await manufacturingApi.tradeDepotDeskRejectBranchStockReturn(
                id,
                'Rejected by company admin',
              );
              await load();
            } catch (e) {
              Alert.alert('Failed', e instanceof Error ? e.message : 'Reject failed');
            }
          })();
        },
      },
    ]);
  };

  if (loading && !rows.length) return <LoadingState message="Loading returns…" />;

  const tabs = ['PENDING', 'DISPATCHED', 'RECEIVED', 'REJECTED'] as const;

  return (
    <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <View style={styles.tabs}>
        {tabs.map((t) => (
          <Pressable
            key={t}
            onPress={() => setStatus(t)}
            style={[styles.tab, status === t && styles.tabOn]}
          >
            <Text style={[styles.tabText, status === t && styles.tabTextOn]}>{t}</Text>
          </Pressable>
        ))}
      </View>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.id}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load().finally(() => setRefreshing(false));
            }}
          />
        }
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: insets.bottom + BOTTOM_NAV_SCROLL_PAD + (embedded ? 0 : 16),
        }}
        ListEmptyComponent={<Text style={styles.empty}>No {status.toLowerCase()} returns.</Text>}
        renderItem={({ item: r }) => {
          const qty = (r.lines ?? []).reduce((s, l) => s + Number(l.quantity ?? 0), 0);
          return (
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View>
                  <Text style={styles.no}>{r.returnNo}</Text>
                  <Text style={styles.branch}>{r.branchName ?? r.branchCode}</Text>
                </View>
                <StockStatusBadge status={r.status} />
              </View>
              <Text style={styles.meta}>{(r.lines ?? []).length} SKU · {qty} pcs</Text>
              {r.notes ? <Text style={styles.notes}>{r.notes}</Text> : null}
              {r.status === 'PENDING' ? (
                <View style={styles.actions}>
                  <Pressable onPress={() => approve(r.id)} style={styles.approve}>
                    <Text style={styles.approveText}>Approve & dispatch</Text>
                  </Pressable>
                  <Pressable onPress={() => reject(r.id)} style={styles.reject}>
                    <Text style={styles.rejectText}>Reject</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: spacing.md },
  tab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  tabOn: { backgroundColor: TRADE_DESK.heroBg, borderColor: TRADE_DESK.forest },
  tabText: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.muted },
  tabTextOn: { color: TRADE_DESK.forest },
  card: {
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  no: { fontWeight: '800', fontSize: 16, color: TRADE_DESK.text },
  branch: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 2 },
  meta: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 8 },
  notes: { fontSize: 12, color: TRADE_DESK.text, marginTop: 6 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  approve: {
    flex: 1,
    backgroundColor: TRADE_DESK.forest,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  approveText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  reject: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: TRADE_DESK.bad,
  },
  rejectText: { color: TRADE_DESK.bad, fontWeight: '700' },
  empty: { textAlign: 'center', color: TRADE_DESK.muted, marginTop: 24 },
});
