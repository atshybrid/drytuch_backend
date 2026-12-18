import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, RefreshControl, ScrollView, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTheme } from 'react-native-paper';
import { useBranch } from '../../lib/branch-context';
import { useAuth } from '../../lib/auth-context';
import { getUserPermissions, mfgCanApproveCashDeposits } from '../../lib/branch-permissions';
import { getBranchNavProfile } from '../../lib/branch-tab-config';
import { manufacturingApi } from '../../lib/api';
import { monthStart, todayIso } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import {
  MFG_DASH,
  ManagerHubCardGrid,
  ManagerTabHeader,
} from '../../components/manufacturing/branch-manager-dashboard';
import { BranchFinanceCashSummary } from '../../components/manufacturing/branch-finance-cash-summary';
import type { CashDeskBillerRow, CashLedgerSummary } from '../../components/manufacturing/branch-cash-ledger-ui';
import { BranchStackParamList } from '../../navigation/types';
import { spacing } from '../../theme/design-tokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BOTTOM_NAV_SCROLL_PAD } from '../../features/nav/bottom-nav-tokens';

const emptySummary = (): CashLedgerSummary => ({
  releasedInLedger: 0,
  withBillers: 0,
  notInLedgerYet: 0,
  readyToDeposit: 0,
  todayCashSales: 0,
});

export function BranchFinanceHubScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const { branch } = useBranch();
  const { user } = useAuth();
  const permissions = getUserPermissions(user);
  const canApproveDeposits = mfgCanApproveCashDeposits(permissions);
  const isManagerDesk = getBranchNavProfile(permissions, branch?.deskRole) === 'manager';
  const theme = useTheme();
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [summary, setSummary] = useState<CashLedgerSummary>(emptySummary);
  const [billers, setBillers] = useState<CashDeskBillerRow[]>([]);
  const [bank, setBank] = useState(0);
  const [upi, setUpi] = useState(0);

  const loadBalances = useCallback(async () => {
    if (!branch?.id) return;
    setLoading(true);
    setLoadError(null);
    try {
      const from = monthStart();
      const to = todayIso();
      const [posRes, digitalRes] = await Promise.all([
        manufacturingApi.treasuryCashPosition(branch.id),
        manufacturingApi.branchDigitalLedger(from, to, branch.id),
      ]);
      const pos = unwrapData<{
        ledgerCashBalance?: number;
        physicalCashTotal?: number;
        availableCashForDeposit?: number;
        pendingTransferAmount?: number;
        unpostedCashSales?: number;
        todayCashSales?: number;
        cashSummary?: Partial<CashLedgerSummary>;
        cashDesk?: { billers?: CashDeskBillerRow[] };
      }>(posRes.data);
      const digital = unwrapData<{ bankBalance?: number; upiBalance?: number }>(digitalRes.data);
      const cs = pos.cashSummary;
      const released = Number(pos.ledgerCashBalance ?? cs?.releasedInLedger ?? 0);
      const pendingHold = Number(pos.pendingTransferAmount ?? 0);
      setSummary({
        releasedInLedger: released,
        withBillers: Number(cs?.withBillers ?? 0),
        notInLedgerYet: Number(cs?.notInLedgerYet ?? pos.unpostedCashSales ?? 0),
        readyToDeposit: Number(pos.availableCashForDeposit ?? cs?.readyToDeposit ?? 0),
        todayCashSales: Number(cs?.todayCashSales ?? pos.todayCashSales ?? 0),
        pendingDepositHold: pendingHold > 0 ? pendingHold : undefined,
        physicalCashTotal: Number(cs?.physicalCashTotal ?? pos.physicalCashTotal ?? 0) || undefined,
      });
      setBillers(pos.cashDesk?.billers ?? []);
      setBank(Number(digital.bankBalance ?? 0));
      setUpi(Number(digital.upiBalance ?? 0));
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not load balances');
    } finally {
      setLoading(false);
    }
  }, [branch?.id]);

  useFocusEffect(useCallback(() => { void loadBalances(); }, [loadBalances]));

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void loadBalances();
    });
    return () => sub.remove();
  }, [loadBalances]);

  const openCashLedger = useMemo(
    () => () => navigation.navigate('BranchCashLedger'),
    [navigation],
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + BOTTOM_NAV_SCROLL_PAD + spacing.lg }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={loadBalances} />}
      >
        <ManagerTabHeader
          title="Finance"
          subtitle="Manager · billers · total cash · bank deposit max"
          branchName={branch?.name}
        />

        <BranchFinanceCashSummary
          summary={summary}
          billers={billers}
          bank={bank}
          upi={upi}
          loadError={loadError}
          showCountersLink={isManagerDesk && summary.withBillers > 0}
          onOpenCounters={openCashLedger}
          onOpenCashLedger={openCashLedger}
        />

        <ManagerHubCardGrid
          items={[
            ...(canApproveDeposits
              ? [{
                  id: 'deposits',
                  title: 'Approve deposits',
                  description: 'Branch cash → bank',
                  icon: 'bank',
                  iconColor: '#1565C0',
                  onPress: () => navigation.navigate('BranchCashDeposits'),
                }]
              : []),
            {
              id: 'cash',
              title: 'Cash ledger',
              description: 'In / out & bank deposit',
              icon: 'cash',
              iconColor: MFG_DASH.sales,
              onPress: () => navigation.navigate('BranchCashLedger'),
            },
            {
              id: 'bank',
              title: 'Bank & UPI',
              description: 'Card, UPI & deposits',
              icon: 'bank-outline',
              iconColor: '#1565C0',
              onPress: () => navigation.navigate('BranchBankLedger'),
            },
            {
              id: 'day',
              title: 'Day book',
              description: 'Daily activity',
              icon: 'book-open-outline',
              iconColor: '#B8860B',
              onPress: () => navigation.navigate('BranchDayBook'),
            },
            {
              id: 'receipts',
              title: 'Receipts',
              description: 'Money in (posted)',
              icon: 'trending',
              iconColor: MFG_DASH.sales,
              onPress: () => navigation.navigate('BranchReceipts'),
            },
            {
              id: 'payments',
              title: 'Payments',
              description: 'Money out (posted)',
              icon: 'trending-down',
              iconColor: '#AD1457',
              onPress: () => navigation.navigate('BranchPayments'),
            },
            ...(!isManagerDesk
              ? [{
                  id: 'voucher',
                  title: 'Record voucher',
                  description: 'Manual receipt / payment',
                  icon: 'document' as const,
                  iconColor: '#5D4037',
                  onPress: () => navigation.navigate('BranchRecordVoucher'),
                }]
              : []),
            {
              id: 'exp',
              title: 'Expenses',
              description: 'Spends & approvals',
              icon: 'receipt',
              iconColor: '#AD1457',
              onPress: () => navigation.navigate('BranchExpenses'),
            },
          ]}
        />
      </ScrollView>
    </View>
  );
}
