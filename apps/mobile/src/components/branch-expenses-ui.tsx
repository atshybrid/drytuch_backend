import React, { useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MfgIcon, type MfgIconName } from './mfg-icons';
import { manufacturingApi } from '../lib/api';
import { formatInr } from '../lib/format';
import { unwrapData } from '../lib/unwrap';
import { spacing } from '../theme/design-tokens';
import { TRADE_DESK } from '../theme/mfg-tokens';
import { ManagerBottomSheet } from './manufacturing/branch-manager-dashboard';

const cardShadow = Platform.select({
  ios: { shadowColor: '#1F2A22', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8 },
  android: { elevation: 2 },
  default: {},
});

export type ExpenseRow = {
  id: string;
  expenseNo?: string;
  expenseDate: string;
  categoryLabel: string;
  amount: number;
  vendorName?: string | null;
  description?: string | null;
  paidVia?: string;
  approvalStatus: string;
  approvalStage?: string;
  approvalStageLabel?: string;
  submittedBy?: string;
  retailBranchId?: string | null;
  branchName?: string | null;
  legalEntityId?: string | null;
};

export function resolveExpenseStage(row: Pick<ExpenseRow, 'approvalStatus' | 'approvalStage'>): string | undefined {
  if (row.approvalStatus === 'APPROVED') return 'APPROVED';
  if (row.approvalStatus === 'REJECTED') return 'REJECTED';
  return row.approvalStage;
}

export function expenseIsPending(status: string) {
  return status === 'PENDING_APPROVAL' || status === 'PENDING';
}

export type ExpenseTab = 'all' | 'pending' | 'approved' | 'rejected';

export type ExpenseMonthSummary = {
  total: number;
  approved: number;
  pending: number;
  rejected: number;
  approvedPct: number;
  pendingPct: number;
  rejectedPct: number;
};

export function expenseStatusLabel(status: string, stage?: string, stageLabel?: string): string {
  if (status === 'APPROVED') return 'Approved';
  if (status === 'REJECTED') return 'Rejected';
  if (stageLabel) return stageLabel;
  if (stage === 'PENDING_ACCOUNTS') return 'Pending accounts';
  if (stage === 'PENDING_OWNER') return 'Pending owner';
  if (stage === 'PENDING_MANAGER') return 'Pending manager';
  return 'In approval';
}

export function expenseStatusTone(status: string, stage?: string): { bg: string; text: string } {
  if (status === 'APPROVED') return { bg: '#dcfce7', text: '#15803d' };
  if (status === 'REJECTED') return { bg: '#fee2e2', text: '#b91c1c' };
  if (stage === 'PENDING_ACCOUNTS') return { bg: '#e0e7ff', text: '#4338ca' };
  if (stage === 'PENDING_OWNER') return { bg: '#f3e8ff', text: '#7e22ce' };
  if (stage === 'PENDING_MANAGER') return { bg: '#ffedd5', text: '#c2410c' };
  return { bg: '#f1f5f9', text: '#475569' };
}

function approveActionLabel(stage?: string): string {
  if (stage === 'PENDING_ACCOUNTS') return 'Approve (accounts)';
  if (stage === 'PENDING_OWNER') return 'Final approve';
  return 'Approve (manager)';
}

function waitingMessage(stage?: string): string {
  if (stage === 'PENDING_ACCOUNTS') return 'Waiting for accounts team to approve this expense.';
  if (stage === 'PENDING_OWNER') return 'Waiting for company owner final sign-off.';
  if (stage === 'PENDING_MANAGER') return 'Waiting for branch manager approval.';
  return 'This expense is in the approval queue.';
}

export function categoryIcon(label: string): { icon: MfgIconName; bg: string; color: string } {
  const l = label.toLowerCase();
  if (l.includes('fuel') || l.includes('diesel') || l.includes('petrol')) {
    return { icon: 'truck', bg: '#ffedd5', color: '#c2410c' };
  }
  if (l.includes('rent') || l.includes('lease')) {
    return { icon: 'business', bg: '#ede9fe', color: '#6d28d9' };
  }
  if (l.includes('stationery') || l.includes('office') || l.includes('print')) {
    return { icon: 'document', bg: '#dbeafe', color: '#2563eb' };
  }
  if (l.includes('electric') || l.includes('utility')) {
    return { icon: 'activity', bg: '#fef3c7', color: '#d97706' };
  }
  return { icon: 'wallet', bg: '#fce7f3', color: '#be185d' };
}

/** INR amount typing — digits + one decimal, max 2 paise digits */
export function sanitizeExpenseAmount(raw: string): string {
  let s = raw.replace(/[^0-9.]/g, '');
  const firstDot = s.indexOf('.');
  if (firstDot !== -1) {
    s = s.slice(0, firstDot + 1) + s.slice(firstDot + 1).replace(/\./g, '');
  }
  const [whole, frac] = s.split('.');
  if (frac !== undefined) return `${whole}.${frac.slice(0, 2)}`;
  return whole;
}

export function parseExpenseAmount(amount: string): number {
  const n = Number(sanitizeExpenseAmount(amount));
  return Number.isFinite(n) ? n : 0;
}

export function formatExpenseDate(iso: string): string {
  const d = new Date(iso.includes('T') ? iso : `${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function ExpensesAppBar({
  branchName,
  search,
  onSearchChange,
  onBack,
}: {
  branchName: string;
  search: string;
  onSearchChange: (v: string) => void;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.appBar, { paddingTop: insets.top + spacing.sm }]}>
      <View style={styles.appBarTop}>
        <Pressable onPress={onBack} style={styles.appBarBack} hitSlop={10} accessibilityLabel="Go back">
          <View style={styles.backChevron}>
            <MfgIcon name="chevron-right" size={20} color={TRADE_DESK.text} />
          </View>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.appBarTitle}>Expenses</Text>
          <Text style={styles.appBarSub} numberOfLines={1}>{branchName}</Text>
        </View>
      </View>
      <View style={styles.appBarSearch}>
        <MfgIcon name="search" size={18} color={TRADE_DESK.muted} />
        <TextInput
          value={search}
          onChangeText={onSearchChange}
          placeholder="Category, vendor or reference"
          placeholderTextColor={TRADE_DESK.meta}
          style={styles.appBarSearchInput}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      </View>
    </View>
  );
}

export function ExpenseSummaryHero({
  summary,
  periodLabel,
  activeTab,
  pendingCount,
  entryCount,
}: {
  summary: ExpenseMonthSummary;
  /** e.g. "1 Nov – 2 Nov 2026" — not just calendar month name */
  periodLabel: string;
  activeTab: ExpenseTab;
  pendingCount: number;
  entryCount: number;
}) {
  const primary =
    activeTab === 'approved'
      ? { amount: summary.approved, label: 'Approved spend (period)' }
      : activeTab === 'pending'
        ? { amount: summary.pending, label: 'Pending (period)' }
        : activeTab === 'rejected'
          ? { amount: summary.rejected, label: 'Rejected (period)' }
          : { amount: summary.total, label: 'Total branch spend (period)' };

  return (
    <View style={styles.heroWrap}>
      <View style={[styles.heroMain, cardShadow]}>
        <Text style={styles.heroEyebrow}>{periodLabel.toUpperCase()}</Text>
        <Text style={styles.heroValue}>{formatInr(primary.amount)}</Text>
        <Text style={styles.heroMeta}>{primary.label}</Text>
        {entryCount === 0 ? (
          <Text style={[styles.heroMeta, { marginTop: 6, opacity: 0.85 }]}>
            No entries in this date range — try Last month or Custom dates.
          </Text>
        ) : null}
      </View>
      <View style={styles.heroSideRow}>
        <View style={[styles.heroSide, cardShadow]}>
          <MfgIcon name="clock" size={20} color={TRADE_DESK.earth} />
          <Text style={styles.heroSideValue}>{formatInr(summary.pending)}</Text>
          <Text style={styles.heroSideLbl}>{pendingCount} pending</Text>
        </View>
        <View style={[styles.heroSide, cardShadow]}>
          <MfgIcon name="check" size={20} color={TRADE_DESK.forest} />
          <Text style={styles.heroSideValue}>{formatInr(summary.approved)}</Text>
          <Text style={styles.heroSideLbl}>Approved {formatInr(summary.approved)}</Text>
        </View>
      </View>
    </View>
  );
}

/** @deprecated Use ExpenseSummaryHero */
export function ExpenseKpiRow({ summary }: { summary: ExpenseMonthSummary }) {
  return (
    <ExpenseSummaryHero
      summary={summary}
      periodLabel="This period"
      activeTab="all"
      pendingCount={0}
      entryCount={0}
    />
  );
}

export function ExpenseStatusTabs({
  active,
  onChange,
  counts,
}: {
  active: ExpenseTab;
  onChange: (t: ExpenseTab) => void;
  counts?: Partial<Record<ExpenseTab, number>>;
}) {
  const tabs: Array<{ id: ExpenseTab; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'pending', label: 'Pending' },
    { id: 'approved', label: 'Approved' },
    { id: 'rejected', label: 'Rejected' },
  ];
  return (
    <View style={styles.periodRow}>
      {tabs.map((tab) => {
        const on = active === tab.id;
        const n = counts?.[tab.id];
        const label = n != null && n > 0 ? `${tab.label} (${n})` : tab.label;
        return (
          <Pressable key={tab.id} onPress={() => onChange(tab.id)} style={[styles.periodChip, on && styles.periodChipOn]}>
            <Text style={[styles.periodChipText, on && styles.periodChipTextOn]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ExpenseSearchRow({ value, onChangeText }: { value: string; onChangeText: (v: string) => void }) {
  return (
    <View style={styles.searchRow}>
      <MfgIcon name="search" size={18} color={TRADE_DESK.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder="Search by title, vendor or reference"
        placeholderTextColor={TRADE_DESK.muted}
        style={styles.searchInput}
      />
    </View>
  );
}

export function ExpenseListCard({
  row,
  onPress,
  needsYourApproval,
}: {
  row: ExpenseRow;
  onPress?: () => void;
  needsYourApproval?: boolean;
}) {
  const cat = categoryIcon(row.categoryLabel);
  const stage = resolveExpenseStage(row);
  const tone = expenseStatusTone(row.approvalStatus, stage);
  const title = row.description?.trim() || row.categoryLabel;
  const ref = row.expenseNo ? row.expenseNo : row.id.slice(0, 8).toUpperCase();
  const paidTo = row.vendorName?.trim() || '—';

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.listCard,
        cardShadow,
        needsYourApproval ? styles.listCardAction : null,
        pressed && onPress ? { opacity: 0.96 } : null,
      ]}
    >
      {needsYourApproval ? (
        <View style={styles.actionRibbon}>
          <MfgIcon name="alert" size={14} color="#B45309" />
          <Text style={styles.actionRibbonText}>Your approval</Text>
        </View>
      ) : null}
      <View style={styles.listCardTop}>
        <View style={[styles.catIcon, { backgroundColor: cat.bg }]}>
          <MfgIcon name={cat.icon} size={20} color={cat.color} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.listCategory} numberOfLines={1}>{row.categoryLabel}</Text>
          <Text style={styles.listTitle} numberOfLines={1}>{title}</Text>
          {row.submittedBy ? (
            <Text style={styles.listSubmitter} numberOfLines={1}>By {row.submittedBy}</Text>
          ) : null}
        </View>
        <Text style={styles.listAmount}>{formatInr(row.amount)}</Text>
      </View>
      <View style={styles.listCardFoot}>
        <View style={[styles.statusPill, { backgroundColor: tone.bg }]}>
          <Text style={[styles.statusText, { color: tone.text }]}>
            {expenseStatusLabel(row.approvalStatus, stage, row.approvalStageLabel)}
          </Text>
        </View>
        <Text style={styles.listMeta} numberOfLines={1}>
          {formatExpenseDate(row.expenseDate)}
          {row.branchName ? ` · ${row.branchName}` : ''} · {paidTo} · {ref}
        </Text>
        <MfgIcon name="chevron-right" size={18} color={TRADE_DESK.muted} />
      </View>
    </Pressable>
  );
}

export function ExpenseCategoryPickerSheet({
  visible,
  categories,
  selectedId,
  onSelect,
  onClose,
}: {
  visible: boolean;
  categories: Array<{ id: string; name: string }>;
  selectedId: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const filtered = categories.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <ManagerBottomSheet visible={visible} title="Expense category" subtitle="Choose where this spend belongs" onClose={onClose}>
      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}>
        <View style={styles.searchRow}>
          <MfgIcon name="search" size={18} color={TRADE_DESK.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search categories"
            placeholderTextColor={TRADE_DESK.muted}
            style={styles.searchInput}
          />
        </View>
      </View>
      <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
        {filtered.map((c) => {
          const meta = categoryIcon(c.name);
          const on = c.id === selectedId;
          return (
            <Pressable
              key={c.id}
              onPress={() => {
                onSelect(c.id);
                onClose();
              }}
              style={[styles.catPickRow, on && styles.catPickRowOn]}
            >
              <View style={[styles.catIcon, { backgroundColor: meta.bg }]}>
                <MfgIcon name={meta.icon} size={20} color={meta.color} />
              </View>
              <Text style={styles.catPickLabel}>{c.name}</Text>
              {on ? <MfgIcon name="check" size={20} color={TRADE_DESK.forest} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </ManagerBottomSheet>
  );
}

export function ExpenseDetailSheet({
  visible,
  row,
  canApprove,
  onClose,
  onUpdated,
}: {
  visible: boolean;
  row: ExpenseRow | null;
  canApprove: boolean;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);
  if (!row) return null;
  const stage = resolveExpenseStage(row);
  const tone = expenseStatusTone(row.approvalStatus, stage);
  const pending = expenseIsPending(row.approvalStatus);
  const cat = categoryIcon(row.categoryLabel);
  const showActions = canApprove && pending;

  const approve = async () => {
    setBusy(true);
    try {
      const res = await manufacturingApi.approveExpense(row.id);
      const msg = unwrapData<{ message?: string }>(res.data).message;
      onClose();
      onUpdated();
      Alert.alert('Approved', msg ?? 'Approval step recorded.');
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not approve');
    } finally {
      setBusy(false);
    }
  };

  const reject = async () => {
    if (!rejectReason.trim()) {
      Alert.alert('Reason required', 'Add a short note for the submitter.');
      return;
    }
    setBusy(true);
    try {
      await manufacturingApi.rejectExpense(row.id, rejectReason.trim());
      onClose();
      onUpdated();
      Alert.alert('Rejected', 'Submitter will see your note.');
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not reject');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ManagerBottomSheet
      visible={visible}
      title={row.expenseNo ?? 'Expense'}
      subtitle={formatExpenseDate(row.expenseDate)}
      onClose={onClose}
    >
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xl }}>
        <View style={[styles.detailHero, { backgroundColor: cat.bg }]}>
          <MfgIcon name={cat.icon} size={28} color={cat.color} />
          <Text style={styles.detailAmount}>{formatInr(row.amount)}</Text>
          <View style={[styles.statusPill, { backgroundColor: tone.bg }]}>
            <Text style={[styles.statusText, { color: tone.text }]}>
              {expenseStatusLabel(row.approvalStatus, stage, row.approvalStageLabel)}
            </Text>
          </View>
        </View>
        <ExpenseApprovalPipeline stage={stage} status={row.approvalStatus} />
        <DetailLine label="Category" value={row.categoryLabel} />
        <DetailLine label="Paid to" value={row.vendorName?.trim() || '—'} />
        <DetailLine label="Payment" value={(row.paidVia ?? 'CASH').replace('BANK', 'Card')} />
        {row.description ? <DetailLine label="Details" value={row.description} /> : null}

        {pending && !showActions ? (
          <View style={styles.waitBanner}>
            <MfgIcon name="clock" size={18} color="#475569" />
            <Text style={styles.waitBannerText}>{waitingMessage(stage)}</Text>
          </View>
        ) : null}

        {showActions ? (
          <View style={{ marginTop: spacing.lg }}>
            <Text style={styles.fieldLabel}>Reject reason (if declining)</Text>
            <TextInput
              value={rejectReason}
              onChangeText={setRejectReason}
              placeholder="e.g. Missing receipt"
              placeholderTextColor={TRADE_DESK.muted}
              style={styles.input}
            />
            <View style={styles.detailActions}>
              <Pressable onPress={() => void reject()} disabled={busy} style={[styles.rejectBtn, busy && styles.submitDisabled]}>
                <Text style={styles.rejectBtnText}>Reject</Text>
              </Pressable>
              <Pressable onPress={() => void approve()} disabled={busy} style={[styles.approveBtn, busy && styles.submitDisabled]}>
                <Text style={styles.submitText}>{busy ? '…' : approveActionLabel(stage)}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </ManagerBottomSheet>
  );
}

function ExpenseApprovalPipeline({ stage, status }: { stage?: string; status: string }) {
  if (status === 'APPROVED' || status === 'REJECTED') return null;
  const steps = [
    { key: 'PENDING_MANAGER', short: 'Manager' },
    { key: 'PENDING_ACCOUNTS', short: 'Accounts' },
    { key: 'PENDING_OWNER', short: 'Owner' },
  ];
  const activeIdx = steps.findIndex((s) => s.key === stage);
  return (
    <View style={styles.pipeline}>
      <Text style={styles.pipelineTitle}>Approval flow</Text>
      <View style={styles.pipelineRow}>
        {steps.map((step, idx) => {
          const done = activeIdx > idx;
          const active = step.key === stage;
          return (
            <View key={step.key} style={styles.pipelineStep}>
              <View
                style={[
                  styles.pipelineDot,
                  done ? styles.pipelineDotDone : null,
                  active ? styles.pipelineDotActive : null,
                ]}
              >
                {done ? <MfgIcon name="check" size={12} color="#fff" /> : null}
              </View>
              <Text style={[styles.pipelineLbl, active && styles.pipelineLblActive]}>{step.short}</Text>
              {idx < steps.length - 1 ? <View style={styles.pipelineLine} /> : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

function DetailLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailLine}>
      <Text style={styles.detailLbl}>{label}</Text>
      <Text style={styles.detailVal}>{value}</Text>
    </View>
  );
}

export function AddExpenseFab({ onPress }: { onPress: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Pressable onPress={onPress} style={[styles.fab, { bottom: insets.bottom + 16 }]}>
      <MfgIcon name="add" size={22} color="#fff" />
      <Text style={styles.fabLabel}>New expense</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  appBar: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    backgroundColor: TRADE_DESK.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: TRADE_DESK.divider,
  },
  appBarTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  appBarBack: {},
  backChevron: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    transform: [{ rotate: '180deg' }],
  },
  appBarTitle: { fontSize: 20, fontWeight: '800', color: TRADE_DESK.text },
  appBarSub: { fontSize: 12, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 2 },
  appBarSearch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    paddingHorizontal: 12,
    minHeight: 46,
    ...cardShadow,
  },
  appBarSearchInput: { flex: 1, fontSize: 15, fontWeight: '600', color: TRADE_DESK.text, paddingVertical: 8 },
  periodRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingHorizontal: spacing.lg, marginTop: spacing.md },
  periodChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  periodChipOn: { backgroundColor: TRADE_DESK.heroBg, borderColor: TRADE_DESK.forestMuted },
  periodChipText: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.muted },
  periodChipTextOn: { color: TRADE_DESK.forest },
  heroWrap: { paddingHorizontal: spacing.lg, marginTop: spacing.md, gap: spacing.sm },
  heroMain: {
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 18,
    padding: spacing.lg,
  },
  heroEyebrow: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.75)', letterSpacing: 0.8 },
  heroValue: { fontSize: 34, fontWeight: '800', color: '#fff', marginTop: 4, letterSpacing: -0.5 },
  heroMeta: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.8)', marginTop: 4 },
  heroSideRow: { flexDirection: 'row', gap: spacing.sm },
  heroSide: {
    flex: 1,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    alignItems: 'flex-start',
    gap: 4,
  },
  heroSideValue: { fontSize: 18, fontWeight: '800', color: TRADE_DESK.text },
  heroSideLbl: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.muted },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    paddingHorizontal: 14,
    marginBottom: spacing.md,
  },
  searchInput: { flex: 1, paddingVertical: 12, color: TRADE_DESK.text, fontWeight: '600' },
  listCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  listCardAction: { borderColor: '#FDBA74', borderWidth: 1.5 },
  actionRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: spacing.sm,
    alignSelf: 'flex-start',
    backgroundColor: '#FFF7ED',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  actionRibbonText: { fontSize: 11, fontWeight: '800', color: '#B45309' },
  listSubmitter: { fontSize: 11, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 2 },
  pipeline: {
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  pipelineTitle: { fontSize: 11, fontWeight: '800', color: TRADE_DESK.muted, marginBottom: spacing.sm },
  pipelineRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  pipelineStep: { flex: 1, alignItems: 'center', position: 'relative' },
  pipelineDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pipelineDotDone: { backgroundColor: TRADE_DESK.forest },
  pipelineDotActive: { backgroundColor: '#F59E0B', borderWidth: 2, borderColor: '#FDE68A' },
  pipelineLbl: { fontSize: 10, fontWeight: '700', color: TRADE_DESK.muted, marginTop: 4, textAlign: 'center' },
  pipelineLblActive: { color: '#B45309' },
  pipelineLine: {
    position: 'absolute',
    top: 11,
    left: '55%',
    right: '-45%',
    height: 2,
    backgroundColor: '#E2E8F0',
    zIndex: -1,
  },
  waitBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginTop: spacing.lg,
    padding: spacing.md,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
  },
  waitBannerText: { flex: 1, fontSize: 13, fontWeight: '600', color: '#475569', lineHeight: 18 },
  listCardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  listCardFoot: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  catIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  catIconSm: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  listCategory: { fontSize: 12, fontWeight: '700', color: TRADE_DESK.forest },
  listTitle: { fontWeight: '700', fontSize: 14, color: TRADE_DESK.text, marginTop: 2 },
  listMeta: { flex: 1, fontSize: 11, fontWeight: '600', color: TRADE_DESK.muted },
  listAmount: { fontWeight: '800', fontSize: 18, color: TRADE_DESK.text },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  statusText: { fontSize: 10, fontWeight: '800' },
  fab: {
    position: 'absolute',
    right: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: TRADE_DESK.forest,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 28,
    shadowColor: TRADE_DESK.forestDeep,
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6,
  },
  fabLabel: { color: '#fff', fontWeight: '800', fontSize: 14 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted, marginTop: spacing.md, marginBottom: 6 },
  select: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    borderRadius: 12,
    padding: 12,
    backgroundColor: TRADE_DESK.bg,
  },
  selectText: { flex: 1, fontWeight: '600', color: TRADE_DESK.text },
  catPickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  catPickRowOn: { backgroundColor: TRADE_DESK.heroBg },
  catPickLabel: { flex: 1, fontWeight: '700', fontSize: 15, color: TRADE_DESK.text },
  todayCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    borderRadius: 14,
    padding: 14,
    backgroundColor: TRADE_DESK.bg,
  },
  todayTitle: { fontWeight: '800', color: TRADE_DESK.text, fontSize: 14 },
  todaySub: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 2, fontWeight: '600' },
  todayLockPill: {
    backgroundColor: TRADE_DESK.heroBg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  todayLock: { fontSize: 10, fontWeight: '800', color: TRADE_DESK.forest, letterSpacing: 0.5 },
  detailHero: { borderRadius: 16, padding: spacing.lg, alignItems: 'center', gap: 8, marginBottom: spacing.md },
  detailAmount: { fontSize: 28, fontWeight: '800', color: TRADE_DESK.text },
  detailLine: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: TRADE_DESK.border },
  detailLbl: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.muted },
  detailVal: { fontSize: 14, fontWeight: '600', color: TRADE_DESK.text, marginTop: 4 },
  detailActions: { flexDirection: 'row', gap: 10, marginTop: spacing.md },
  approveBtn: {
    flex: 1,
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  rejectBtn: {
    flex: 1,
    backgroundColor: '#fee2e2',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  rejectBtnText: { color: '#b91c1c', fontWeight: '800', fontSize: 15 },
  input: {
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    borderRadius: 12,
    padding: 12,
    color: TRADE_DESK.text,
    fontWeight: '600',
    backgroundColor: '#fff',
  },
  counter: { fontSize: 10, color: TRADE_DESK.muted, textAlign: 'right', marginTop: 4 },
  sheetFixedBlock: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: TRADE_DESK.divider,
    backgroundColor: TRADE_DESK.surface,
  },
  amountHero: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: TRADE_DESK.forestMuted,
    borderRadius: 16,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: TRADE_DESK.heroBg,
    minHeight: 56,
  },
  amountPreview: {
    fontSize: 12,
    fontWeight: '700',
    color: TRADE_DESK.forest,
    marginTop: 6,
    textAlign: 'right',
  },
  rupee: { fontSize: 28, fontWeight: '800', color: TRADE_DESK.forest },
  amountInput: {
    flex: 1,
    fontSize: 32,
    fontWeight: '800',
    paddingVertical: 8,
    paddingHorizontal: 8,
    color: TRADE_DESK.text,
    includeFontPadding: false,
  },
  iconField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: '#fff',
  },
  iconInput: { flex: 1, paddingVertical: 12, color: TRADE_DESK.text, fontWeight: '600' },
  payRow: { flexDirection: 'row', gap: 8 },
  payChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    alignItems: 'center',
  },
  payChipOn: { backgroundColor: TRADE_DESK.forest, borderColor: TRADE_DESK.forest },
  payChipText: { fontWeight: '700', color: TRADE_DESK.text, fontSize: 12 },
  payChipTextOn: { color: '#fff' },
  uploadBox: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: TRADE_DESK.divider,
    borderRadius: 16,
    padding: spacing.lg,
    alignItems: 'center',
    backgroundColor: TRADE_DESK.surfaceMuted,
  },
  uploadIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: TRADE_DESK.heroBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadTitle: { fontWeight: '800', color: TRADE_DESK.text, marginTop: spacing.sm, fontSize: 15 },
  uploadSub: { fontSize: 11, color: TRADE_DESK.muted, marginTop: 4 },
  receiptPreview: { borderRadius: 14, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: TRADE_DESK.border },
  receiptRemove: { padding: 12, alignItems: 'center', backgroundColor: TRADE_DESK.surfaceMuted },
  receiptRemoveText: { color: TRADE_DESK.alert, fontWeight: '700', fontSize: 13 },
  submitBtn: {
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
  },
  submitDisabled: { opacity: 0.5 },
  submitText: { color: '#fff', fontWeight: '800', fontSize: 16 },
});
