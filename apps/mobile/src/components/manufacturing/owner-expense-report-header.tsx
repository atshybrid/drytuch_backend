import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { MfgIcon } from '../mfg-icons';
import { formatInr } from '../../lib/format';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import {
  treasuryPeriodForPreset,
  type TreasuryPeriod,
} from './treasury-period-picker';
import type { ExpenseTab } from '../branch-expenses-ui';
import { ManagerBottomSheet } from './branch-manager-dashboard';

type PeriodPreset = 'today' | 'week' | 'month' | 'custom';

type ScopeMode = 'all' | 'factory' | 'company' | 'branch';

export type OwnerExpenseScopeOption = {
  id: string;
  label: string;
  subtitle?: string;
};

export type OwnerExpenseReportHeaderProps = {
  period: TreasuryPeriod;
  onPeriodChange: (p: TreasuryPeriod) => void;
  scopeMode: ScopeMode;
  onScopeModeChange: (mode: ScopeMode) => void;
  scopeLabel: string;
  companyOptions: OwnerExpenseScopeOption[];
  branchOptions: OwnerExpenseScopeOption[];
  selectedCompanyId: string | null;
  selectedBranchId: string | null;
  onSelectCompany: (id: string) => void;
  onSelectBranch: (id: string) => void;
  approvedTotal: number;
  pendingTotal: number;
  entryCount: number;
  signOffCount: number;
  categoryBreakdown: Array<{ key: string; label: string; amount: number }>;
  statusTab: ExpenseTab;
  onStatusTabChange: (t: ExpenseTab) => void;
  search: string;
  onSearchChange: (v: string) => void;
};

function formatPeriodRange(period: TreasuryPeriod): string {
  const fmt = (iso: string) => {
    const d = new Date(`${iso}T12:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };
  return `${fmt(period.from)} – ${fmt(period.to)}`;
}

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

export function OwnerExpenseReportHeader({
  period,
  onPeriodChange,
  scopeMode,
  onScopeModeChange,
  scopeLabel,
  companyOptions,
  branchOptions,
  selectedCompanyId,
  selectedBranchId,
  onSelectCompany,
  onSelectBranch,
  approvedTotal,
  pendingTotal,
  entryCount,
  signOffCount,
  categoryBreakdown,
  statusTab,
  onStatusTabChange,
  search,
  onSearchChange,
}: OwnerExpenseReportHeaderProps) {
  const [dateField, setDateField] = useState<'from' | 'to' | null>(null);
  const [customDatesOpen, setCustomDatesOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState<'company' | 'branch' | null>(null);

  const periodPreset: PeriodPreset = useMemo(() => {
    const month = treasuryPeriodForPreset('month');
    const week = treasuryPeriodForPreset('week');
    const today = treasuryPeriodForPreset('today');
    if (period.from === today.from && period.to === today.to) return 'today';
    if (period.from === week.from && period.to === week.to) return 'week';
    if (period.from === month.from && period.to === month.to) return 'month';
    return 'custom';
  }, [period]);

  const activePeriodPreset: PeriodPreset = customDatesOpen ? 'custom' : periodPreset;

  const onPickDate = (field: 'from' | 'to', event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') setDateField(null);
    if (event.type === 'dismissed' || !date) return;
    const v = isoDate(date);
    if (field === 'from') {
      const to = period.to < v ? v : period.to;
      onPeriodChange({ from: v, to });
    } else {
      const from = period.from > v ? v : period.from;
      onPeriodChange({ from, to: v });
    }
    if (Platform.OS === 'ios') setDateField(null);
  };

  const statusTabs: Array<{ id: ExpenseTab; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'pending', label: 'Pending' },
    { id: 'approved', label: 'Approved' },
    { id: 'rejected', label: 'Rejected' },
  ];

  const scopeModes: Array<{ id: ScopeMode; label: string; icon: 'business' | 'home' | 'people' | 'cube' }> = [
    { id: 'all', label: 'All', icon: 'home' },
    { id: 'factory', label: 'Factory', icon: 'cube' },
    { id: 'company', label: 'Company', icon: 'business' },
    { id: 'branch', label: 'Branch', icon: 'people' },
  ];

  const pickerItems = pickerOpen === 'company' ? companyOptions : branchOptions;

  return (
    <View style={styles.wrap}>
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.scopePill}>
            <MfgIcon name="business" size={14} color="#C8E6D4" />
            <Text style={styles.scopePillText} numberOfLines={1}>{scopeLabel}</Text>
          </View>
          <Text style={styles.heroDates}>{formatPeriodRange(period)}</Text>
        </View>
        <Text style={styles.heroLabel}>Approved spend</Text>
        <Text style={styles.heroAmount}>{formatInr(approvedTotal)}</Text>
        <View style={styles.heroStats}>
          <View style={styles.heroStat}>
            <Text style={styles.heroStatLabel}>Pending</Text>
            <Text style={styles.heroStatValue}>{formatInr(pendingTotal)}</Text>
          </View>
          <View style={styles.heroStatDivider} />
          <View style={styles.heroStat}>
            <Text style={styles.heroStatLabel}>Entries</Text>
            <Text style={styles.heroStatValue}>{entryCount}</Text>
          </View>
          <View style={styles.heroStatDivider} />
          <View style={styles.heroStat}>
            <Text style={styles.heroStatLabel}>Sign-off</Text>
            <Text style={styles.heroStatValue}>{signOffCount}</Text>
          </View>
        </View>
      </View>

      <View style={styles.panel}>
        <Text style={styles.sectionLabel}>Period</Text>
        <View style={styles.chipRow}>
          {(['today', 'week', 'month', 'custom'] as PeriodPreset[]).map((p) => {
            const on = activePeriodPreset === p;
            const label =
              p === 'today' ? 'Today' : p === 'week' ? 'Week' : p === 'month' ? 'Month' : 'Custom';
            return (
              <Pressable
                key={p}
                onPress={() => {
                  if (p === 'custom') {
                    setCustomDatesOpen(true);
                    setDateField('from');
                    return;
                  }
                  setCustomDatesOpen(false);
                  onPeriodChange(treasuryPeriodForPreset(p === 'week' ? 'week' : p === 'today' ? 'today' : 'month'));
                }}
                style={[styles.chip, on && styles.chipOn]}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        {periodPreset === 'custom' || customDatesOpen || dateField ? (
          <View style={styles.dateRow}>
            <Pressable onPress={() => setDateField('from')} style={styles.dateBox}>
              <Text style={styles.dateBoxLabel}>From</Text>
              <Text style={styles.dateBoxValue}>{period.from}</Text>
            </Pressable>
            <MfgIcon name="chevron-right" size={16} color={TRADE_DESK.muted} />
            <Pressable onPress={() => setDateField('to')} style={styles.dateBox}>
              <Text style={styles.dateBoxLabel}>To</Text>
              <Text style={styles.dateBoxValue}>{period.to}</Text>
            </Pressable>
          </View>
        ) : null}
        {dateField ? (
          <DateTimePicker
            value={new Date((dateField === 'to' ? period.to : period.from) || isoDate(new Date()))}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={(e, d) => onPickDate(dateField, e, d)}
          />
        ) : null}

        <Text style={[styles.sectionLabel, { marginTop: spacing.md }]}>Where</Text>
        <View style={styles.chipRow}>
          {scopeModes.map((m) => {
            const on = scopeMode === m.id;
            return (
              <Pressable
                key={m.id}
                onPress={() => {
                  onScopeModeChange(m.id);
                  if (m.id === 'company') setPickerOpen('company');
                  if (m.id === 'branch') setPickerOpen('branch');
                }}
                style={[styles.scopeChip, on && styles.chipOn]}
              >
                <MfgIcon name={m.icon} size={14} color={on ? '#fff' : TRADE_DESK.forest} />
                <Text style={[styles.scopeChipText, on && styles.chipTextOn]}>{m.label}</Text>
              </Pressable>
            );
          })}
        </View>
        {(scopeMode === 'company' || scopeMode === 'branch') && (
          <Pressable
            onPress={() => setPickerOpen(scopeMode)}
            style={styles.scopePickRow}
          >
            <Text style={styles.scopePickLabel} numberOfLines={1}>
              {scopeMode === 'company'
                ? companyOptions.find((c) => c.id === selectedCompanyId)?.label ?? 'Tap to choose company'
                : branchOptions.find((b) => b.id === selectedBranchId)?.label ?? 'Tap to choose branch'}
            </Text>
            <MfgIcon name="chevron-down" size={18} color={TRADE_DESK.forest} />
          </Pressable>
        )}

        {categoryBreakdown.length > 0 ? (
          <>
            <Text style={[styles.sectionLabel, { marginTop: spacing.md }]}>Top categories</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catScroll}>
              {categoryBreakdown.map((c) => (
                <View key={c.key} style={styles.catCard}>
                  <Text style={styles.catLabel} numberOfLines={1}>{c.label}</Text>
                  <Text style={styles.catAmount}>{formatInr(c.amount)}</Text>
                </View>
              ))}
            </ScrollView>
          </>
        ) : null}

        <Text style={[styles.sectionLabel, { marginTop: spacing.md }]}>Status</Text>
        <View style={styles.chipRow}>
          {statusTabs.map((t) => {
            const on = statusTab === t.id;
            return (
              <Pressable key={t.id} onPress={() => onStatusTabChange(t.id)} style={[styles.chip, on && styles.chipOn]}>
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.searchWrap}>
          <MfgIcon name="search" size={18} color={TRADE_DESK.muted} />
          <TextInput
            value={search}
            onChangeText={onSearchChange}
            placeholder="Search vendor, title, branch, ref…"
            placeholderTextColor={TRADE_DESK.muted}
            style={styles.searchInput}
          />
        </View>
      </View>

      <ManagerBottomSheet visible={pickerOpen != null} onClose={() => setPickerOpen(null)} title={pickerOpen === 'company' ? 'Child company' : 'Branch'}>
        <ScrollView style={{ maxHeight: 360 }}>
          {pickerItems.map((item) => {
            const selected =
              pickerOpen === 'company'
                ? item.id === selectedCompanyId
                : item.id === selectedBranchId;
            return (
              <Pressable
                key={item.id}
                onPress={() => {
                  if (pickerOpen === 'company') onSelectCompany(item.id);
                  else onSelectBranch(item.id);
                  setPickerOpen(null);
                }}
                style={[styles.sheetRow, selected && styles.sheetRowOn]}
              >
                <Text style={styles.sheetRowTitle} numberOfLines={2}>{item.label}</Text>
                {item.subtitle ? (
                  <Text style={styles.sheetRowSub} numberOfLines={1}>{item.subtitle}</Text>
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </ManagerBottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md, marginBottom: spacing.md },
  hero: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    borderRadius: 20,
    backgroundColor: TRADE_DESK.forestDeep,
    padding: spacing.lg,
  },
  heroTop: { gap: 6, marginBottom: spacing.sm },
  scopePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    maxWidth: '100%',
  },
  scopePillText: { color: '#E8F5EE', fontSize: 12, fontWeight: '700', flexShrink: 1 },
  heroDates: { color: 'rgba(255,255,255,0.72)', fontSize: 12, fontWeight: '600' },
  heroLabel: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  heroAmount: {
    color: '#fff',
    fontSize: 32,
    fontWeight: '800',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  heroStats: {
    flexDirection: 'row',
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.2)',
  },
  heroStat: { flex: 1, alignItems: 'center' },
  heroStatDivider: { width: 1, backgroundColor: 'rgba(255,255,255,0.2)' },
  heroStatLabel: { color: 'rgba(255,255,255,0.65)', fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  heroStatValue: { color: '#fff', fontSize: 14, fontWeight: '800', marginTop: 4, fontVariant: ['tabular-nums'] },
  panel: {
    marginHorizontal: spacing.lg,
    backgroundColor: TRADE_DESK.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    padding: spacing.md,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: TRADE_DESK.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.sm,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: TRADE_DESK.surfaceMuted,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  chipOn: { backgroundColor: TRADE_DESK.forest, borderColor: TRADE_DESK.forest },
  chipText: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.text },
  chipTextOn: { color: '#fff' },
  scopeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: TRADE_DESK.surfaceMuted,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  scopeChipText: { fontSize: 12, fontWeight: '700', color: TRADE_DESK.text },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: spacing.sm },
  dateBox: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.surfaceMuted,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  dateBoxLabel: { fontSize: 10, fontWeight: '700', color: TRADE_DESK.muted, textTransform: 'uppercase' },
  dateBoxValue: { fontSize: 14, fontWeight: '700', color: TRADE_DESK.text, marginTop: 2 },
  scopePickRow: {
    marginTop: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.heroBg,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  scopePickLabel: { flex: 1, fontSize: 14, fontWeight: '700', color: TRADE_DESK.text, marginRight: 8 },
  catScroll: { gap: 8, paddingBottom: 2 },
  catCard: {
    minWidth: 108,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.surfaceMuted,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  catLabel: { fontSize: 11, fontWeight: '600', color: TRADE_DESK.muted, textTransform: 'capitalize' },
  catAmount: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.text, marginTop: 4 },
  searchWrap: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 14,
    backgroundColor: TRADE_DESK.surfaceMuted,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  searchInput: { flex: 1, fontSize: 15, color: TRADE_DESK.text, paddingVertical: 10 },
  sheetRow: {
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: TRADE_DESK.border,
  },
  sheetRowOn: { backgroundColor: TRADE_DESK.heroBg },
  sheetRowTitle: { fontSize: 15, fontWeight: '700', color: TRADE_DESK.text },
  sheetRowSub: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 2 },
});
