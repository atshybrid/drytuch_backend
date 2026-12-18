import React, { useCallback, useMemo, useState } from 'react';
import { Alert, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  filterTreasuryMovements,
  sumTreasuryAmount,
  type MfgTreasuryMovementRow,
} from '@gumasta/common';
import { manufacturingApi } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useBranch } from '../../lib/branch-context';
import { useBranchTreasuryScope } from '../../hooks/use-branch-treasury-scope';
import { getUserPermissions, mfgCanApprovePayments } from '../../lib/branch-permissions';
import { formatInr } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import {
  TreasuryPeriodPicker,
  treasuryPeriodForPreset,
  type TreasuryPeriod,
} from '../../components/manufacturing/treasury-period-picker';
import { CashLedgerEntryCard } from '../../components/manufacturing/branch-cash-ledger-ui';
import { EmptyState, LoadingState } from '../../components/ui';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';

type Props = { mode: 'receipts' | 'payments' };

export function BranchReceiptsScreen() {
  return <BranchTreasuryMovementsScreen mode="receipts" />;
}

export function BranchPaymentsScreen() {
  return <BranchTreasuryMovementsScreen mode="payments" />;
}

export function BranchTreasuryMovementsScreen({ mode }: Props) {
  const { branch } = useBranch();
  const { retailBranchId, legalEntityId } = useBranchTreasuryScope();
  const { user } = useAuth();
  const perms = getUserPermissions(user);
  const canApproveCollections = mfgCanApprovePayments(perms);
  const [period, setPeriod] = useState<TreasuryPeriod>(() => treasuryPeriodForPreset('month'));
  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<MfgTreasuryMovementRow[]>([]);
  const [pending, setPending] = useState<Array<Record<string, unknown>>>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!retailBranchId) return;
    setLoading(true);
    try {
      const [bookRes, pendingRes] = await Promise.all([
        manufacturingApi.dayBook(period.from, period.to, retailBranchId, legalEntityId),
        mode === 'receipts' && canApproveCollections
          ? manufacturingApi.pendingSalePayments()
          : Promise.resolve(null),
      ]);
      const data = unwrapData<{ entries?: MfgTreasuryMovementRow[] }>(bookRes.data);
      const raw = (data.entries ?? []).map((e) => ({
        ...e,
        amount: Number(e.amount),
      })) as MfgTreasuryMovementRow[];
      setEntries(filterTreasuryMovements(raw, mode));
      if (pendingRes) {
        const p = unwrapData<{ payments?: Array<Record<string, unknown>> }>(pendingRes.data);
        setPending(p.payments ?? []);
      } else {
        setPending([]);
      }
    } catch {
      setEntries([]);
      setPending([]);
    } finally {
      setLoading(false);
    }
  }, [retailBranchId, legalEntityId, period.from, period.to, mode, canApproveCollections]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const total = useMemo(() => sumTreasuryAmount(entries), [entries]);

  const approvePending = async (paymentId: string) => {
    setBusyId(paymentId);
    try {
      await manufacturingApi.approveSalePayment(paymentId);
      await load();
    } catch (e: unknown) {
      Alert.alert('Could not approve', e instanceof Error ? e.message : 'Try again');
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !entries.length) return <LoadingState />;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
      contentContainerStyle={{ paddingBottom: spacing.xxl }}
    >
      <TreasuryPeriodPicker period={period} onChange={setPeriod} />

      <View style={{ marginHorizontal: spacing.lg, marginBottom: spacing.md }}>
        <Text style={{ fontSize: 11, fontWeight: '700', color: TRADE_DESK.muted, textTransform: 'uppercase' }}>
          {mode === 'receipts' ? 'Total receipts (posted)' : 'Total payments (posted)'}
        </Text>
        <Text style={{ fontSize: 28, fontWeight: '800', color: TRADE_DESK.text }}>{formatInr(total)}</Text>
        <Text style={{ fontSize: 12, color: TRADE_DESK.muted, marginTop: 4 }}>
          {branch?.name} · {entries.length} lines
        </Text>
      </View>

      {mode === 'receipts' && pending.length > 0 ? (
        <View
          style={{
            marginHorizontal: spacing.lg,
            marginBottom: spacing.md,
            padding: spacing.md,
            borderRadius: 12,
            backgroundColor: '#FEF3C7',
            borderWidth: 1,
            borderColor: '#FCD34D',
          }}
        >
          <Text style={{ fontWeight: '700', color: '#92400E' }}>
            {pending.length} collection(s) awaiting approval
          </Text>
          {pending.map((p) => {
            const id = String(p.id ?? '');
            return (
              <View
                key={id}
                style={{
                  marginTop: spacing.sm,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '600', color: '#78350F' }}>
                    {formatInr(Number(p.amount ?? 0))}
                  </Text>
                  <Text style={{ fontSize: 12, color: '#92400E' }} numberOfLines={1}>
                    {String(p.customerName ?? p.billNo ?? 'Sale')}
                  </Text>
                </View>
                {canApproveCollections ? (
                  <Text
                    onPress={() => void approvePending(id)}
                    style={{
                      fontWeight: '700',
                      color: TRADE_DESK.primary,
                      opacity: busyId === id ? 0.5 : 1,
                    }}
                  >
                    Approve
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {entries.length === 0 ? (
        <EmptyState title="No entries" message="Nothing posted in this period for this branch." />
      ) : (
        entries.map((e) => (
          <CashLedgerEntryCard
            key={e.id}
            entry={{
              id: e.id,
              entryDate: e.entryDate,
              direction: e.direction,
              amount: e.amount,
              balanceAfter: 0,
              sourceType: e.sourceType,
              refNo: e.refNo,
              narration: e.narration ?? e.accountLabel ?? e.bankLabel,
              ledgerTagLabel: e.ledgerTagLabel,
            }}
          />
        ))
      )}
    </ScrollView>
  );
}
