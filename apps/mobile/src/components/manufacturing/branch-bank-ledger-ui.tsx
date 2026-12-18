import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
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

export function BankLedgerAppBar({ branchName, onBack }: { branchName: string; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.appBar, { paddingTop: insets.top + spacing.sm }]}>
      <Pressable onPress={onBack} style={styles.appBarBack} hitSlop={10} accessibilityLabel="Go back">
        <View style={styles.backChevron}>
          <MfgIcon name="chevron-right" size={20} color={TRADE_DESK.text} />
        </View>
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={styles.appBarTitle}>Bank & UPI</Text>
        <Text style={styles.appBarSub} numberOfLines={1}>{branchName}</Text>
      </View>
    </View>
  );
}

export function BankLedgerHero({
  totalBalance,
  bankBalance,
  upiBalance,
  periodIn,
  periodOut,
}: {
  totalBalance: number;
  bankBalance: number;
  upiBalance: number;
  periodIn: number;
  periodOut: number;
}) {
  return (
    <View style={styles.heroWrap}>
      <View style={[styles.heroMain, cardShadow]}>
        <Text style={styles.heroEyebrow}>DIGITAL COLLECTIONS</Text>
        <Text style={styles.heroValue}>{formatInr(totalBalance)}</Text>
        <Text style={styles.heroMeta}>UPI + card/bank · this month</Text>
      </View>
      <View style={styles.heroSideRow}>
        <View style={[styles.heroSide, cardShadow]}>
          <MfgIcon name="card" size={20} color="#1565C0" />
          <Text style={styles.heroSideValue}>{formatInr(bankBalance)}</Text>
          <Text style={styles.heroSideLbl}>Card / bank</Text>
        </View>
        <View style={[styles.heroSide, cardShadow]}>
          <MfgIcon name="wallet" size={20} color={TRADE_DESK.forest} />
          <Text style={styles.heroSideValue}>{formatInr(upiBalance)}</Text>
          <Text style={styles.heroSideLbl}>UPI</Text>
        </View>
      </View>
      <View style={styles.flowRow}>
        <Text style={styles.flowChip}>In {formatInr(periodIn)}</Text>
        <Text style={styles.flowChip}>Out {formatInr(periodOut)}</Text>
      </View>
    </View>
  );
}

export function BankAccountPicker({
  accounts,
  selectedId,
  onSelect,
}: {
  accounts: Array<{ id: string; label: string; bankName: string }>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  if (!accounts.length) {
    return (
      <View style={styles.hintCard}>
        <MfgIcon name="info" size={18} color={TRADE_DESK.muted} />
        <Text style={styles.hintText}>
          No company bank linked yet — UPI & card sales still show below. Add a bank in web ERP → Accounts to
          tag deposits to an account.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.pickerWrap}>
      <Text style={styles.pickerTitle}>Company bank account</Text>
      <Pressable
        onPress={() => onSelect(null)}
        style={[styles.bankRow, selectedId === null && styles.bankRowOn]}
      >
        <Text style={styles.bankRowTitle}>All branch digital entries</Text>
        <Text style={styles.bankRowSub}>UPI + unassigned card/bank</Text>
      </Pressable>
      {accounts.map((a) => {
        const on = selectedId === a.id;
        return (
          <Pressable key={a.id} onPress={() => onSelect(a.id)} style={[styles.bankRow, on && styles.bankRowOn]}>
            <Text style={styles.bankRowTitle}>{a.label}</Text>
            <Text style={styles.bankRowSub}>{a.bankName}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export type BankLedgerEntryRow = {
  id?: string;
  entryDate?: string;
  narration?: string;
  refNo?: string;
  amount?: number;
  direction?: string;
  paymentChannel?: string;
  sourceType?: string;
};

function channelStyle(channel?: string) {
  const c = (channel ?? '').toUpperCase();
  if (c.includes('UPI')) return { bg: '#E8F4FD', text: '#1565C0' };
  return { bg: '#F3E8FF', text: '#6D28D9' };
}

export function BankLedgerEntryCard({ entry }: { entry: BankLedgerEntryRow }) {
  const isIn = String(entry.direction ?? '').toUpperCase() === 'IN';
  const date = String(entry.entryDate ?? '').slice(0, 10);
  const label = String(entry.narration ?? entry.refNo ?? 'Entry');
  const amount = Math.abs(Number(entry.amount ?? 0));
  const ch = channelStyle(entry.paymentChannel);
  const source = String(entry.sourceType ?? '').replace(/_/g, ' ');

  return (
    <View style={[styles.entryCard, cardShadow]}>
      <View style={[styles.entryAccent, { backgroundColor: isIn ? '#1565C0' : TRADE_DESK.earth }]} />
      <View style={styles.entryBody}>
        <View style={styles.entryTop}>
          <View style={[styles.entryIcon, { backgroundColor: ch.bg }]}>
            <MfgIcon name={entry.paymentChannel?.includes('UPI') ? 'wallet' : 'card'} size={18} color={ch.text} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.entryMetaRow}>
              <Text style={styles.entryDate}>{date}</Text>
              <View style={[styles.channelPill, { backgroundColor: ch.bg }]}>
                <Text style={[styles.channelPillText, { color: ch.text }]}>{entry.paymentChannel ?? 'Digital'}</Text>
              </View>
            </View>
            <Text style={styles.entryLabel} numberOfLines={2}>{label}</Text>
            {source ? <Text style={styles.entrySource}>{source}</Text> : null}
          </View>
          <Text style={[styles.entryAmount, { color: isIn ? TRADE_DESK.forest : TRADE_DESK.earth }]}>
            {isIn ? '+' : '−'}{formatInr(amount)}
          </Text>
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
  heroMain: {
    backgroundColor: '#1565C0',
    borderRadius: 20,
    padding: spacing.lg,
  },
  heroEyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: 'rgba(255,255,255,0.8)' },
  heroValue: { fontSize: 32, fontWeight: '800', color: '#fff', marginTop: 4 },
  heroMeta: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.85)', marginTop: 6 },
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
  flowRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  flowChip: {
    fontSize: 11,
    fontWeight: '700',
    color: TRADE_DESK.muted,
    backgroundColor: TRADE_DESK.surface,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  hintCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: 14,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    flexDirection: 'row',
    gap: spacing.sm,
  },
  hintText: { flex: 1, fontSize: 12, fontWeight: '600', color: TRADE_DESK.muted, lineHeight: 18 },
  pickerWrap: { paddingHorizontal: spacing.lg, marginBottom: spacing.md, gap: 8 },
  pickerTitle: { fontSize: 12, fontWeight: '800', color: TRADE_DESK.text, marginBottom: 4 },
  bankRow: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    backgroundColor: TRADE_DESK.bg,
  },
  bankRowOn: { borderColor: '#1565C0', backgroundColor: '#E8F4FD' },
  bankRowTitle: { fontWeight: '700', color: TRADE_DESK.text },
  bankRowSub: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 2 },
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
  entryMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  entryDate: { fontSize: 10, fontWeight: '700', color: TRADE_DESK.muted },
  channelPill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  channelPillText: { fontSize: 9, fontWeight: '800' },
  entryLabel: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.text, marginTop: 4 },
  entrySource: { fontSize: 10, fontWeight: '600', color: TRADE_DESK.meta, marginTop: 4, textTransform: 'capitalize' },
  entryAmount: { fontSize: 14, fontWeight: '800' },
});
