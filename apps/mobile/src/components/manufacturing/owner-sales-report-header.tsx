import React, { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { MfgIcon } from '../mfg-icons';
import { formatInr } from '../../lib/format';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import type { SalesPaymentMix } from './branch-sales-report-ui';
import {
  calendarDateFromPicker,
  normalizeSalesPeriod,
  salesPeriodForPreset,
} from '../../screens/manufacturing/sales/sales-report-period';
import type { TreasuryPeriod } from './treasury-period-picker';
import { ManagerBottomSheet } from './branch-manager-dashboard';
import { OwnerSalesReportHeroSkeleton } from './owner-sales-report-skeleton';

type PeriodPreset = 'today' | 'week' | 'month' | 'custom';
type ScopeMode = 'all' | 'company' | 'branch';

export type OwnerSalesScopeOption = {
  id: string;
  label: string;
  subtitle?: string;
};

export type OwnerSalesReportHeaderProps = {
  period: TreasuryPeriod;
  onPeriodChange: (p: TreasuryPeriod) => void;
  scopeMode: ScopeMode;
  onScopeModeChange: (mode: ScopeMode) => void;
  scopeLabel: string;
  companyOptions: OwnerSalesScopeOption[];
  branchOptions: OwnerSalesScopeOption[];
  selectedCompanyId: string | null;
  selectedBranchId: string | null;
  onSelectCompany: (id: string) => void;
  onSelectBranch: (id: string) => void;
  totalSales: number;
  billCount: number;
  taxTotal: number;
  paymentMix: SalesPaymentMix;
  search: string;
  onSearchChange: (v: string) => void;
  /** Shimmer hero KPIs while sales data is loading. */
  metricsLoading?: boolean;
};

function formatPeriodRange(period: TreasuryPeriod): string {
  const fmt = (iso: string) => {
    const d = new Date(`${iso}T12:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };
  if (period.from === period.to) return fmt(period.from);
  return `${fmt(period.from)} – ${fmt(period.to)}`;
}

export function OwnerSalesReportHeader({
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
  totalSales,
  billCount,
  taxTotal,
  paymentMix,
  search,
  onSearchChange,
  metricsLoading = false,
}: OwnerSalesReportHeaderProps) {
  const [dateField, setDateField] = useState<'from' | 'to' | null>(null);
  const [customDatesOpen, setCustomDatesOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState<'company' | 'branch' | null>(null);

  const periodPreset: PeriodPreset = useMemo(() => {
    const today = salesPeriodForPreset('today');
    const week = salesPeriodForPreset('week');
    const month = salesPeriodForPreset('month');
    if (period.from === today.from && period.to === today.to) return 'today';
    if (period.from === week.from && period.to === week.to) return 'week';
    if (period.from === month.from && period.to === month.to) return 'month';
    return 'custom';
  }, [period]);

  const activePeriodPreset: PeriodPreset = customDatesOpen ? 'custom' : periodPreset;

  const onPickDate = (field: 'from' | 'to', event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') setDateField(null);
    if (event.type === 'dismissed' || !date) return;
    const v = calendarDateFromPicker(date);
    if (field === 'from') {
      const to = period.to < v ? v : period.to;
      onPeriodChange(normalizeSalesPeriod({ from: v, to }));
    } else {
      const from = period.from > v ? v : period.from;
      onPeriodChange(normalizeSalesPeriod({ from, to: v }));
    }
    if (Platform.OS === 'ios') setDateField(null);
  };

  const scopeModes: Array<{ id: ScopeMode; label: string; icon: 'business' | 'home' | 'people' }> = [
    { id: 'all', label: 'All', icon: 'home' },
    { id: 'company', label: 'Company', icon: 'business' },
    { id: 'branch', label: 'Branch', icon: 'people' },
  ];

  const pickerItems = pickerOpen === 'company' ? companyOptions : branchOptions;
  const pickerSelected = pickerOpen === 'company' ? selectedCompanyId : selectedBranchId;

  return (
    <View style={styles.wrap}>
      {metricsLoading ? (
        <OwnerSalesReportHeroSkeleton />
      ) : (
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.scopePill}>
              <MfgIcon name="chart" size={14} color="#C8E6D4" />
              <Text style={styles.scopePillText} numberOfLines={1}>{scopeLabel}</Text>
            </View>
            <Text style={styles.heroDates}>{formatPeriodRange(period)}</Text>
          </View>
          <Text style={styles.heroLabel}>Total sales</Text>
          <Text style={styles.heroAmount}>{formatInr(totalSales)}</Text>
          <View style={styles.payRow}>
            <View style={styles.payCell}>
              <Text style={styles.payLbl}>Cash</Text>
              <Text style={styles.payVal}>{formatInr(paymentMix.cash)}</Text>
            </View>
            <View style={styles.payDivider} />
            <View style={styles.payCell}>
              <Text style={styles.payLbl}>UPI</Text>
              <Text style={styles.payVal}>{formatInr(paymentMix.upi)}</Text>
            </View>
            <View style={styles.payDivider} />
            <View style={styles.payCell}>
              <Text style={styles.payLbl}>Card</Text>
              <Text style={styles.payVal}>{formatInr(paymentMix.card)}</Text>
            </View>
          </View>
          <View style={styles.heroStats}>
            <View style={styles.heroStat}>
              <Text style={styles.heroStatLabel}>Bills</Text>
              <Text style={styles.heroStatValue}>{billCount}</Text>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStat}>
              <Text style={styles.heroStatLabel}>GST</Text>
              <Text style={styles.heroStatValue}>{formatInr(taxTotal)}</Text>
            </View>
          </View>
        </View>
      )}

      <View style={styles.panel}>
        <Text style={styles.sectionLabel}>Period</Text>
        <View style={styles.chipRow}>
          {(['today', 'week', 'month', 'custom'] as PeriodPreset[]).map((p) => {
            const on = activePeriodPreset === p;
            const label =
              p === 'today' ? 'Today' : p === 'week' ? '7 days' : p === 'month' ? 'Month' : 'Custom';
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
                  onPeriodChange(
                    normalizeSalesPeriod(
                      salesPeriodForPreset(p === 'week' ? 'week' : p === 'today' ? 'today' : 'month'),
                    ),
                  );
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
            value={
              new Date(
                `${(dateField === 'to' ? period.to : period.from) || calendarDateFromPicker(new Date())}T12:00:00+05:30`,
              )
            }
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={(e, d) => onPickDate(dateField, e, d)}
          />
        ) : null}

        <Text style={[styles.sectionLabel, { marginTop: spacing.md }]}>Scope</Text>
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
          <Pressable onPress={() => setPickerOpen(scopeMode)} style={styles.scopePickRow}>
            <Text style={styles.scopePickLabel} numberOfLines={1}>
              {scopeMode === 'company'
                ? companyOptions.find((c) => c.id === selectedCompanyId)?.label ?? 'Choose child company'
                : branchOptions.find((b) => b.id === selectedBranchId)?.label ?? 'Choose branch'}
            </Text>
            <MfgIcon name="chevron-down" size={18} color={TRADE_DESK.forest} />
          </Pressable>
        )}

        <View style={styles.searchWrap}>
          <MfgIcon name="search" size={18} color={TRADE_DESK.muted} />
          <TextInput
            value={search}
            onChangeText={onSearchChange}
            placeholder="Bill no., customer, branch or biller"
            placeholderTextColor={TRADE_DESK.meta}
            style={styles.searchInput}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        </View>
      </View>

      <ManagerBottomSheet
        visible={pickerOpen != null}
        onClose={() => setPickerOpen(null)}
        title={pickerOpen === 'company' ? 'Child company' : 'Retail branch'}
      >
        {pickerItems.map((item) => {
          const on = item.id === pickerSelected;
          return (
            <Pressable
              key={item.id}
              onPress={() => {
                if (pickerOpen === 'company') onSelectCompany(item.id);
                else onSelectBranch(item.id);
                setPickerOpen(null);
              }}
              style={[styles.sheetRow, on && styles.sheetRowOn]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetRowTitle}>{item.label}</Text>
                {item.subtitle ? <Text style={styles.sheetRowSub}>{item.subtitle}</Text> : null}
              </View>
              {on ? <MfgIcon name="check" size={20} color={TRADE_DESK.forest} /> : null}
            </Pressable>
          );
        })}
      </ManagerBottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: TRADE_DESK.bg },
  hero: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 20,
    padding: spacing.lg,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  scopePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  scopePillText: { flex: 1, fontSize: 11, fontWeight: '700', color: '#E8F5EE' },
  heroDates: { fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.7)' },
  heroLabel: { fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.75)', marginTop: spacing.md },
  heroAmount: { fontSize: 32, fontWeight: '800', color: '#fff', letterSpacing: -0.5 },
  payRow: {
    flexDirection: 'row',
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.2)',
  },
  payCell: { flex: 1, alignItems: 'center' },
  payDivider: { width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.2)' },
  payLbl: { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.7)' },
  payVal: { fontSize: 13, fontWeight: '800', color: '#fff', marginTop: 4 },
  heroStats: {
    flexDirection: 'row',
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.2)',
  },
  heroStat: { flex: 1, alignItems: 'center' },
  heroStatDivider: { width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.2)' },
  heroStatLabel: { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.65)' },
  heroStatValue: { fontSize: 15, fontWeight: '800', color: '#fff', marginTop: 4 },
  panel: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 18,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  sectionLabel: { fontSize: 11, fontWeight: '800', color: TRADE_DESK.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: TRADE_DESK.bg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  chipOn: { backgroundColor: TRADE_DESK.forest, borderColor: TRADE_DESK.forest },
  chipText: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.muted },
  chipTextOn: { color: '#fff' },
  scopeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: TRADE_DESK.bg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  scopeChipText: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.forest },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  dateBox: {
    flex: 1,
    backgroundColor: TRADE_DESK.bg,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  dateBoxLabel: { fontSize: 10, fontWeight: '700', color: TRADE_DESK.muted },
  dateBoxValue: { fontSize: 14, fontWeight: '800', color: TRADE_DESK.text, marginTop: 2 },
  scopePickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
    padding: 12,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.bg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  scopePickLabel: { flex: 1, fontSize: 14, fontWeight: '700', color: TRADE_DESK.text },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: spacing.md,
    backgroundColor: TRADE_DESK.bg,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    paddingHorizontal: 12,
    minHeight: 46,
  },
  searchInput: { flex: 1, fontSize: 15, fontWeight: '600', color: TRADE_DESK.text, paddingVertical: 8 },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: TRADE_DESK.border,
  },
  sheetRowOn: { backgroundColor: TRADE_DESK.heroBg },
  sheetRowTitle: { fontSize: 15, fontWeight: '700', color: TRADE_DESK.text },
  sheetRowSub: { fontSize: 12, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 2 },
});
