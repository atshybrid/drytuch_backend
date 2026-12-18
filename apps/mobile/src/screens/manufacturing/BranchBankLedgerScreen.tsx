import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { useBranchTreasuryScope } from '../../hooks/use-branch-treasury-scope';
import {
  TreasuryPeriodPicker,
  treasuryPeriodForPreset,
  type TreasuryPeriod,
} from '../../components/manufacturing/treasury-period-picker';
import { unwrapData } from '../../lib/unwrap';
import {
  BankAccountPicker,
  BankLedgerAppBar,
  BankLedgerEntryCard,
  BankLedgerHero,
  type BankLedgerEntryRow,
} from '../../components/manufacturing/branch-bank-ledger-ui';
import { EmptyState, LoadingState } from '../../components/ui';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';

type BankPick = { id: string; label: string; bankName: string };

export function BranchBankLedgerScreen() {
  const navigation = useNavigation();
  const { branch } = useBranch();
  const { retailBranchId, legalEntityId } = useBranchTreasuryScope();
  const [loading, setLoading] = useState(true);
  const [totalBalance, setTotalBalance] = useState(0);
  const [bankBalance, setBankBalance] = useState(0);
  const [upiBalance, setUpiBalance] = useState(0);
  const [periodIn, setPeriodIn] = useState(0);
  const [periodOut, setPeriodOut] = useState(0);
  const [entries, setEntries] = useState<BankLedgerEntryRow[]>([]);
  const [accounts, setAccounts] = useState<BankPick[]>([]);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [period, setPeriod] = useState<TreasuryPeriod>(() => treasuryPeriodForPreset('month'));

  const load = useCallback(
    async (forcedAccountId?: string | null) => {
      if (!retailBranchId) return;
      setLoading(true);
      try {
        const accRes = await manufacturingApi.listTreasuryBankAccountsForBranch(retailBranchId);
        const accData = unwrapData<{ accounts?: BankPick[] }>(accRes.data);
        const list = accData.accounts ?? [];
        setAccounts(list);
        const pick = forcedAccountId !== undefined ? forcedAccountId : accountId;
        if (forcedAccountId !== undefined) setAccountId(forcedAccountId);

        const ledgerRes = await manufacturingApi.branchDigitalLedger(
          period.from,
          period.to,
          retailBranchId,
          pick ?? undefined,
          legalEntityId,
        );
        const data = unwrapData<{
          totalBalance?: number;
          bankBalance?: number;
          upiBalance?: number;
          periodIn?: number;
          periodOut?: number;
          entries?: BankLedgerEntryRow[];
        }>(ledgerRes.data);
        setTotalBalance(Number(data.totalBalance ?? 0));
        setBankBalance(Number(data.bankBalance ?? 0));
        setUpiBalance(Number(data.upiBalance ?? 0));
        setPeriodIn(Number(data.periodIn ?? 0));
        setPeriodOut(Number(data.periodOut ?? 0));
        setEntries(data.entries ?? []);
      } catch {
        setEntries([]);
        setTotalBalance(0);
        setBankBalance(0);
        setUpiBalance(0);
      } finally {
        setLoading(false);
      }
    },
    [retailBranchId, legalEntityId, accountId, period.from, period.to],
  );

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (loading && !entries.length) {
    return (
      <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
        <BankLedgerAppBar branchName={branch?.name ?? 'Branch'} onBack={() => navigation.goBack()} />
        <LoadingState />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <BankLedgerAppBar branchName={branch?.name ?? 'Branch'} onBack={() => navigation.goBack()} />
      <ScrollView
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        contentContainerStyle={{ paddingBottom: spacing.xxl }}
      >
        <TreasuryPeriodPicker period={period} onChange={setPeriod} />
        <BankLedgerHero
          totalBalance={totalBalance}
          bankBalance={bankBalance}
          upiBalance={upiBalance}
          periodIn={periodIn}
          periodOut={periodOut}
        />

        <BankAccountPicker
          accounts={accounts}
          selectedId={accountId}
          onSelect={(id) => void load(id)}
        />

        <Text
          style={{
            marginHorizontal: spacing.lg,
            marginBottom: spacing.sm,
            fontSize: 13,
            fontWeight: '800',
            color: TRADE_DESK.text,
          }}
        >
          Transactions · this month
        </Text>
        {!entries.length ? (
          <EmptyState message="No UPI or card/bank entries in this period" />
        ) : (
          entries.map((e, i) => <BankLedgerEntryCard key={String(e.id ?? i)} entry={e} />)
        )}
      </ScrollView>
    </View>
  );
}
