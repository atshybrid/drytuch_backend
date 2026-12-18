import React, { useCallback, useMemo, useState } from 'react';
import { Alert, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { manufacturingApi } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useBranch } from '../../lib/branch-context';
import { useBranchTreasuryScope } from '../../hooks/use-branch-treasury-scope';
import { getUserPermissions, mfgCanBranchFinance } from '../../lib/branch-permissions';
import { getBranchNavProfile } from '../../lib/branch-tab-config';
import {
  TreasuryPeriodPicker,
  treasuryPeriodForPreset,
  type TreasuryPeriod,
} from '../../components/manufacturing/treasury-period-picker';
import { unwrapData } from '../../lib/unwrap';
import { BillerCountersSheet } from '../../components/branch-biller-counters-sheet';
import {
  CashLedgerAlerts,
  CashLedgerAppBar,
  CashLedgerEntryCard,
  CashLedgerBranchHeader,
  CashLedgerTransferFab,
  CashLedgerTransferSheet,
  CashLedgerPendingTransfer,
  CashLedgerHandoverFooter,
  type CashDeskAlert,
  type CashDeskBillerRow,
  type CashLedgerSummary,
} from '../../components/manufacturing/branch-cash-ledger-ui';
import { BranchCashFlowNote } from '../../components/manufacturing/branch-cash-flow-note';
import { useBranchCounterDesk } from '../../hooks/use-branch-counter-desk';
import { useManagerBillerCounters } from '../../hooks/use-manager-biller-counters';
import { useForcePendingCounterSheet } from '../../hooks/use-force-pending-counter-sheet';
import { counterApiMessage } from '../../lib/branch-counter-errors';
import { EmptyState, LoadingState } from '../../components/ui';
import { formatInr } from '../../lib/format';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';

type TreasuryBankRow = { id: string; label: string; bankName: string; accountNo?: string };

export function BranchCashLedgerScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { branch } = useBranch();
  const { retailBranchId, legalEntityId } = useBranchTreasuryScope();
  const permissions = getUserPermissions(user);
  const isManager = getBranchNavProfile(permissions, branch?.deskRole) === 'manager';
  const canFinance = mfgCanBranchFinance(permissions);
  const managerCounters = useManagerBillerCounters(isManager ? branch?.id : null);
  const { approveSettlement } = useBranchCounterDesk(branch?.id);

  const [loading, setLoading] = useState(true);
  const [busyCounterId, setBusyCounterId] = useState<string | null>(null);
  const [summary, setSummary] = useState<CashLedgerSummary>({
    releasedInLedger: 0,
    withBillers: 0,
    notInLedgerYet: 0,
    readyToDeposit: 0,
    todayCashSales: 0,
  });
  const [periodIn, setPeriodIn] = useState(0);
  const [periodOut, setPeriodOut] = useState(0);
  const [entries, setEntries] = useState<Array<Record<string, unknown>>>([]);
  const [transfers, setTransfers] = useState<Array<Record<string, unknown>>>([]);
  const [alerts, setAlerts] = useState<CashDeskAlert[]>([]);
  const [billers, setBillers] = useState<CashDeskBillerRow[]>([]);
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [bankAccounts, setBankAccounts] = useState<TreasuryBankRow[]>([]);
  const [bankAccountId, setBankAccountId] = useState<string | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);
  const [receiptUri, setReceiptUri] = useState<string | null>(null);
  const [countersOpen, setCountersOpen] = useState(false);
  useForcePendingCounterSheet(isManager, branch?.id, managerCounters, setCountersOpen);
  const [period, setPeriod] = useState<TreasuryPeriod>(() => treasuryPeriodForPreset('month'));

  const load = useCallback(async () => {
    if (!retailBranchId) return;
    setLoading(true);
    try {
      const [ledgerRes, transferRes, positionRes] = await Promise.all([
        manufacturingApi.cashLedger(
          'CASH',
          period.from,
          period.to,
          retailBranchId,
          undefined,
          legalEntityId,
        ),
        manufacturingApi.listCashTransfers({
          retailBranchId: retailBranchId!,
          status: 'PENDING_APPROVAL',
        }),
        manufacturingApi.treasuryCashPosition(retailBranchId!),
      ]);
      const data = unwrapData<{
        balance?: number;
        periodIn?: number;
        periodOut?: number;
        entries?: Array<Record<string, unknown>>;
      }>(ledgerRes.data);
      const tData = unwrapData<{ transfers?: Array<Record<string, unknown>> }>(transferRes.data);
      const pos = unwrapData<{
        ledgerCashBalance?: number;
        physicalCashTotal?: number;
        availableCashForDeposit?: number;
        unpostedCashSales?: number;
        todayCashSales?: number;
        pendingTransferAmount?: number;
        cashSummary?: Partial<CashLedgerSummary>;
        cashDesk?: {
          alerts?: CashDeskAlert[];
          billers?: CashDeskBillerRow[];
        };
        bankAccounts?: Array<{ id: string; label: string; bankName: string }>;
      }>(positionRes.data);

      const cs = pos.cashSummary;
      const pendingHold = Number(pos.pendingTransferAmount ?? 0);
      setSummary({
        releasedInLedger: Number(cs?.releasedInLedger ?? pos.ledgerCashBalance ?? data.balance ?? 0),
        withBillers: Number(cs?.withBillers ?? 0),
        notInLedgerYet: Number(cs?.notInLedgerYet ?? pos.unpostedCashSales ?? 0),
        readyToDeposit: Number(cs?.readyToDeposit ?? pos.availableCashForDeposit ?? 0),
        todayCashSales: Number(cs?.todayCashSales ?? pos.todayCashSales ?? 0),
        pendingDepositHold: pendingHold > 0 ? pendingHold : undefined,
        physicalCashTotal: Number(cs?.physicalCashTotal ?? pos.physicalCashTotal ?? 0) || undefined,
      });
      setPeriodIn(Number(data.periodIn ?? 0));
      setPeriodOut(Number(data.periodOut ?? 0));
      setEntries(data.entries ?? []);
      setTransfers(tData.transfers ?? []);
      setAlerts(pos.cashDesk?.alerts ?? []);
      setBillers(pos.cashDesk?.billers ?? []);
      let banks: TreasuryBankRow[] = (pos.bankAccounts ?? []).map((b) => ({
        id: b.id,
        label: b.label,
        bankName: b.bankName,
        accountNo: (b as { accountNo?: string }).accountNo,
      }));
      if (!banks.length && retailBranchId) {
        try {
          const bankRes = await manufacturingApi.listTreasuryBankAccountsForBranch(retailBranchId);
          const listed = unwrapData<{ accounts?: Array<Record<string, unknown>> }>(bankRes.data).accounts ?? [];
          banks = listed.map((b) => ({
            id: String(b.id),
            label: String(b.label ?? b.bankName ?? 'Bank'),
            bankName: String(b.bankName ?? ''),
            accountNo: b.accountNo != null ? String(b.accountNo) : undefined,
          }));
        } catch {
          /* keep empty */
        }
      }
      setBankAccounts(banks);
      setBankAccountId((prev) => {
        if (prev && banks.some((b) => b.id === prev)) return prev;
        const def = banks.find((b) => b.id) ?? banks[0];
        return def?.id ?? null;
      });
    } catch {
      setEntries([]);
      setTransfers([]);
      setAlerts([]);
      setBillers([]);
    } finally {
      setLoading(false);
    }
  }, [retailBranchId, legalEntityId, period.from, period.to]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const onReviewHandovers = useCallback(() => {
    void managerCounters.openSheet().then(() => setCountersOpen(true));
  }, [managerCounters.openSheet]);

  const pickReceipt = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', 'Allow photos to attach deposit receipt.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      quality: 0.75,
      mediaTypes: ['images'],
    });
    if (!result.canceled && result.assets[0]?.uri) setReceiptUri(result.assets[0].uri);
  };

  const onTransfer = async () => {
    if (!branch?.id) return;
    const n = Number(amount.replace(/,/g, ''));
    if (!n || n <= 0) {
      Alert.alert('Amount required', 'Enter cash amount to deposit to bank.');
      return;
    }
    if (bankAccounts.length && !bankAccountId) {
      Alert.alert('Select bank', 'Choose which company bank account receives this deposit.');
      return;
    }
    if (n > summary.readyToDeposit + 0.01) {
      Alert.alert(
        'Amount too high',
        `Available to transfer is ${formatInr(summary.readyToDeposit)}. Approve biller handovers or lower the amount.`,
      );
      return;
    }
    setBusy(true);
    try {
      let slipNote = '';
      if (receiptUri) {
        const up = await manufacturingApi.uploadExpenseReceipt({
          uri: receiptUri,
          name: `branch-deposit-${Date.now()}.jpg`,
          type: 'image/jpeg',
        });
        const doc = unwrapData<{ url?: string }>(up.data);
        if (doc.url) slipNote = `Slip: ${doc.url}`;
      }
      const noteParts = [notes.trim(), slipNote].filter(Boolean).join(' · ');
      const res = await manufacturingApi.createCashTransfer({
        retailBranchId: branch.id,
        amount: n,
        notes: noteParts || undefined,
        toAccount: 'BANK',
        bankAccountId: bankAccountId ?? undefined,
      });
      const body = unwrapData<{ message?: string; pendingApproval?: boolean }>(res.data);
      Alert.alert(
        body.pendingApproval ? 'Submitted' : 'Transferred',
        body.message ?? 'Cash transfer recorded.',
      );
      setAmount('');
      setNotes('');
      setReceiptUri(null);
      setTransferOpen(false);
      void load();
    } catch (e) {
      Alert.alert('Could not transfer', e instanceof Error ? e.message : 'Try again');
    } finally {
      setBusy(false);
    }
  };

  const pending = useMemo(() => {
    if (!retailBranchId) return [];
    return transfers.filter((x) => {
      if (String(x.approvalStatus) !== 'PENDING_APPROVAL') return false;
      const bid = String(x.retailBranchId ?? (x.retailBranch as { id?: string } | undefined)?.id ?? '');
      return !bid || bid === retailBranchId;
    });
  }, [transfers, retailBranchId]);

  const handoverPending = useMemo(() => {
    const rows = billers.filter((b) => b.needsManagerApproval);
    return {
      count: rows.length,
      amount: rows.reduce((s, b) => s + b.cashInDrawer, 0),
    };
  }, [billers]);

  const movementEntries = useMemo(() => {
    return entries.filter((e) => {
      const tag = String(e.ledgerTag ?? '');
      const st = String(e.sourceType ?? '');
      if (tag.startsWith('COUNTER_SHIFT')) return false;
      if (st.includes('COUNTER_SETTLEMENT')) return false;
      return true;
    });
  }, [entries]);

  if (loading && !entries.length) {
    return (
      <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
        <CashLedgerAppBar branchName={branch?.name ?? 'Branch'} onBack={() => navigation.goBack()} />
        <LoadingState />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <CashLedgerAppBar branchName={branch?.name ?? 'Branch'} onBack={() => navigation.goBack()} />
      <ScrollView
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        contentContainerStyle={{
          paddingBottom:
            spacing.xxl + (isManager && handoverPending.count > 0 ? 88 : 0) + (canFinance ? 72 : 0),
        }}
      >
        <TreasuryPeriodPicker period={period} onChange={setPeriod} />
        <CashLedgerBranchHeader
          summary={summary}
          billers={billers}
          showCountersLink={isManager}
          onOpenCounters={() => void managerCounters.openSheet().then(() => setCountersOpen(true))}
        />
        <BranchCashFlowNote />
        {alerts.length > 0 ? <CashLedgerAlerts alerts={alerts} /> : null}

        {pending.length ? (
          <View style={{ marginBottom: spacing.md }}>
            <Text
              style={{
                marginHorizontal: spacing.lg,
                marginBottom: spacing.sm,
                fontSize: 13,
                fontWeight: '800',
                color: TRADE_DESK.text,
              }}
            >
              Bank deposits · waiting for accounts on web ({pending.length})
            </Text>
            <Text
              style={{
                marginHorizontal: spacing.lg,
                marginBottom: spacing.sm,
                fontSize: 12,
                color: TRADE_DESK.muted,
                lineHeight: 17,
              }}
            >
              You record the transfer here; owner/accounts approves on Manufacturing web → Accounts → Cash transfers.
              Open Biller counters from the link above to approve handovers.
            </Text>
            {pending.map((tr) => (
              <CashLedgerPendingTransfer
                key={String(tr.id)}
                transferNo={String(tr.transferNo ?? '')}
                transferDate={String(tr.transferDate ?? '')}
                amount={Number(tr.amount ?? 0)}
              />
            ))}
          </View>
        ) : null}

        <Text
          style={{
            marginHorizontal: spacing.lg,
            marginBottom: spacing.sm,
            fontSize: 13,
            fontWeight: '800',
            color: TRADE_DESK.text,
          }}
        >
          Cash receipts · manager ledger
        </Text>
        <Text
          style={{
            marginHorizontal: spacing.lg,
            marginBottom: spacing.sm,
            fontSize: 11,
            color: TRADE_DESK.muted,
            lineHeight: 16,
          }}
        >
          This month: cash in {formatInr(periodIn)} · expense out {formatInr(periodOut)}. Manager safe:{' '}
          {formatInr(summary.releasedInLedger)} · deposit max: {formatInr(summary.readyToDeposit)}.
        </Text>
        {!movementEntries.length ? (
          <EmptyState
            message={
              summary.notInLedgerYet > 0
                ? 'No ledger lines yet — cash is still with billers or waiting for counter approval.'
                : 'No cash entries this month — UPI/card sales appear under Bank ledger.'
            }
          />
        ) : (
          [...movementEntries].reverse().map((e, i) => (
            <CashLedgerEntryCard key={String(e.id ?? i)} entry={e as Parameters<typeof CashLedgerEntryCard>[0]['entry']} />
          ))
        )}
      </ScrollView>

      {canFinance ? (
        <>
          <CashLedgerTransferFab
            onPress={() => setTransferOpen(true)}
            bottomInset={
              Math.max(insets.bottom, 16) + (isManager && handoverPending.count > 0 ? 72 : 0)
            }
          />
          <CashLedgerTransferSheet
            visible={transferOpen}
            onClose={() => !busy && setTransferOpen(false)}
            readyToDeposit={summary.readyToDeposit}
            ledgerCash={summary.releasedInLedger}
            bankAccounts={bankAccounts}
            bankAccountId={bankAccountId}
            onSelectBank={setBankAccountId}
            amount={amount}
            onAmountChange={setAmount}
            notes={notes}
            onNotesChange={setNotes}
            receiptUri={receiptUri}
            onPickReceipt={() => void pickReceipt()}
            onClearReceipt={() => setReceiptUri(null)}
            busy={busy}
            onSubmit={() => void onTransfer()}
          />
        </>
      ) : null}

      {isManager ? (
        <CashLedgerHandoverFooter
          pendingCount={handoverPending.count}
          pendingAmount={handoverPending.amount}
          onReview={onReviewHandovers}
        />
      ) : null}

      {isManager ? (
        <BillerCountersSheet
          visible={countersOpen}
          onClose={() => setCountersOpen(false)}
          scope={managerCounters.scope}
          counters={managerCounters.counters}
          pendingCount={managerCounters.pendingCount}
          loading={managerCounters.loading}
          onChangeScope={(s) => void managerCounters.changeScope(s)}
          actionBusyId={busyCounterId}
          onApprove={(id) => {
            setBusyCounterId(id);
            void approveSettlement(id, true, 'Approved from cash ledger')
              .then(async () => {
                Alert.alert('Handover approved', 'Cash moves to branch ledger. Biller can open today’s counter.');
                const left = await managerCounters.loadPendingCount();
                await managerCounters.changeScope('pending');
                if (left <= 0) setCountersOpen(false);
                void load();
              })
              .catch((e) => Alert.alert('Failed', counterApiMessage(e)))
              .finally(() => setBusyCounterId(null));
          }}
          onReject={(id) => {
            setBusyCounterId(id);
            void approveSettlement(id, false, 'Rejected from cash ledger')
              .then(() => {
                Alert.alert(
                  'Handover rejected',
                  'Counter is open again on the biller phone — they must recount cash and submit handover.',
                );
                void managerCounters.changeScope(managerCounters.scope);
                void load();
              })
              .catch((e) => Alert.alert('Failed', counterApiMessage(e)))
              .finally(() => setBusyCounterId(null));
          }}
        />
      ) : null}
    </View>
  );
}
