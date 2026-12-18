import React, { useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { DepotStackParamList } from '../../navigation/types';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { useTradeDepotDesk } from '../../lib/depot-context';
import { LoadingState } from '../../components/ui';
import { spacing } from '../../theme/design-tokens';
import { StockInboundRequestCard } from '../../components/branch-stock-inbound-ui';
import {
  DepotDeskHero,
  DepotEmptyCard,
  DepotSegRow,
} from '../../components/manufacturing/depot-desk-ui';
import { MfgIcon } from '../../components/mfg-icons';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { BOTTOM_NAV_SCROLL_PAD } from '../../features/nav/bottom-nav-tokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { StockRequest } from './stock/stock-types';

type Tab = 'PENDING' | 'FACTORY' | 'DONE' | 'ALL';

function bucket(r: StockRequest): Exclude<Tab, 'ALL'> {
  if (r.status === 'PENDING') return 'PENDING';
  if (r.status === 'APPROVED' && r.linkedInterCompanyPo && !['RECEIVED', 'CLOSED'].includes(r.linkedInterCompanyPo.status)) {
    return 'FACTORY';
  }
  return 'DONE';
}

export function DepotBranchRequestsScreen({ embedded }: { embedded?: boolean } = {}) {
  const navigation = useNavigation<NativeStackNavigationProp<DepotStackParamList>>();
  const insets = useSafeAreaInsets();
  const { desk, refresh } = useTradeDepotDesk();
  const [tab, setTab] = useState<Tab>('PENDING');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [requests, setRequests] = useState<StockRequest[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await manufacturingApi.tradeDepotDeskBranchStockRequests();
      const data = unwrapData<{ requests?: StockRequest[] }>(res.data);
      setRequests(data.requests ?? []);
    } catch {
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    const c = { PENDING: 0, FACTORY: 0, DONE: 0 };
    for (const r of requests) c[bucket(r)] += 1;
    return c;
  }, [requests]);

  const visible = useMemo(() => {
    if (embedded) return requests.filter((r) => bucket(r) === 'PENDING');
    return tab === 'ALL' ? requests : requests.filter((r) => bucket(r) === tab);
  }, [requests, tab, embedded]);

  // Open the first non-empty tab so the user never lands on an empty "Pending" when work is elsewhere.
  React.useEffect(() => {
    if (loading) return;
    if (tab === 'PENDING' && counts.PENDING === 0 && counts.FACTORY > 0) setTab('FACTORY');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  const approve = async (id: string) => {
    try {
      const res = await manufacturingApi.tradeDepotDeskApproveBranchStockRequest(id, { autoDispatch: true });
      const data = unwrapData<{ message?: string }>(res.data);
      await Promise.all([load(), refresh()]);
      Alert.alert(
        'Approved',
        data.message ??
          'If your depot has stock it dispatches now; otherwise a factory PO is raised and the plant ships directly.',
      );
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not approve');
    }
  };

  const reject = (id: string) => {
    Alert.alert('Reject request?', 'Branch manager will see this on their stock screen.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reject',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await manufacturingApi.tradeDepotDeskRejectBranchStockRequest(id, 'Rejected by child company depot admin');
              await Promise.all([load(), refresh()]);
            } catch (e) {
              Alert.alert('Failed', e instanceof Error ? e.message : 'Could not reject');
            }
          })();
        },
      },
    ]);
  };

  const dispatchFromDepot = async (id: string) => {
    try {
      const res = await manufacturingApi.tradeDepotDeskDispatchBranchStockRequest(id);
      const data = unwrapData<{ message?: string }>(res.data);
      await Promise.all([load(), refresh()]);
      Alert.alert('Dispatched', data.message ?? 'Outlet will see stock in transit.');
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not dispatch');
    }
  };

  if (loading && !requests.length) return <LoadingState message="Loading branch requests…" />;

  return (
    <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      {!embedded ? (
        <DepotDeskHero
          eyebrow="Outlet requests"
          title="Branch stock requests"
          subtitle={`${desk?.retailBranches.length ?? 0} outlet${desk?.retailBranches.length === 1 ? '' : 's'} under ${desk?.legalEntity?.legalName ?? 'this company'}`}
          chip={desk?.warehouse.code}
          onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
          stats={[
            { label: 'To approve', value: String(counts.PENDING), alert: counts.PENDING > 0 },
            { label: 'At factory', value: String(counts.FACTORY) },
            { label: 'Completed', value: String(counts.DONE) },
          ]}
        />
      ) : null}
      {!embedded ? (
        <DepotSegRow
          value={tab}
          onChange={setTab}
          options={[
            { id: 'PENDING', label: `Pending (${counts.PENDING})` },
            { id: 'FACTORY', label: `At factory (${counts.FACTORY})` },
            { id: 'DONE', label: `Done (${counts.DONE})` },
            { id: 'ALL', label: 'All' },
          ]}
        />
      ) : null}
      <FlatList
        data={visible}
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
          paddingHorizontal: spacing.lg,
          paddingBottom: insets.bottom + BOTTOM_NAV_SCROLL_PAD + 16,
        }}
        ListEmptyComponent={
          <DepotEmptyCard
            title={
              tab === 'PENDING'
                ? 'Nothing to approve'
                : tab === 'FACTORY'
                  ? 'Nothing waiting at factory'
                  : 'No requests here'
            }
            hint={
              tab === 'PENDING'
                ? counts.FACTORY > 0
                  ? `${counts.FACTORY} approved request${counts.FACTORY === 1 ? ' is' : 's are'} waiting on plant dispatch — see “At factory”.`
                  : 'Outlets raise stock requests from the branch manager app; you approve them here.'
                : undefined
            }
          />
        }
        renderItem={({ item: r }) => {
          const branch = r.retailBranch;
          const branchLine = branch?.code ? `${branch.code} · ${branch.name ?? ''}` : undefined;
          const ic = r.linkedInterCompanyPo;
          return (
            <View style={styles.wrap}>
              {branchLine ? <Text style={styles.branchTag}>{branchLine}</Text> : null}
              <StockInboundRequestCard req={r} onPress={() => {}} />
              {ic ? (
                <View style={styles.icRow}>
                  <MfgIcon name="business" size={14} color={TRADE_DESK.forest} />
                  <Text style={styles.icText}>
                    Routed to factory · {ic.poNo} · {ic.status === 'APPROVED' ? 'awaiting plant dispatch' : ic.status}
                  </Text>
                </View>
              ) : null}
              {ic && r.status === 'APPROVED' ? (
                <Pressable
                  style={styles.gateBtn}
                  onPress={() => navigation.navigate('DepotChildGate')}
                >
                  <Text style={styles.gateBtnText}>Gate pass · scan QR & approve</Text>
                </Pressable>
              ) : null}
              {r.status === 'APPROVED' && !ic ? (
                <Pressable style={styles.gateBtn} onPress={() => void dispatchFromDepot(r.id)}>
                  <Text style={styles.gateBtnText}>Dispatch from depot → in transit</Text>
                </Pressable>
              ) : null}
              {r.status === 'PENDING' ? (
                <View style={styles.actions}>
                  <Pressable style={styles.approve} onPress={() => void approve(r.id)}>
                    <Text style={styles.approveText}>Approve</Text>
                  </Pressable>
                  <Pressable style={styles.reject} onPress={() => reject(r.id)}>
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
  wrap: { marginBottom: 14 },
  branchTag: {
    fontSize: 11,
    fontWeight: '700',
    color: TRADE_DESK.forest,
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  icRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: TRADE_DESK.heroBg,
  },
  icText: { flex: 1, fontSize: 12, color: TRADE_DESK.text, fontWeight: '600' },
  gateBtn: {
    marginTop: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: TRADE_DESK.heroBg,
    borderWidth: 1,
    borderColor: TRADE_DESK.forest,
  },
  gateBtnText: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.forest, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  approve: {
    flex: 1,
    backgroundColor: TRADE_DESK.primary,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  approveText: { color: TRADE_DESK.primaryDark, fontWeight: '800' },
  reject: {
    flex: 1,
    borderWidth: 1,
    borderColor: TRADE_DESK.alert,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  rejectText: { color: TRADE_DESK.alert, fontWeight: '800' },
});
