import React, { useMemo, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { MfgIcon } from '../mfg-icons';
import { formatInr } from '../../lib/format';
import { imageSourceUri, resolvePublicUrl } from '../../lib/media-url';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { ManagerBottomSheet } from './branch-manager-dashboard';
import {
  calendarDateFromPicker,
  normalizeSalesPeriod,
  salesPeriodForPreset,
} from '../../screens/manufacturing/sales/sales-report-period';
import type { TreasuryPeriod } from './treasury-period-picker';
import { splitProductTitle } from '../../screens/manufacturing/sales/item-sales-display.util';
import type { BrandSalesRow, ItemSalesRow } from '../../screens/manufacturing/sales/item-sales-rollup';

type PeriodPreset = 'today' | 'week' | 'month' | 'custom';

function formatPeriodRange(period: TreasuryPeriod): string {
  const fmt = (iso: string) => {
    const d = new Date(`${iso}T12:00:00+05:30`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };
  if (period.from === period.to) return fmt(period.from);
  return `${fmt(period.from)} – ${fmt(period.to)}`;
}

export function ItemSalesFilterBar({
  period,
  brandLabel,
  scopeLabel,
  showScope,
  onOpenPeriod,
  onOpenBrand,
  onOpenScope,
}: {
  period: TreasuryPeriod;
  brandLabel: string;
  scopeLabel?: string;
  showScope?: boolean;
  onOpenPeriod: () => void;
  onOpenBrand: () => void;
  onOpenScope?: () => void;
}) {
  return (
    <View style={styles.filterWrap}>
      {showScope && scopeLabel && onOpenScope ? (
        <Pressable style={styles.scopeChip} onPress={onOpenScope}>
          <MfgIcon name="business" size={16} color={TRADE_DESK.forest} />
          <Text style={styles.scopeChipText} numberOfLines={1}>{scopeLabel}</Text>
          <MfgIcon name="chevron-down" size={14} color={TRADE_DESK.muted} />
        </Pressable>
      ) : null}
      <View style={styles.filterBar}>
        <Pressable style={styles.filterChip} onPress={onOpenPeriod}>
          <MfgIcon name="calendar" size={16} color={TRADE_DESK.forest} />
          <Text style={styles.filterChipText} numberOfLines={1}>{formatPeriodRange(period)}</Text>
          <MfgIcon name="chevron-down" size={14} color={TRADE_DESK.muted} />
        </Pressable>
        <Pressable style={styles.filterChip} onPress={onOpenBrand}>
          <MfgIcon name="tag" size={16} color={TRADE_DESK.forest} />
          <Text style={styles.filterChipText} numberOfLines={1}>{brandLabel}</Text>
          <MfgIcon name="chevron-down" size={14} color={TRADE_DESK.muted} />
        </Pressable>
      </View>
    </View>
  );
}

export type ItemSalesScopeOption = { id: string; label: string; subtitle?: string };

export function ItemSalesScopeSheet({
  visible,
  scopeMode,
  onScopeModeChange,
  companyOptions,
  branchOptions,
  selectedCompanyId,
  selectedBranchId,
  onSelectCompany,
  onSelectBranch,
  onClose,
}: {
  visible: boolean;
  scopeMode: 'all' | 'company' | 'branch';
  onScopeModeChange: (m: 'all' | 'company' | 'branch') => void;
  companyOptions: ItemSalesScopeOption[];
  branchOptions: ItemSalesScopeOption[];
  selectedCompanyId: string | null;
  selectedBranchId: string | null;
  onSelectCompany: (id: string) => void;
  onSelectBranch: (id: string) => void;
  onClose: () => void;
}) {
  const modes: Array<{ id: 'all' | 'company' | 'branch'; label: string }> = [
    { id: 'all', label: 'All companies & branches' },
    { id: 'company', label: 'One company' },
    { id: 'branch', label: 'One branch' },
  ];
  return (
    <ManagerBottomSheet visible={visible} onClose={onClose} title="Scope" subtitle="Which outlets to include">
      <View style={styles.chipRow}>
        {modes.map((m) => {
          const on = scopeMode === m.id;
          return (
            <Pressable key={m.id} style={[styles.chip, on && styles.chipOn]} onPress={() => onScopeModeChange(m.id)}>
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{m.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {scopeMode === 'company' ? (
        <>
          <Text style={styles.sheetSection}>Company</Text>
          {companyOptions.map((c) => {
            const on = selectedCompanyId === c.id;
            return (
              <Pressable
                key={c.id}
                style={styles.brandRow}
                onPress={() => {
                  onSelectCompany(c.id);
                  onClose();
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.brandRowText, on && styles.brandRowTextOn]}>{c.label}</Text>
                  {c.subtitle ? <Text style={styles.brandRowSub}>{c.subtitle}</Text> : null}
                </View>
                {on ? <MfgIcon name="check" size={18} color={TRADE_DESK.forest} /> : null}
              </Pressable>
            );
          })}
        </>
      ) : null}
      {scopeMode === 'branch' ? (
        <>
          <Text style={styles.sheetSection}>Branch</Text>
          {branchOptions.map((b) => {
            const on = selectedBranchId === b.id;
            return (
              <Pressable
                key={b.id}
                style={styles.brandRow}
                onPress={() => {
                  onSelectBranch(b.id);
                  onClose();
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.brandRowText, on && styles.brandRowTextOn]}>{b.label}</Text>
                  {b.subtitle ? <Text style={styles.brandRowSub}>{b.subtitle}</Text> : null}
                </View>
                {on ? <MfgIcon name="check" size={18} color={TRADE_DESK.forest} /> : null}
              </Pressable>
            );
          })}
        </>
      ) : null}
      <Pressable style={styles.doneBtn} onPress={onClose}>
        <Text style={styles.doneBtnText}>Done</Text>
      </Pressable>
    </ManagerBottomSheet>
  );
}

export function ItemSalesPeriodSheet({
  visible,
  period,
  onClose,
  onChange,
}: {
  visible: boolean;
  period: TreasuryPeriod;
  onClose: () => void;
  onChange: (p: TreasuryPeriod) => void;
}) {
  const [dateField, setDateField] = useState<'from' | 'to' | null>(null);
  const [customOpen, setCustomOpen] = useState(false);

  const preset: PeriodPreset = useMemo(() => {
    const today = salesPeriodForPreset('today');
    const week = salesPeriodForPreset('week');
    const month = salesPeriodForPreset('month');
    if (period.from === today.from && period.to === today.to) return 'today';
    if (period.from === week.from && period.to === week.to) return 'week';
    if (period.from === month.from && period.to === month.to) return 'month';
    return 'custom';
  }, [period]);

  const onPickDate = (field: 'from' | 'to', event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') setDateField(null);
    if (event.type === 'dismissed' || !date) return;
    const v = calendarDateFromPicker(date);
    if (field === 'from') {
      const to = period.to < v ? v : period.to;
      onChange(normalizeSalesPeriod({ from: v, to }));
    } else {
      const from = period.from > v ? v : period.from;
      onChange(normalizeSalesPeriod({ from, to: v }));
    }
    if (Platform.OS === 'ios') setDateField(null);
  };

  return (
    <ManagerBottomSheet visible={visible} onClose={onClose} title="Period" subtitle="India calendar dates">
      <View style={styles.chipRow}>
        {(['today', 'week', 'month', 'custom'] as PeriodPreset[]).map((p) => {
          const on = (customOpen ? 'custom' : preset) === p;
          const label = p === 'today' ? 'Today' : p === 'week' ? '7 days' : p === 'month' ? 'Month' : 'Custom';
          return (
            <Pressable
              key={p}
              style={[styles.chip, on && styles.chipOn]}
              onPress={() => {
                if (p === 'custom') {
                  setCustomOpen(true);
                  setDateField('from');
                  return;
                }
                setCustomOpen(false);
                onChange(normalizeSalesPeriod(salesPeriodForPreset(p === 'week' ? 'week' : p === 'today' ? 'today' : 'month')));
              }}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      {(customOpen || preset === 'custom' || dateField) && (
        <View style={styles.dateRow}>
          <Pressable style={styles.dateBox} onPress={() => setDateField('from')}>
            <Text style={styles.dateLbl}>From</Text>
            <Text style={styles.dateVal}>{period.from}</Text>
          </Pressable>
          <Text style={styles.dateArrow}>→</Text>
          <Pressable style={styles.dateBox} onPress={() => setDateField('to')}>
            <Text style={styles.dateLbl}>To</Text>
            <Text style={styles.dateVal}>{period.to}</Text>
          </Pressable>
        </View>
      )}
      {dateField ? (
        <DateTimePicker
          value={new Date(`${(dateField === 'to' ? period.to : period.from) || calendarDateFromPicker(new Date())}T12:00:00+05:30`)}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={(e, d) => onPickDate(dateField, e, d)}
        />
      ) : null}
      <Pressable style={styles.doneBtn} onPress={onClose}>
        <Text style={styles.doneBtnText}>Apply</Text>
      </Pressable>
    </ManagerBottomSheet>
  );
}

export function ItemSalesBrandSheet({
  visible,
  brands,
  selectedBrandKey,
  onClose,
  onSelect,
}: {
  visible: boolean;
  brands: BrandSalesRow[];
  selectedBrandKey: string | null;
  onClose: () => void;
  onSelect: (brandKey: string | null) => void;
}) {
  return (
    <ManagerBottomSheet visible={visible} onClose={onClose} title="Brand" subtitle="Filter item list">
      <Pressable
        style={styles.brandRow}
        onPress={() => {
          onSelect(null);
          onClose();
        }}
      >
        <Text style={[styles.brandRowText, !selectedBrandKey && styles.brandRowTextOn]}>All brands</Text>
        {!selectedBrandKey ? <MfgIcon name="check" size={18} color={TRADE_DESK.forest} /> : null}
      </Pressable>
      {brands.map((b) => {
        const on = selectedBrandKey === b.brandKey;
        return (
          <Pressable
            key={b.brandKey}
            style={styles.brandRow}
            onPress={() => {
              onSelect(b.brandKey);
              onClose();
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.brandRowText, on && styles.brandRowTextOn]}>{b.brandName}</Text>
              <Text style={styles.brandRowSub}>
                {b.skuCount} SKU · {formatInr(b.amount)}
              </Text>
            </View>
            {on ? <MfgIcon name="check" size={18} color={TRADE_DESK.forest} /> : null}
          </Pressable>
        );
      })}
    </ManagerBottomSheet>
  );
}

export function ItemSalesBrandSummary({
  brands,
  selectedBrandKey,
  onSelectBrand,
}: {
  brands: BrandSalesRow[];
  selectedBrandKey: string | null;
  onSelectBrand: (key: string | null) => void;
}) {
  if (brands.length <= 1) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.brandScroll} contentContainerStyle={styles.brandScrollInner}>
      <Pressable
        style={[styles.brandPill, !selectedBrandKey && styles.brandPillOn]}
        onPress={() => onSelectBrand(null)}
      >
        <Text style={[styles.brandPillText, !selectedBrandKey && styles.brandPillTextOn]}>All</Text>
      </Pressable>
      {brands.map((b) => {
        const on = selectedBrandKey === b.brandKey;
        return (
          <Pressable
            key={b.brandKey}
            style={[styles.brandPill, on && styles.brandPillOn]}
            onPress={() => onSelectBrand(on ? null : b.brandKey)}
          >
            <Text style={[styles.brandPillText, on && styles.brandPillTextOn]} numberOfLines={1}>
              {b.brandName}
            </Text>
            <Text style={[styles.brandPillAmt, on && styles.brandPillTextOn]}>{formatInr(b.amount)}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function ItemSalesRowCard({ row }: { row: ItemSalesRow }) {
  const { title, subtitle } = splitProductTitle(row.productName, row.variantName);
  const uri = imageSourceUri(row.imageUrl ? resolvePublicUrl(row.imageUrl) ?? row.imageUrl : undefined);
  const brandLabel = row.brandName?.trim();
  const showBrand = Boolean(brandLabel && brandLabel !== 'Unbranded');
  return (
    <View style={styles.itemCard}>
      <View style={styles.thumb}>
        {uri ? (
          <Image source={{ uri }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
        ) : (
          <MfgIcon name="cube" size={22} color={TRADE_DESK.muted} />
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        {showBrand ? (
          <View style={styles.itemBrandPill}>
            <Text style={styles.itemBrandPillText} numberOfLines={1}>{brandLabel}</Text>
          </View>
        ) : null}
        <Text style={styles.itemTitle} numberOfLines={2}>{title}</Text>
        {subtitle ? <Text style={styles.itemSub}>{subtitle}</Text> : null}
        <Text style={styles.itemQty}>{Math.round(row.qty)} units sold</Text>
      </View>
      <Text style={styles.itemAmt}>{formatInr(row.amount)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  filterWrap: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  scopeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  scopeChipText: { flex: 1, fontSize: 13, fontWeight: '800', color: TRADE_DESK.text },
  sheetSection: {
    fontSize: 11,
    fontWeight: '800',
    color: TRADE_DESK.muted,
    textTransform: 'uppercase',
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  filterBar: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  filterChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  filterChipText: { flex: 1, fontSize: 12, fontWeight: '700', color: TRADE_DESK.text },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.md },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: TRADE_DESK.bg,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  chipOn: { backgroundColor: TRADE_DESK.forest, borderColor: TRADE_DESK.forest },
  chipText: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.muted },
  chipTextOn: { color: '#fff' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: spacing.sm },
  dateBox: {
    flex: 1,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    borderRadius: 10,
    padding: 10,
    backgroundColor: TRADE_DESK.surface,
  },
  dateLbl: { fontSize: 10, fontWeight: '700', color: TRADE_DESK.muted, textTransform: 'uppercase' },
  dateVal: { fontSize: 14, fontWeight: '800', color: TRADE_DESK.text, marginTop: 4 },
  dateArrow: { color: TRADE_DESK.muted, fontWeight: '700' },
  doneBtn: {
    marginTop: spacing.md,
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  doneBtnText: { color: '#fff', fontWeight: '800' },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: TRADE_DESK.border,
    gap: spacing.sm,
  },
  brandRowText: { fontSize: 15, fontWeight: '600', color: TRADE_DESK.text },
  brandRowTextOn: { color: TRADE_DESK.forest, fontWeight: '800' },
  brandRowSub: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 2 },
  brandScroll: { marginBottom: spacing.md },
  brandScrollInner: { paddingHorizontal: spacing.lg, gap: 8 },
  brandPill: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    maxWidth: 160,
  },
  brandPillOn: { backgroundColor: TRADE_DESK.forest, borderColor: TRADE_DESK.forest },
  brandPillText: { fontSize: 12, fontWeight: '800', color: TRADE_DESK.text },
  brandPillTextOn: { color: '#fff' },
  brandPillAmt: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.muted, marginTop: 2 },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    padding: spacing.md,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.bg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemBrandPill: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    backgroundColor: TRADE_DESK.forest + '18',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 6,
  },
  itemBrandPillText: { fontSize: 11, fontWeight: '800', color: TRADE_DESK.forest },
  itemTitle: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.text },
  itemSub: { fontSize: 13, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 2 },
  itemQty: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 4 },
  itemAmt: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.forest },
});
