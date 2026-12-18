import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { useBranchTreasuryScope } from '../../hooks/use-branch-treasury-scope';
import { todayIso } from '../../lib/format';
import { treasuryPeriodForPreset } from '../../components/manufacturing/treasury-period-picker';
import { unwrapData } from '../../lib/unwrap';
import type { BranchStackParamList } from '../../navigation/types';
import type { DayBookProps, Period } from './types';
import type { BusinessSalesReport } from './BusinessSalesMix';
import { mapApiBalances, mapApiEntriesToDayBook, type ApiDayBookEntry } from './map-day-book-entries';

function periodRange(p: Period): { from: string; to: string } {
  const to = todayIso();
  if (p === 'today') return { from: to, to };
  if (p === '7d') {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return { from: d.toISOString().slice(0, 10), to };
  }
  return treasuryPeriodForPreset('month');
}

export function useDayBookProps(
  navigation: NativeStackNavigationProp<BranchStackParamList, 'BranchDayBook'>,
): DayBookProps & { loading: boolean; refetch: () => Promise<void> } {
  const { branch } = useBranch();
  const { retailBranchId, legalEntityId } = useBranchTreasuryScope();
  const [entries, setEntries] = useState<DayBookProps['entries']>([]);
  const [balances, setBalances] = useState<DayBookProps['balances']>({ cash: 0, bank: 0, upi: 0 });
  const [loading, setLoading] = useState(true);
  const [fetchPeriod, setFetchPeriod] = useState<Period>('month');
  const [businessSales, setBusinessSales] = useState<BusinessSalesReport | null>(null);

  const load = useCallback(
    async (p: Period) => {
      if (!branch?.id) return;
      setLoading(true);
      try {
        const { from, to } = periodRange(p);
        const [res, mixRes] = await Promise.all([
          manufacturingApi.dayBook(from, to, retailBranchId, legalEntityId),
          manufacturingApi.businessSalesReport(retailBranchId, legalEntityId).catch(() => null),
        ]);
        const data = unwrapData<{
          entries?: ApiDayBookEntry[];
          balances?: Array<{ account: string; balance: number }>;
        }>(res.data);
        setEntries(mapApiEntriesToDayBook(data.entries ?? []));
        setBalances(mapApiBalances(data.balances ?? []));
        if (mixRes?.data) {
          setBusinessSales(unwrapData<BusinessSalesReport>(mixRes.data));
        } else {
          setBusinessSales(null);
        }
      } catch {
        setEntries([]);
      } finally {
        setLoading(false);
      }
    },
    [branch?.id, retailBranchId, legalEntityId],
  );

  useFocusEffect(
    useCallback(() => {
      void load(fetchPeriod);
    }, [load, fetchPeriod]),
  );

  const onPeriodChange = useCallback(
    (p: Period) => {
      setFetchPeriod(p);
      void load(p);
    },
    [load],
  );

  const onOpenEntry = useCallback(
    (e: DayBookProps['entries'][number]) => {
      if (e.kind === 'sale') {
        navigation.navigate('BranchSalesReport', {
          period: 'today',
          openBillId: e.billId ?? undefined,
        });
        return;
      }
      if (e.kind === 'expense') {
        navigation.navigate('BranchExpenses', { tab: 'all' });
      }
    },
    [navigation],
  );

  const refetch = useCallback(() => load(fetchPeriod), [load, fetchPeriod]);

  return {
    entries,
    balances,
    todayISO: todayIso(),
    loading,
    businessSales,
    onPeriodChange,
    onOpenEntry,
    refetch,
    onExport: () => navigation.navigate('BranchReports'),
    onBack: () => navigation.goBack(),
  };
}
