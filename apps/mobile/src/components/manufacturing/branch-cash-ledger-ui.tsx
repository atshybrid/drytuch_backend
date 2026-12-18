import React from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatInr } from '../../lib/format';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { MfgIcon } from '../mfg-icons';

const cardShadow = Platform.select({
  ios: { shadowColor: '#1F2A22', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8 },
  android: { elevation: 2 },
  default: {},
});

export function CashLedgerAppBar({
  branchName,
  onBack,
}: {
  branchName: string;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.appBar, { paddingTop: insets.top + spacing.sm }]}>
      <Pressable onPress={onBack} style={styles.appBarBack} hitSlop={10} accessibilityLabel="Go back">
        <View style={styles.backChevron}>
          <MfgIcon name="chevron-right" size={20} color={TRADE_DESK.text} />
        </View>
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={styles.appBarTitle}>Cash ledger</Text>
        <Text style={styles.appBarSub} numberOfLines={1}>{branchName}</Text>
      </View>
    </View>
  );
}

export type CashLedgerSummary = {
  releasedInLedger: number;
  withBillers: number;
  notInLedgerYet: number;
  readyToDeposit: number;
  todayCashSales: number;
  pendingDepositHold?: number;
  /** API physicalCashTotal — includes cash bills not in ledger yet when not in biller buckets */
  physicalCashTotal?: number;
};

export type CashDeskBillerRow = {
  operatorName: string;
  businessDate: string;
  status: string;
  cashInDrawer: number;
  cashSales: number;
  isStaleOpen: boolean;
  needsManagerApproval: boolean;
};

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

/** Cash ledger — branch total, released vs unsettled, biller breakdown. */
export function CashLedgerBranchHeader({
  summary,
  billers,
  onOpenCounters,
  showCountersLink,
}: {
  summary: CashLedgerSummary;
  billers: CashDeskBillerRow[];
  showCountersLink?: boolean;
  onOpenCounters?: () => void;
}) {
  const activeBillers = billers.filter((b) => b.cashInDrawer > 0);

  return (
    <View style={styles.heroWrap}>
      <CashLedgerCashOverview summary={summary} billers={billers} embedded />

      {activeBillers.length > 0 ? (
        <View style={styles.unsettledBlock}>
          <Text style={styles.unsettledTitle}>Biller breakdown</Text>
          {activeBillers.map((b, i) => (
            <View key={`${b.operatorName}-${b.businessDate}-${i}`} style={styles.unsettledRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.unsettledName}>{b.operatorName}</Text>
                <Text style={styles.unsettledMeta}>
                  {b.businessDate}
                  {b.needsManagerApproval ? ' · Approve handover' : b.status === 'OPEN' ? ' · Counter open' : ''}
                </Text>
              </View>
              <Text style={styles.unsettledAmt}>{formatInr(b.cashInDrawer)}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {summary.notInLedgerYet > 0 && summary.withBillers <= 0 ? (
        <View style={styles.notLedgerBanner}>
          <MfgIcon name="warning" size={18} color="#B45309" />
          <View style={{ flex: 1 }}>
            <Text style={styles.notLedgerTitle}>{formatInr(summary.notInLedgerYet)} cash sales not in ledger</Text>
            <Text style={styles.notLedgerMsg}>Approve biller handover to release to manager ledger.</Text>
          </View>
        </View>
      ) : null}

      {showCountersLink && onOpenCounters ? (
        <Pressable onPress={onOpenCounters} style={styles.countersLinkRow}>
          <MfgIcon name="wallet" size={18} color={TRADE_DESK.forest} />
          <Text style={styles.countersLinkText}>Approve handovers · biller counters</Text>
          <MfgIcon name="chevron-right" size={18} color={TRADE_DESK.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** @deprecated use CashLedgerBranchHeader */
export function CashLedgerManagerOverview(props: {
  summary: CashLedgerSummary;
  showCountersLink?: boolean;
  onOpenCounters?: () => void;
}) {
  return (
    <CashLedgerBranchHeader
      summary={props.summary}
      billers={[]}
      showCountersLink={props.showCountersLink}
      onOpenCounters={props.onOpenCounters}
    />
  );
}

/** Branch cash desk: manager + biller drawers (dashboard / treasury hub). */
export function CashLedgerCashOverview({
  summary,
  billers,
  embedded,
}: {
  summary: CashLedgerSummary;
  billers: CashDeskBillerRow[];
  embedded?: boolean;
}) {
  const managerCash = summary.releasedInLedger;
  const billerCash = summary.withBillers;
  const totalBranch = round2(
    summary.physicalCashTotal ?? managerCash + billerCash + Math.max(0, summary.notInLedgerYet - billerCash),
  );
  const pendingApproval = round2(
    billers.filter((b) => b.needsManagerApproval).reduce((s, b) => s + b.cashInDrawer, 0),
  );
  const openCounterCash = round2(
    billers
      .filter((b) => b.status === 'OPEN' && !b.needsManagerApproval)
      .reduce((s, b) => s + b.cashInDrawer, 0),
  );

  return (
    <View style={embedded ? styles.heroEmbedded : styles.heroWrap}>
      <View style={[styles.totalCard, cardShadow]}>
        <Text style={styles.totalEyebrow}>TOTAL PHYSICAL CASH AT BRANCH</Text>
        <Text style={styles.totalValue}>{formatInr(totalBranch)}</Text>
        <Text style={styles.totalHint}>Manager safe + biller counters · Bank & UPI are separate</Text>
        <Text style={styles.totalBreakdown}>
          {formatInr(managerCash)} manager + {formatInr(billerCash)} billers
          {summary.notInLedgerYet > 0.01 && totalBranch > round2(managerCash + billerCash) + 0.01
            ? ` + ${formatInr(summary.notInLedgerYet)} not in ledger yet`
            : ''}
        </Text>
      </View>

      <View style={styles.splitRow}>
        <View style={[styles.splitCard, cardShadow]}>
          <Text style={styles.splitLbl}>With branch manager</Text>
          <Text style={styles.splitSub}>Count this in your safe · already in cash ledger</Text>
          <Text style={[styles.splitVal, { color: TRADE_DESK.forest }]}>{formatInr(managerCash)}</Text>
        </View>
        <View style={[styles.splitCard, cardShadow]}>
          <Text style={styles.splitLbl}>With billers</Text>
          <Text style={styles.splitSub}>At counter until you approve handover</Text>
          <Text style={[styles.splitVal, { color: '#B45309' }]}>{formatInr(billerCash)}</Text>
          {pendingApproval > 0 ? (
            <Text style={styles.splitFootPending}>
              Approve handover: {formatInr(pendingApproval)}
            </Text>
          ) : openCounterCash > 0 ? (
            <Text style={styles.splitFoot}>Open counters: {formatInr(openCounterCash)}</Text>
          ) : null}
        </View>
      </View>

      <View style={[styles.depositCard, cardShadow]}>
        <Text style={styles.depositLbl}>Can deposit to bank (max)</Text>
        <Text style={styles.depositSub}>
          Manager safe + cash bills not in ledger yet · pending deposit requests reduce this
        </Text>
        <Text style={styles.depositVal}>{formatInr(summary.readyToDeposit)}</Text>
        {summary.pendingDepositHold != null && summary.pendingDepositHold > 0 ? (
          <Text style={styles.depositHold}>
            {formatInr(summary.pendingDepositHold)} held for pending deposit approval
          </Text>
        ) : null}
        {billerCash > 0 ? (
          <Text style={styles.depositHold}>
            Biller cash is not spendable here — approve handover first.
          </Text>
        ) : null}
      </View>

      {summary.notInLedgerYet > 0 ? (
        <View style={styles.notLedgerBanner}>
          <MfgIcon name="warning" size={18} color="#B45309" />
          <View style={{ flex: 1 }}>
            <Text style={styles.notLedgerTitle}>Cash sales not in ledger yet — {formatInr(summary.notInLedgerYet)}</Text>
            <Text style={styles.notLedgerMsg}>
              Billers must close counter; you approve handover. Then cash moves to manager ledger.
            </Text>
          </View>
        </View>
      ) : null}

      <View style={styles.todaySalesRow}>
        <Text style={styles.todaySalesLbl}>Today cash bills (report)</Text>
        <Text style={styles.todaySalesVal}>{formatInr(summary.todayCashSales)}</Text>
      </View>
    </View>
  );
}

/** @deprecated use CashLedgerCashOverview */
export function CashLedgerSummaryBoard({ summary }: { summary: CashLedgerSummary }) {
  return <CashLedgerCashOverview summary={summary} billers={[]} />;
}

export function CashLedgerMonthFlow({ periodIn, periodOut }: { periodIn: number; periodOut: number }) {
  return (
    <View style={styles.monthFlow}>
      <Text style={styles.monthFlowTitle}>This month in ledger</Text>
      <View style={styles.heroSideRow}>
        <View style={[styles.heroSide, cardShadow]}>
          <MfgIcon name="trending" size={20} color={TRADE_DESK.forest} />
          <Text style={styles.heroSideValue}>{formatInr(periodIn)}</Text>
          <Text style={styles.heroSideLbl}>Cash in</Text>
        </View>
        <View style={[styles.heroSide, cardShadow]}>
          <MfgIcon name="trending-down" size={20} color={TRADE_DESK.earth} />
          <Text style={styles.heroSideValue}>{formatInr(periodOut)}</Text>
          <Text style={styles.heroSideLbl}>Cash out</Text>
        </View>
      </View>
    </View>
  );
}

export type CashDeskAlert = {
  id: string;
  tone: 'danger' | 'warning' | 'info';
  title: string;
  message: string;
  amount?: number;
};

export function CashLedgerAlerts({ alerts }: { alerts: CashDeskAlert[] }) {
  if (!alerts.length) return null;
  const toneStyle = (tone: CashDeskAlert['tone']) => {
    if (tone === 'danger') return { bg: '#FEF2F2', border: '#FECACA', icon: '#DC2626' };
    if (tone === 'warning') return { bg: '#FFFBEB', border: '#FDE68A', icon: '#B45309' };
    return { bg: '#F0F7F2', border: TRADE_DESK.forestMuted, icon: TRADE_DESK.forest };
  };

  return (
    <View style={styles.alertSection}>
      <Text style={styles.sectionTitle}>Attention</Text>
      {alerts.slice(0, 5).map((a) => {
        const t = toneStyle(a.tone);
        return (
          <View key={a.id} style={[styles.alertCard, { backgroundColor: t.bg, borderColor: t.border }]}>
            <MfgIcon name={a.tone === 'danger' ? 'warning' : 'info'} size={20} color={t.icon} />
            <View style={{ flex: 1 }}>
              <Text style={styles.alertTitle}>{a.title}</Text>
              <Text style={styles.alertMsg}>{a.message}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function CashLedgerHandoverFooter({
  pendingCount,
  pendingAmount,
  onReview,
}: {
  pendingCount: number;
  pendingAmount: number;
  onReview: () => void;
}) {
  if (pendingCount <= 0) return null;
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.stickyFooter, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
      <Pressable onPress={onReview} style={styles.stickyFooterBtn}>
        <View style={{ flex: 1 }}>
          <Text style={styles.stickyFooterTitle}>Review biller handovers</Text>
          <Text style={styles.stickyFooterSub}>
            {pendingCount} pending · {formatInr(pendingAmount)} to release to ledger
          </Text>
        </View>
        <MfgIcon name="chevron-right" size={22} color="#fff" />
      </Pressable>
    </View>
  );
}

export function CashLedgerBillerSection({
  billers,
  totalWithBillers,
}: {
  billers: CashDeskBillerRow[];
  totalWithBillers?: number;
}) {
  const statusLabel = (b: CashDeskBillerRow) => {
    if (b.isStaleOpen) return 'Day ended — counter not closed';
    if (b.needsManagerApproval) return 'Handover — approve to release cash';
    if (b.status === 'OPEN') return 'Counter open today';
    return b.status.replace(/_/g, ' ');
  };

  const total = totalWithBillers ?? billers.reduce((s, b) => s + b.cashInDrawer, 0);

  return (
    <View style={styles.billerSection}>
      <Text style={styles.sectionTitle}>Biller-wise cash</Text>
      <Text style={styles.billerSectionSub}>
        Each row is cash still with that biller (drawer). Approve handover to add it to manager ledger.
      </Text>
      {!billers.length ? (
        <View style={styles.billerEmpty}>
          <Text style={styles.billerEmptyText}>No open counters or pending handovers — all cash is with manager ledger.</Text>
        </View>
      ) : (
        <>
          {billers.map((b, i) => (
            <View
              key={`${b.operatorName}-${b.businessDate}-${i}`}
              style={[
                styles.billerRow,
                cardShadow,
                b.needsManagerApproval && styles.billerRowPending,
                b.isStaleOpen && styles.billerRowStale,
              ]}
            >
              <View style={styles.billerAvatar}>
                <Text style={styles.billerAvatarText}>{b.operatorName.slice(0, 1)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.billerName}>{b.operatorName}</Text>
                <Text style={styles.billerMeta}>{b.businessDate} · {statusLabel(b)}</Text>
                <Text style={styles.billerSales}>Shift cash sales {formatInr(b.cashSales)}</Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <Text style={styles.billerAmt}>{formatInr(b.cashInDrawer)}</Text>
                <Text style={styles.billerAmtLbl}>in counter</Text>
                {b.needsManagerApproval ? (
                  <View style={styles.billerPendingBadge}>
                    <Text style={styles.billerPendingBadgeText}>Approve</Text>
                  </View>
                ) : null}
              </View>
            </View>
          ))}
          <View style={styles.billerTotalRow}>
            <Text style={styles.billerTotalLbl}>Total with all billers</Text>
            <Text style={styles.billerTotalVal}>{formatInr(total)}</Text>
          </View>
        </>
      )}
    </View>
  );
}

export function CashLedgerInfoBanner({
  todayCashSales,
  unpostedCash,
}: {
  todayCashSales: number;
  unpostedCash: number;
}) {
  if (unpostedCash <= 0 && todayCashSales <= 0) return null;
  const lines: string[] = [];
  if (todayCashSales > 0) {
    lines.push(`Today’s cash bills total ${formatInr(todayCashSales)} (sales report).`);
  }
  if (unpostedCash > 0) {
    lines.push(
      `${formatInr(unpostedCash)} collected but not in this ledger yet — approve biller counter settlement, or older bills need finance sync.`,
    );
  } else if (todayCashSales > 0) {
    lines.push('Each approved cash sale is already on this ledger; handover only closes the counter shift.');
  }
  return (
    <View style={styles.infoBanner}>
      <MfgIcon name="info" size={18} color={TRADE_DESK.forest} />
      <Text style={styles.infoBannerText}>{lines.join(' ')}</Text>
    </View>
  );
}

export function CashLedgerPositionStrip({
  availableDeposit,
  unreleasedCounter,
  deferredCash,
  unpostedCash,
  pendingHandover,
}: {
  availableDeposit: number;
  unreleasedCounter: number;
  deferredCash: number;
  unpostedCash?: number;
  pendingHandover: number;
}) {
  const chips: Array<{ label: string; value: string; accent?: boolean }> = [
    { label: 'Ready to deposit', value: formatInr(availableDeposit), accent: true },
    { label: 'At counters', value: formatInr(unreleasedCounter) },
  ];
  if (deferredCash > 0) chips.push({ label: 'Unreleased sales', value: formatInr(deferredCash) });
  const notInLedger = Math.max(0, (unpostedCash ?? 0) - deferredCash);
  if (notInLedger > 0) chips.push({ label: 'Not in ledger yet', value: formatInr(notInLedger) });
  if (pendingHandover > 0) chips.push({ label: 'Handover pending', value: formatInr(pendingHandover) });

  return (
    <View style={styles.strip}>
      {chips.map((c) => (
        <View key={c.label} style={[styles.stripChip, c.accent && styles.stripChipAccent]}>
          <Text style={styles.stripChipLbl}>{c.label}</Text>
          <Text style={[styles.stripChipVal, c.accent && styles.stripChipValAccent]}>{c.value}</Text>
        </View>
      ))}
    </View>
  );
}

export function CashLedgerTransferFab({
  onPress,
  bottomInset = 24,
}: {
  onPress: () => void;
  bottomInset?: number;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.transferFab,
        { bottom: bottomInset },
        pressed && { opacity: 0.92, transform: [{ scale: 0.98 }] },
      ]}
      accessibilityRole="button"
      accessibilityLabel="Transfer fund to bank"
    >
      <MfgIcon name="bank" size={22} color="#fff" />
      <Text style={styles.transferFabText}>Transfer fund</Text>
    </Pressable>
  );
}

export function CashLedgerTransferSheet({
  visible,
  onClose,
  readyToDeposit,
  ledgerCash,
  bankAccounts,
  bankAccountId,
  onSelectBank,
  amount,
  onAmountChange,
  notes,
  onNotesChange,
  receiptUri,
  onPickReceipt,
  onClearReceipt,
  busy,
  onSubmit,
}: {
  visible: boolean;
  onClose: () => void;
  readyToDeposit: number;
  ledgerCash: number;
  bankAccounts: Array<{ id: string; label: string; bankName: string; accountNo?: string }>;
  bankAccountId: string | null;
  onSelectBank: (id: string) => void;
  amount: string;
  onAmountChange: (v: string) => void;
  notes: string;
  onNotesChange: (v: string) => void;
  receiptUri: string | null;
  onPickReceipt: () => void;
  onClearReceipt: () => void;
  busy: boolean;
  onSubmit: () => void;
}) {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, Platform.OS === 'android' ? 28 : 20);
  const amountN = Number(amount.replace(/,/g, ''));
  const needsBankPick = bankAccounts.length > 0;
  const canSubmit = !busy && amountN > 0 && (!needsBankPick || Boolean(bankAccountId));

  const onPressSubmit = () => {
    if (canSubmit) {
      onSubmit();
      return;
    }
    if (busy) return;
    if (amountN <= 0) {
      Alert.alert('Amount required', 'Enter the cash amount you deposited to the bank.');
      return;
    }
    if (needsBankPick && !bankAccountId) {
      Alert.alert('Select bank', 'Tap a company bank account above before submitting.');
      return;
    }
    Alert.alert(
      'Cannot submit',
      'Check amount and bank account. If no banks show, add them on web: Accounts → Bank accounts, then link to this branch.',
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.sheetBg} onPress={onClose}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.sheetKeyboard}
        >
          <Pressable style={styles.sheetCard} onPress={(e) => e.stopPropagation()}>
            <View style={styles.sheetHandle} />
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetScrollContent}
            >
              <Text style={styles.sheetTitle}>Transfer to bank</Text>
              <Text style={styles.sheetSub}>
                Max = manager safe minus pending deposit requests. Approved expenses already reduced safe. Owner /
                accounts must approve before cash OUT and bank IN post.
              </Text>

          <View style={styles.transferHero}>
            <Text style={styles.transferHeroLbl}>Can deposit to bank (max)</Text>
            <Text style={styles.transferHeroAmt}>{formatInr(readyToDeposit)}</Text>
            <Text style={styles.transferHeroMeta}>Manager safe in ledger · {formatInr(ledgerCash)}</Text>
            {readyToDeposit > 0 ? (
              <Pressable
                onPress={() => onAmountChange(String(Math.floor(readyToDeposit)))}
                style={styles.transferUseAll}
              >
                <Text style={styles.transferUseAllText}>Use full amount</Text>
              </Pressable>
            ) : null}
          </View>

          <Text style={styles.sheetSectionLbl}>Company bank account</Text>
          {bankAccounts.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 88 }}>
              <View style={styles.bankChipRow}>
                {bankAccounts.map((b) => {
                  const on = bankAccountId === b.id;
                  return (
                    <Pressable
                      key={b.id}
                      onPress={() => onSelectBank(b.id)}
                      style={[styles.bankChip, on && styles.bankChipOn]}
                    >
                      <Text style={[styles.bankChipTitle, on && styles.bankChipTitleOn]} numberOfLines={1}>
                        {b.label}
                      </Text>
                      <Text style={[styles.bankChipSub, on && styles.bankChipSubOn]} numberOfLines={1}>
                        {b.bankName}
                        {b.accountNo ? ` · ·${b.accountNo.slice(-4)}` : ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          ) : (
            <Text style={styles.bankMissing}>
              No bank accounts linked. Add banks in web ERP → Accounts → Bank accounts, then link to this branch.
            </Text>
          )}

          <TextInput
            value={amount}
            onChangeText={onAmountChange}
            placeholder="Amount (₹)"
            keyboardType="decimal-pad"
            placeholderTextColor={TRADE_DESK.meta}
            style={styles.input}
          />
          <TextInput
            value={notes}
            onChangeText={onNotesChange}
            placeholder="UTR / reference (optional now)"
            placeholderTextColor={TRADE_DESK.meta}
            style={styles.input}
          />

          <Pressable onPress={onPickReceipt} style={styles.receiptBtn}>
            <MfgIcon name="document" size={20} color={TRADE_DESK.forest} />
            <Text style={styles.receiptBtnText}>
              {receiptUri ? 'Deposit receipt attached — tap to change' : 'Upload deposit receipt (photo)'}
            </Text>
          </Pressable>
          {receiptUri ? (
            <View style={styles.receiptPreviewRow}>
              <Image source={{ uri: receiptUri }} style={styles.receiptThumb} />
              <Pressable onPress={onClearReceipt} hitSlop={8}>
                <Text style={styles.receiptClear}>Remove</Text>
              </Pressable>
            </View>
          ) : null}
            </ScrollView>

            <View style={[styles.sheetFooter, { paddingBottom: bottomPad }]}>
              <Pressable
                onPress={onPressSubmit}
                disabled={busy}
                accessibilityState={{ disabled: !canSubmit }}
                style={({ pressed }) => [
                  styles.depositBtn,
                  !canSubmit && styles.depositBtnDisabled,
                  pressed && canSubmit && { opacity: 0.9 },
                ]}
              >
                <Text style={styles.depositBtnText}>{busy ? 'Submitting…' : 'Submit transfer request'}</Text>
                <MfgIcon name="chevron-right" size={18} color="#fff" />
              </Pressable>
              <Pressable onPress={onClose} style={styles.sheetCancel} disabled={busy}>
                <Text style={styles.sheetCancelText}>Cancel</Text>
              </Pressable>
            </View>
          </Pressable>
        </KeyboardAvoidingView>
      </Pressable>
    </Modal>
  );
}

/** @deprecated Use CashLedgerTransferFab + CashLedgerTransferSheet */
export function CashLedgerDepositCard({
  bankAccounts,
  bankAccountId,
  onSelectBank,
  amount,
  onAmountChange,
  notes,
  onNotesChange,
  busy,
  onSubmit,
}: {
  bankAccounts: Array<{ id: string; label: string; bankName: string }>;
  bankAccountId: string | null;
  onSelectBank: (id: string) => void;
  amount: string;
  onAmountChange: (v: string) => void;
  notes: string;
  onNotesChange: (v: string) => void;
  busy: boolean;
  onSubmit: () => void;
}) {
  return (
    <View style={[styles.depositCard, cardShadow]}>
      <View style={styles.depositHead}>
        <MfgIcon name="bank" size={22} color={TRADE_DESK.forest} />
        <View style={{ flex: 1 }}>
          <Text style={styles.depositTitle}>Deposit to bank</Text>
          <Text style={styles.depositSub}>Owner / accounts approves · ledger posts on approval</Text>
        </View>
      </View>
      {bankAccounts.length ? (
        <View style={styles.bankList}>
          {bankAccounts.map((b) => {
            const selected = bankAccountId === b.id;
            return (
              <Pressable
                key={b.id}
                onPress={() => onSelectBank(b.id)}
                style={[styles.bankRow, selected && styles.bankRowOn]}
              >
                <Text style={styles.bankRowTitle}>{b.label}</Text>
                <Text style={styles.bankRowSub}>{b.bankName}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Text style={styles.bankMissing}>Add a company bank account in web ERP → Accounts.</Text>
      )}
      <TextInput
        value={amount}
        onChangeText={onAmountChange}
        placeholder="Amount (₹)"
        keyboardType="decimal-pad"
        placeholderTextColor={TRADE_DESK.meta}
        style={styles.input}
      />
      <TextInput
        value={notes}
        onChangeText={onNotesChange}
        placeholder="Reference / notes (optional)"
        placeholderTextColor={TRADE_DESK.meta}
        style={styles.input}
      />
      <Pressable
        onPress={onSubmit}
        disabled={busy}
        style={({ pressed }) => [styles.depositBtn, (pressed || busy) && { opacity: 0.85 }]}
      >
        <Text style={styles.depositBtnText}>{busy ? 'Please wait…' : 'Request cash → bank'}</Text>
        <MfgIcon name="chevron-right" size={18} color="#fff" />
      </Pressable>
    </View>
  );
}

export type CashLedgerEntryRow = {
  id?: string;
  entryDate?: string;
  sourceType?: string;
  ledgerTag?: string;
  ledgerTagLabel?: string;
  receiptKindLabel?: string;
  billNo?: string | null;
  customerName?: string | null;
  collectedByName?: string | null;
  managerPostedByName?: string | null;
  billerShiftDate?: string | null;
  counterSessionId?: string | null;
  narration?: string;
  refNo?: string;
  amount?: number;
  direction?: string;
};

export function CashLedgerEntryCard({ entry }: { entry: CashLedgerEntryRow }) {
  const isIn = String(entry.direction ?? '').toUpperCase() === 'IN';
  const date = String(entry.entryDate ?? '').slice(0, 10);
  const kind = entry.receiptKindLabel ?? entry.ledgerTagLabel ?? 'Cash';
  const amount = Math.abs(Number(entry.amount ?? 0));
  const receiptRef = entry.refNo ? `Rcpt ${entry.refNo}` : null;
  const billRef = entry.billNo ? `Bill ${entry.billNo}` : null;
  const fromBiller = entry.collectedByName ? `From biller · ${entry.collectedByName}` : null;
  const managerLine = entry.managerPostedByName
    ? `Manager ledger · ${entry.managerPostedByName}`
    : 'Manager ledger';
  const customer = entry.customerName ? `Customer · ${entry.customerName}` : null;

  return (
    <View style={[styles.entryCard, cardShadow]}>
      <View style={[styles.entryAccent, { backgroundColor: isIn ? TRADE_DESK.forest : TRADE_DESK.earth }]} />
      <View style={styles.entryBody}>
        <View style={styles.entryTop}>
          <View style={[styles.entryIcon, { backgroundColor: isIn ? TRADE_DESK.heroBg : '#FFF4E6' }]}>
            <MfgIcon name={isIn ? 'cash' : 'wallet'} size={18} color={isIn ? TRADE_DESK.forest : TRADE_DESK.earth} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.entryDate}>{date}</Text>
            <View style={styles.entryTagSale}>
              <Text style={styles.entryTagSaleText}>{kind}</Text>
            </View>
            {fromBiller ? <Text style={styles.entryMetaLine}>{fromBiller}</Text> : null}
            {billRef || receiptRef ? (
              <Text style={styles.entryMetaLine}>
                {[billRef, receiptRef].filter(Boolean).join(' · ')}
              </Text>
            ) : null}
            {customer ? <Text style={styles.entryMetaLine} numberOfLines={1}>{customer}</Text> : null}
            <Text style={styles.entryManagerLine}>{managerLine}</Text>
            {entry.narration ? (
              <Text style={styles.entryLabel} numberOfLines={2}>{String(entry.narration)}</Text>
            ) : null}
          </View>
          <Text style={[styles.entryAmount, { color: isIn ? TRADE_DESK.forest : TRADE_DESK.earth }]}>
            {isIn ? '+' : '−'}{formatInr(amount)}
          </Text>
        </View>
      </View>
    </View>
  );
}

export function CashLedgerPendingTransfer({
  transferNo,
  transferDate,
  amount,
}: {
  transferNo: string;
  transferDate: string;
  amount: number;
}) {
  return (
    <View style={[styles.pendingCard, cardShadow]}>
      <View>
        <Text style={styles.pendingNo}>{transferNo}</Text>
        <Text style={styles.pendingDate}>{transferDate}</Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <Text style={styles.pendingAmt}>{formatInr(amount)}</Text>
        <View style={styles.pendingBadge}>
          <Text style={styles.pendingBadgeText}>Accounts · web approval</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  appBar: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    backgroundColor: TRADE_DESK.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: TRADE_DESK.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  appBarBack: { padding: 4 },
  backChevron: { transform: [{ rotate: '180deg' }] },
  appBarTitle: { fontSize: 20, fontWeight: '800', color: TRADE_DESK.text },
  appBarSub: { fontSize: 12, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 2 },
  heroWrap: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.md },
  heroEmbedded: { gap: spacing.md },
  totalCard: {
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 20,
    padding: spacing.lg,
  },
  totalEyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: 'rgba(255,255,255,0.75)' },
  totalValue: { fontSize: 32, fontWeight: '800', color: '#fff', marginTop: 4 },
  totalHint: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.85)', marginTop: 6, lineHeight: 17 },
  totalBreakdown: { fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.9)', marginTop: 8 },
  splitRow: { flexDirection: 'row', gap: spacing.sm },
  splitCard: {
    flex: 1,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  splitLbl: { fontSize: 11, fontWeight: '800', color: TRADE_DESK.text },
  splitSub: { fontSize: 10, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 2 },
  splitVal: { fontSize: 20, fontWeight: '800', marginTop: 8 },
  splitFoot: { fontSize: 10, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 6 },
  splitFootPending: { fontSize: 10, fontWeight: '700', color: '#B45309', marginTop: 6 },
  depositCard: {
    backgroundColor: '#EFF6FF',
    borderRadius: 16,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  depositLbl: { fontSize: 11, fontWeight: '800', color: '#1E3A8A' },
  depositSub: { fontSize: 10, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 2 },
  depositVal: { fontSize: 24, fontWeight: '800', color: '#1E3A8A', marginTop: 8 },
  depositHold: { fontSize: 10, fontWeight: '600', color: '#1D4ED8', marginTop: 6, lineHeight: 15 },
  notLedgerBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 14,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  notLedgerTitle: { fontSize: 12, fontWeight: '800', color: '#92400E' },
  notLedgerMsg: { fontSize: 11, fontWeight: '600', color: '#78350F', marginTop: 4, lineHeight: 16 },
  todaySalesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  todaySalesLbl: { fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted },
  todaySalesVal: { fontSize: 14, fontWeight: '800', color: TRADE_DESK.text },
  countersLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: 14,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  countersLinkText: { flex: 1, fontSize: 14, fontWeight: '800', color: TRADE_DESK.text },
  cashStatusStack: { gap: spacing.sm },
  cashStatusRow: {
    marginHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 16,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  cashStatusIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.heroBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cashStatusLbl: { fontSize: 13, fontWeight: '800', color: TRADE_DESK.text },
  cashStatusSub: { fontSize: 11, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 2 },
  cashStatusAmt: { fontSize: 16, fontWeight: '800', color: TRADE_DESK.forest, fontVariant: ['tabular-nums'] },
  readyDepositChip: {
    marginHorizontal: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.heroBg,
    borderWidth: 1,
    borderColor: TRADE_DESK.forestMuted,
  },
  readyDepositLbl: { fontSize: 12, fontWeight: '700', color: TRADE_DESK.forest },
  readyDepositVal: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.forestDeep },
  unsettledBlock: {
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    borderRadius: 16,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  unsettledTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: TRADE_DESK.muted,
    marginBottom: spacing.sm,
  },
  unsettledRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: TRADE_DESK.border,
  },
  unsettledName: { fontSize: 14, fontWeight: '700', color: TRADE_DESK.text },
  unsettledMeta: { fontSize: 11, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 2 },
  unsettledAmt: { fontSize: 15, fontWeight: '800', color: '#B45309' },
  entryMetaLine: { fontSize: 12, fontWeight: '600', color: TRADE_DESK.textSecondary, marginTop: 3 },
  entryManagerLine: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.muted, marginTop: 4 },
  heroMain: {
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 20,
    padding: spacing.lg,
  },
  heroEyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: 'rgba(255,255,255,0.75)' },
  heroValue: { fontSize: 32, fontWeight: '800', color: '#fff', marginTop: 4 },
  heroMeta: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.8)', marginTop: 6 },
  heroSideRow: { flexDirection: 'row', gap: spacing.md },
  heroSide: {
    flex: 1,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    gap: 4,
  },
  heroSideValue: { fontSize: 16, fontWeight: '800', color: TRADE_DESK.text },
  heroSideLbl: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.muted },
  strip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  stripChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  stripChipAccent: { backgroundColor: TRADE_DESK.heroBg, borderColor: TRADE_DESK.forestMuted },
  stripChipLbl: { fontSize: 10, fontWeight: '700', color: TRADE_DESK.muted },
  stripChipVal: { fontSize: 13, fontWeight: '800', color: TRADE_DESK.text, marginTop: 2 },
  stripChipValAccent: { color: TRADE_DESK.forest },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: 12,
    backgroundColor: '#F0F7F2',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.forestMuted,
  },
  infoBannerText: { flex: 1, fontSize: 12, lineHeight: 17, color: TRADE_DESK.textSecondary, fontWeight: '500' },
  depositCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    padding: spacing.lg,
    borderRadius: 18,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  depositHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  depositTitle: { fontSize: 16, fontWeight: '800', color: TRADE_DESK.text },
  depositSub: { fontSize: 11, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 2 },
  bankList: { marginTop: spacing.md, gap: 8 },
  bankRow: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    backgroundColor: TRADE_DESK.bg,
  },
  bankRowOn: { borderColor: TRADE_DESK.forest, backgroundColor: TRADE_DESK.heroBg },
  bankRowTitle: { fontWeight: '700', color: TRADE_DESK.text },
  bankRowSub: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 2 },
  bankMissing: { marginTop: spacing.md, fontSize: 12, color: TRADE_DESK.muted, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    borderRadius: 12,
    padding: 12,
    marginTop: spacing.sm,
    color: TRADE_DESK.text,
    backgroundColor: TRADE_DESK.bg,
    fontWeight: '600',
  },
  depositBtnDisabled: { opacity: 0.5 },
  depositBtn: {
    marginTop: spacing.md,
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  depositBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  entryCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  entryAccent: { width: 4 },
  entryBody: { flex: 1, padding: spacing.md },
  entryTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  entryIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entryDate: { fontSize: 10, fontWeight: '700', color: TRADE_DESK.muted },
  entryTagSale: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: TRADE_DESK.heroBg,
  },
  entryTagSaleText: { fontSize: 10, fontWeight: '800', color: TRADE_DESK.forest },
  entryTagHandover: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#FFF4E6',
  },
  entryTagHandoverText: { fontSize: 10, fontWeight: '800', color: '#B45309' },
  entryLabel: { fontSize: 12, fontWeight: '600', color: TRADE_DESK.textSecondary, marginTop: 4 },
  entryAmount: { fontSize: 14, fontWeight: '800' },
  pendingCard: {
    marginHorizontal: spacing.lg,
    marginBottom: 8,
    padding: 14,
    borderRadius: 14,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pendingNo: { fontWeight: '800', color: TRADE_DESK.text },
  pendingDate: { color: TRADE_DESK.muted, fontSize: 12, marginTop: 2 },
  pendingAmt: { fontWeight: '800', color: TRADE_DESK.forest },
  pendingBadge: {
    backgroundColor: '#FFF8E6',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  pendingBadgeText: { fontSize: 9, fontWeight: '800', color: '#B8860B' },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  summaryTile: {
    width: '31%',
    minWidth: 100,
    flexGrow: 1,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 14,
    padding: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  summaryDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 6 },
  summaryTileLbl: { fontSize: 9, fontWeight: '800', color: TRADE_DESK.muted, textTransform: 'uppercase' },
  summaryTileVal: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.text, marginTop: 2 },
  summaryTileHint: { fontSize: 9, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 4 },
  monthFlow: { paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  monthFlowTitle: { fontSize: 13, fontWeight: '800', color: TRADE_DESK.text, marginBottom: spacing.sm },
  sectionTitle: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    fontSize: 13,
    fontWeight: '800',
    color: TRADE_DESK.text,
  },
  alertSection: { marginBottom: spacing.md },
  alertCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderRadius: 14,
    borderWidth: 1,
  },
  alertTitle: { fontSize: 13, fontWeight: '800', color: TRADE_DESK.text },
  alertMsg: { fontSize: 12, lineHeight: 17, color: TRADE_DESK.textSecondary, marginTop: 4, fontWeight: '500' },
  alertCta: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.xs,
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  alertCtaText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  billerSection: { marginBottom: spacing.lg },
  billerSectionSub: {
    marginHorizontal: spacing.lg,
    marginTop: 4,
    marginBottom: spacing.sm,
    fontSize: 11,
    fontWeight: '600',
    color: TRADE_DESK.muted,
    lineHeight: 16,
  },
  billerRow: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 16,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  billerRowPending: { borderColor: '#FCD34D', backgroundColor: '#FFFBEB' },
  billerRowStale: { borderColor: '#FECACA', backgroundColor: '#FEF2F2' },
  billerPendingBadge: {
    backgroundColor: '#B45309',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  billerPendingBadgeText: { fontSize: 9, fontWeight: '800', color: '#fff' },
  billerTotalRow: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.xs,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: TRADE_DESK.border,
  },
  billerTotalLbl: { fontSize: 12, fontWeight: '800', color: TRADE_DESK.text },
  billerTotalVal: { fontSize: 16, fontWeight: '800', color: '#B45309' },
  stickyFooter: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    backgroundColor: TRADE_DESK.bg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: TRADE_DESK.border,
  },
  stickyFooterBtn: {
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  stickyFooterTitle: { color: '#fff', fontWeight: '800', fontSize: 15 },
  stickyFooterSub: { color: 'rgba(255,255,255,0.85)', fontWeight: '600', fontSize: 12, marginTop: 2 },
  billerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.heroBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  billerAvatarText: { fontWeight: '800', color: TRADE_DESK.forest, fontSize: 16 },
  billerName: { fontSize: 14, fontWeight: '800', color: TRADE_DESK.text },
  billerMeta: { fontSize: 11, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 2 },
  billerSales: { fontSize: 11, fontWeight: '600', color: TRADE_DESK.textSecondary, marginTop: 4 },
  billerAmt: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.forest },
  billerAmtLbl: { fontSize: 9, fontWeight: '700', color: TRADE_DESK.muted, marginTop: 2 },
  billerEmpty: { marginHorizontal: spacing.lg, marginBottom: spacing.lg, padding: spacing.md },
  billerEmptyText: { fontSize: 12, color: TRADE_DESK.muted, fontWeight: '600', textAlign: 'center' },
  transferFab: {
    position: 'absolute',
    right: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 28,
    backgroundColor: TRADE_DESK.forest,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 6,
  },
  transferFabText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  sheetBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheetKeyboard: { width: '100%', maxHeight: '92%' },
  sheetCard: {
    backgroundColor: TRADE_DESK.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '100%',
    overflow: 'hidden',
  },
  sheetScrollContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  sheetFooter: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: TRADE_DESK.divider,
    backgroundColor: TRADE_DESK.surface,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: TRADE_DESK.divider,
    marginBottom: spacing.md,
  },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: TRADE_DESK.text },
  sheetSub: { fontSize: 12, fontWeight: '500', color: TRADE_DESK.muted, marginTop: 4, lineHeight: 17 },
  sheetSectionLbl: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: TRADE_DESK.muted,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  sheetCancel: { alignItems: 'center', paddingVertical: spacing.md },
  sheetCancelText: { fontSize: 15, fontWeight: '700', color: TRADE_DESK.forest },
  transferHero: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: 16,
    backgroundColor: TRADE_DESK.heroBg,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  transferHeroLbl: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.muted },
  transferHeroAmt: { fontSize: 28, fontWeight: '800', color: TRADE_DESK.forest, marginTop: 4 },
  transferHeroMeta: { fontSize: 12, fontWeight: '600', color: TRADE_DESK.textSecondary, marginTop: 4 },
  transferUseAll: { marginTop: spacing.sm, alignSelf: 'flex-start' },
  transferUseAllText: { fontSize: 13, fontWeight: '800', color: TRADE_DESK.forest },
  bankChipRow: { flexDirection: 'row', gap: spacing.sm, paddingBottom: spacing.xs },
  bankChip: {
    minWidth: 140,
    maxWidth: 200,
    padding: spacing.sm,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    backgroundColor: TRADE_DESK.surfaceMuted,
  },
  bankChipOn: { borderColor: TRADE_DESK.forest, backgroundColor: TRADE_DESK.heroBg },
  bankChipTitle: { fontSize: 13, fontWeight: '800', color: TRADE_DESK.text },
  bankChipTitleOn: { color: TRADE_DESK.forestDeep },
  bankChipSub: { fontSize: 11, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 2 },
  bankChipSubOn: { color: TRADE_DESK.textSecondary },
  receiptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    borderStyle: 'dashed',
    marginTop: spacing.sm,
  },
  receiptBtnText: { flex: 1, fontSize: 13, fontWeight: '700', color: TRADE_DESK.forest },
  receiptPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  receiptThumb: { width: 56, height: 56, borderRadius: 8, backgroundColor: TRADE_DESK.surfaceMuted },
  receiptClear: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.alert },
});
