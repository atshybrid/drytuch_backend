import React, { useCallback, useMemo, useState } from 'react';
import { Alert, RefreshControl, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Animated from 'react-native-reanimated';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { useTradeDepotDesk } from '../../lib/depot-context';
import {
  DepotDeskHero,
  DepotEmptyCard,
  DepotFlowSteps,
  DepotSectionTitle,
  DepotSegRow,
  DepotTransferCard,
} from '../../components/manufacturing/depot-desk-ui';
import { LoadingState } from '../../components/ui';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { useDockScroll } from '../../features/manager-pulse/hive-dock';
import { BOTTOM_NAV_SCROLL_PAD } from '../../features/nav/bottom-nav-tokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type TransferRow = {
  id: string;
  transferNo?: string;
  status: string;
  notes?: string | null;
  fromWarehouse?: { id: string; name: string; code: string };
  toWarehouse?: { id: string; name: string; code: string };
};

type Filter = 'incoming' | 'outgoing' | 'all';

export function DepotTransfersScreen({
  embedded,
  transfersTab,
  receiveMode,
  icPoNo,
}: {
  embedded?: boolean;
  /** Branches tab — show outgoing moves list */
  transfersTab?: boolean;
  receiveMode?: boolean;
  icPoNo?: string;
} = {}) {
  const navigation = useNavigation();
  const { desk, refresh } = useTradeDepotDesk();
  const depotId = desk?.warehouse.id;
  const insets = useSafeAreaInsets();
  const onScroll = useDockScroll();
  const [rows, setRows] = useState<TransferRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>(
    receiveMode ? 'incoming' : transfersTab ? 'outgoing' : 'incoming',
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await manufacturingApi.tradeDepotDeskTransfers();
      const data = unwrapData<{ transfers?: TransferRow[] }>(res.data);
      setRows(data.transfers ?? []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const incoming = useMemo(() => rows.filter((r) => depotId && r.toWarehouse?.id === depotId), [rows, depotId]);
  const outgoing = useMemo(() => rows.filter((r) => depotId && r.fromWarehouse?.id === depotId), [rows, depotId]);
  const receivable = useCallback(
    (r: TransferRow) =>
      r.status === 'DISPATCHED' || r.status === 'IN_TRANSIT',
    [],
  );
  const toReceive = useMemo(
    () => incoming.filter((r) => receivable(r)).length,
    [incoming, receivable],
  );
  const visible = useMemo(() => {
    let list = filter === 'incoming' ? incoming : filter === 'outgoing' ? outgoing : rows;
    if (icPoNo && filter === 'incoming') {
      const poTag = icPoNo.toUpperCase();
      const matched = list.filter((t) => t.notes?.toUpperCase().includes(poTag));
      if (matched.length) list = matched;
    }
    return list;
  }, [filter, incoming, outgoing, rows, icPoNo]);
  const openIc = desk?.summary.openInterCompanyOrders ?? 0;

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refresh(), load()]);
    setRefreshing(false);
  }, [load, refresh]);

  const receive = async (id: string) => {
    try {
      await manufacturingApi.receiveStockTransfer(id);
      await Promise.all([refresh(), load()]);
      Alert.alert('Received', 'Stock updated in depot.');
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not receive');
    }
  };

  if (loading && !rows.length) return <LoadingState message="Loading transfers…" />;

  const scrollPad = embedded ? 16 : insets.bottom + BOTTOM_NAV_SCROLL_PAD;

  return (
    <Animated.ScrollView
      onScroll={embedded ? undefined : onScroll}
      scrollEventThrottle={16}
      style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}
      contentContainerStyle={{ paddingBottom: scrollPad, paddingHorizontal: embedded ? spacing.lg : 0 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
    >
      {!embedded ? (
        <DepotDeskHero
          eyebrow="Logistics"
          title="Stock moves"
          subtitle="Factory → depot inward · depot → outlet dispatch · outlet returns"
          chip={desk?.warehouse.code}
          onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
          stats={[
            { label: 'To receive', value: String(toReceive), alert: toReceive > 0 },
            { label: 'Incoming', value: String(incoming.length) },
            { label: 'Outgoing', value: String(outgoing.length) },
          ]}
        />
      ) : null}

      {!embedded && rows.length === 0 && openIc > 0 ? (
        <>
          <DepotSectionTitle title="Nothing to receive yet" meta={`${openIc} factory PO open`} />
          <DepotFlowSteps
            steps={[
              { label: 'Factory PO', state: 'done' },
              { label: 'Plant dispatch', state: 'active' },
              { label: 'Transfer here', state: 'todo' },
              { label: 'Receive', state: 'todo' },
            ]}
          />
        </>
      ) : null}

      {!embedded ? (
        <DepotSegRow
          value={filter}
          onChange={setFilter}
          options={[
            { id: 'incoming', label: `Incoming (${incoming.length})` },
            { id: 'outgoing', label: `Outgoing (${outgoing.length})` },
            { id: 'all', label: 'All' },
          ]}
        />
      ) : null}

      {visible.length === 0 ? (
        <DepotEmptyCard
          title={
            receiveMode && filter === 'incoming'
              ? 'No stock to receive yet'
              : filter === 'incoming'
                ? 'No incoming transfers'
                : filter === 'outgoing'
                  ? 'No outgoing transfers'
                  : 'No transfers yet'
          }
          hint={
            receiveMode && icPoNo
              ? `Plant may have billed ${icPoNo} already. Stock shows here after the plant completes Step 2 · Stock transfer to your depot on the web desk.`
              : openIc > 0
                ? 'A transfer appears here the moment the main plant dispatches your inter-company PO.'
                : 'Approved outlet requests and factory dispatches create transfers here.'
          }
        />
      ) : (
        visible.map((item) => {
          const canReceive = Boolean(
            receivable(item) && depotId && item.toWarehouse?.id === depotId,
          );
          return (
            <DepotTransferCard
              key={item.id}
              transferNo={item.transferNo ?? item.id.slice(0, 8)}
              status={item.status}
              fromCode={item.fromWarehouse?.code}
              toCode={item.toWarehouse?.code}
              canReceive={canReceive}
              onReceive={() => void receive(item.id)}
            />
          );
        })
      )}
      <View style={{ height: spacing.md }} />
    </Animated.ScrollView>
  );
}
