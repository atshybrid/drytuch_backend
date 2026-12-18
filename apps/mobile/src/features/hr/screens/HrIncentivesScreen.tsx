import React, { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { EmptyState, PageHeader, Banner } from '../ui';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { HrShell } from '../HrShell';
import { navigateHrStack } from '../nav';
import { useHrPeopleFilterOptions } from '../hooks/useHrPeopleFilterOptions';
import {
  classifyIncentiveOutlet,
  type IncentiveOutletFilter,
  type IncentiveOutletItem,
} from '../hr-incentive-outlet.util';
import {
  HrIncentiveOutletCard,
  HrIncentivesFilterStrip,
  HrIncentivesOutletList,
  HrIncentivesSearchBar,
} from '../ui/hr-incentives-screen-ui';
import { B } from '../theme';

export function HrIncentivesScreen() {
  const navigation = useNavigation();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rows, setRows] = useState<IncentiveOutletItem[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<IncentiveOutletFilter>('all');
  const { companies } = useHrPeopleFilterOptions();

  const companyMap = useMemo(
    () => new Map(companies.map((c) => [c.value, c.label])),
    [companies],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await manufacturingApi.retailBranches('ACTIVE').catch(() => manufacturingApi.myRetailBranches());
      const list = unwrapData<{ branches?: Array<Record<string, unknown>> }>(res.data)?.branches ?? [];
      setRows(list.map((b) => classifyIncentiveOutlet(b, companyMap)));
    } catch (e) {
      setRows([]);
      setLoadError(e instanceof Error ? e.message : 'Could not load outlets');
    } finally {
      setLoading(false);
    }
  }, [companyMap]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter !== 'all' && r.kind !== filter) return false;
      if (!q) return true;
      return (
        r.displayTitle.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        (r.companyLabel ?? '').toLowerCase().includes(q) ||
        (r.city ?? '').toLowerCase().includes(q)
      );
    });
  }, [rows, search, filter]);

  const openOutlet = (item: IncentiveOutletItem) => {
    navigateHrStack(navigation, 'HrIncentiveBranch', {
      branchId: item.id,
      branchName: item.displayTitle,
      outletKind: item.kind,
      outletCode: item.code,
    });
  };

  return (
    <HrShell>
      <View style={{ flex: 1, backgroundColor: B.bg }}>
        <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
          <PageHeader title="Incentives" sub="Per-outlet rules & month-end runs" onBack={() => navigation.goBack()} />
        </View>
        <HrIncentivesSearchBar
          search={search}
          onSearchChange={setSearch}
          showing={filtered.length}
          total={rows.length}
        />
        <HrIncentivesFilterStrip value={filter} onChange={setFilter} />
        {loadError ? (
          <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
            <Banner kind="warn" title="Could not load" body={loadError} onPress={() => void load()} />
          </View>
        ) : null}
        <HrIncentivesOutletList
          loading={loading}
          onRefresh={load}
          data={filtered}
          ListEmptyComponent={
            !loading && !filtered.length ? (
              <EmptyState
                title="No outlets match"
                body={filter !== 'all' || search ? 'Try another filter or search.' : 'Add retail branches on web first.'}
              />
            ) : null
          }
          renderItem={(item) => <HrIncentiveOutletCard item={item} onPress={() => openOutlet(item)} />}
        />
      </View>
    </HrShell>
  );
}
