import React, { useCallback, useMemo, useState } from 'react';
import { Alert, RefreshControl, StyleSheet, Text } from 'react-native';
import Animated from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { useTradeDepotDesk } from '../../lib/depot-context';
import { LoadingState } from '../../components/ui';
import { spacing } from '../../theme/design-tokens';
import {
  DepotDeskHero,
  DepotEmptyCard,
  DepotHygieneCard,
  DepotOdometerCard,
  DepotSegRow,
} from '../../components/manufacturing/depot-desk-ui';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { BOTTOM_NAV_SCROLL_PAD } from '../../features/nav/bottom-nav-tokens';

type OdometerRow = {
  id: string;
  logDate: string;
  odometerKm: number;
  readingType: string;
  status: string;
  photoUrl?: string;
  vehicle?: { registrationNo?: string; nickname?: string };
  retailBranch?: { code?: string; name?: string };
};

type HygieneRow = {
  id: string;
  eventDate: string;
  vendorName?: string | null;
  description?: string | null;
  catalogItem?: { name?: string };
  retailBranch?: { code?: string; name?: string };
  photoUrls?: string[];
};

type Tab = 'odometer' | 'hygiene';

function fmtDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return iso;
  }
}

export function DepotOpsMonitorScreen({
  embedded,
  monitorTab,
}: {
  embedded?: boolean;
  monitorTab?: Tab;
} = {}) {
  const navigation = useNavigation();
  const { desk } = useTradeDepotDesk();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>(monitorTab ?? 'odometer');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [odometer, setOdometer] = useState<OdometerRow[]>([]);
  const [hygiene, setHygiene] = useState<HygieneRow[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await manufacturingApi.tradeDepotDeskOpsMonitor();
      const data = unwrapData<{ pendingOdometerLogs?: OdometerRow[]; recentHygieneLogs?: HygieneRow[] }>(res.data);
      setOdometer(data.pendingOdometerLogs ?? []);
      setHygiene(data.recentHygieneLogs ?? []);
    } catch {
      setOdometer([]);
      setHygiene([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const review = async (id: string, action: 'approve' | 'reject') => {
    try {
      await manufacturingApi.tradeDepotDeskReviewOdometerLog(id, { action });
      await load();
      Alert.alert(action === 'approve' ? 'Approved' : 'Rejected', 'Odometer log updated.');
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not update log');
    }
  };

  const branchLabel = useMemo(
    () => (rb?: { code?: string; name?: string }) => (rb?.code ? `${rb.code} · ${rb.name ?? ''}` : undefined),
    [],
  );

  React.useEffect(() => {
    if (monitorTab) setTab(monitorTab);
  }, [monitorTab]);

  if (loading && !odometer.length && !hygiene.length) {
    return <LoadingState message="Loading fleet & hygiene…" />;
  }

  const activeTab = embedded && monitorTab ? monitorTab : tab;

  return (
    <Animated.ScrollView
      style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}
      contentContainerStyle={{
        paddingBottom: insets.bottom + (embedded ? 16 : BOTTOM_NAV_SCROLL_PAD),
      }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void load().finally(() => setRefreshing(false));
          }}
        />
      }
    >
      {!embedded ? (
        <DepotDeskHero
          eyebrow="Operations"
          title="Fleet & hygiene"
          subtitle={`Approve odometer readings and review cleaning logs across ${desk?.retailBranches.length ?? 0} outlet${desk?.retailBranches.length === 1 ? '' : 's'}`}
          chip={desk?.warehouse.code}
          onBack={() => navigation.goBack()}
          stats={[
            { label: 'Odometer pending', value: String(odometer.length), alert: odometer.length > 0 },
            { label: 'Hygiene logs', value: String(hygiene.length) },
          ]}
        />
      ) : null}

      {!embedded ? (
        <DepotSegRow
          value={tab}
          onChange={setTab}
          options={[
            { id: 'odometer', label: `Odometer (${odometer.length})` },
            { id: 'hygiene', label: `Hygiene (${hygiene.length})` },
          ]}
        />
      ) : null}

      {activeTab === 'odometer' ? (
        odometer.length === 0 ? (
          <DepotEmptyCard title="No pending odometer logs" hint="Branch fleet check-ins appear here for approval." />
        ) : (
          odometer.map((item) => (
            <DepotOdometerCard
              key={item.id}
              registrationNo={item.vehicle?.registrationNo ?? item.vehicle?.nickname ?? 'Vehicle'}
              branchLabel={branchLabel(item.retailBranch)}
              logDate={fmtDate(item.logDate)}
              odometerKm={item.odometerKm}
              readingType={item.readingType}
              photoUrl={item.photoUrl}
              onApprove={() => void review(item.id, 'approve')}
              onReject={() => void review(item.id, 'reject')}
            />
          ))
        )
      ) : hygiene.length === 0 ? (
        <DepotEmptyCard title="No hygiene logs this week" hint="Outlet cleaning and tool logs show here for oversight." />
      ) : (
        <>
          <Text style={styles.caption}>Most recent first · read-only oversight</Text>
          {hygiene.map((item) => (
            <DepotHygieneCard
              key={item.id}
              branchLabel={branchLabel(item.retailBranch)}
              eventDate={fmtDate(item.eventDate)}
              title={item.catalogItem?.name ?? item.description ?? 'Hygiene log'}
              vendorName={item.vendorName}
              photoCount={item.photoUrls?.length}
            />
          ))}
        </>
      )}
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  caption: { fontSize: 12, color: TRADE_DESK.muted, marginHorizontal: spacing.lg, marginBottom: spacing.sm },
});
