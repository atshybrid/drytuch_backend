import React from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MfgIcon } from '../../../components/mfg-icons';
import { hrTabFabBottomOffset } from '../HrShell';
import type { HrWorkforceScope } from '../hr-employee-query';
import { inr } from '../hrRules';
import { B, tabular } from '../theme';
import { BottomSheet } from './sheets';
import { Pill, Row, RowGroup } from './primitives';

export type HrPayrollTab = 'runs' | 'payslips' | 'advances' | 'deductions';

const TABS: { key: HrPayrollTab; label: string }[] = [
  { key: 'runs', label: 'Runs' },
  { key: 'payslips', label: 'Payslips' },
  { key: 'advances', label: 'Advances' },
  { key: 'deductions', label: 'Deductions' },
];

export function HrPayrollAppBar({
  search,
  onSearchChange,
  placeholder,
  filterBadge,
  onOpenFilters,
}: {
  search: string;
  onSearchChange: (q: string) => void;
  placeholder: string;
  filterBadge: number;
  onOpenFilters: () => void;
}) {
  return (
    <View style={styles.appBar}>
      <View style={styles.appBarRow}>
        <View style={styles.searchBox}>
          <MfgIcon name="search" size={20} color={B.muted} />
          <TextInput
            value={search}
            onChangeText={onSearchChange}
            placeholder={placeholder}
            placeholderTextColor={B.muted}
            style={styles.searchInput}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        </View>
        <Pressable onPress={onOpenFilters} style={styles.filterBtn} accessibilityLabel="Payroll scope filters">
          <MfgIcon name="filter" size={22} color={filterBadge ? B.greenDark : B.ink} />
          {filterBadge > 0 ? (
            <View style={styles.filterBadge}>
              <Text style={styles.filterBadgeText}>{filterBadge > 9 ? '9+' : filterBadge}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>
    </View>
  );
}

const SCOPE_TABS: { key: HrWorkforceScope; label: string }[] = [
  { key: '', label: 'All' },
  { key: 'branch', label: 'Outlets' },
  { key: 'company', label: 'HQ' },
];

export function HrPayrollScopeStrip({
  workforceScope,
  onWorkforceScope,
  scopeCaption,
  previewHeadcount,
}: {
  workforceScope: HrWorkforceScope;
  onWorkforceScope: (s: HrWorkforceScope) => void;
  scopeCaption: string;
  previewHeadcount?: number;
}) {
  return (
    <View style={styles.scopeCard}>
      <View style={styles.scopeRow}>
        {SCOPE_TABS.map((tab) => {
          const on = workforceScope === tab.key;
          return (
            <Pressable
              key={tab.key || 'all'}
              onPress={() => onWorkforceScope(tab.key)}
              style={[styles.scopeChip, on && styles.scopeChipOn]}
            >
              <Text style={[styles.scopeChipText, on && styles.scopeChipTextOn]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.scopeCaption} numberOfLines={2}>
        {scopeCaption}
        {previewHeadcount != null ? (
          <>
            {' · '}
            <Text style={[styles.scopeCaptionBold, tabular]}>{previewHeadcount}</Text> in preview
          </>
        ) : null}
      </Text>
    </View>
  );
}

export function HrPayrollTabStrip({
  tab,
  onTab,
  counts,
}: {
  tab: HrPayrollTab;
  onTab: (t: HrPayrollTab) => void;
  counts: Record<HrPayrollTab, number>;
}) {
  return (
    <View style={styles.tabStrip}>
      {TABS.map((t) => {
        const on = tab === t.key;
        const n = counts[t.key];
        return (
          <Pressable key={t.key} onPress={() => onTab(t.key)} style={[styles.tabBtn, on && styles.tabBtnOn]}>
            <Text style={[styles.tabBtnText, on && styles.tabBtnTextOn]} numberOfLines={1}>
              {t.label}
            </Text>
            {n > 0 ? (
              <View style={[styles.tabBadge, on && styles.tabBadgeOn]}>
                <Text style={[styles.tabBadgeText, on && styles.tabBadgeTextOn, tabular]}>{n > 99 ? '99+' : n}</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function HrPayrollKpiStrip({
  draftRuns,
  openAdvances,
  previewNet,
  periodLabel,
}: {
  draftRuns: number;
  openAdvances: number;
  previewNet?: number;
  periodLabel?: string;
}) {
  return (
    <View style={styles.kpiStrip}>
      <View style={styles.kpiCell}>
        <Text style={[styles.kpiVal, tabular]}>{draftRuns}</Text>
        <Text style={styles.kpiLabel}>Draft runs</Text>
      </View>
      <View style={styles.kpiCell}>
        <Text style={[styles.kpiVal, tabular]}>{openAdvances}</Text>
        <Text style={styles.kpiLabel}>Open adv.</Text>
      </View>
      <View style={[styles.kpiCell, styles.kpiCellWide]}>
        <Text style={[styles.kpiVal, tabular, { color: B.greenDark }]}>
          {previewNet != null ? inr(previewNet) : '—'}
        </Text>
        <Text style={styles.kpiLabel} numberOfLines={1}>
          {periodLabel ? `Est. net · ${periodLabel}` : 'Est. net (MTD)'}
        </Text>
      </View>
    </View>
  );
}

export function HrPayrollPreRunBanner({
  face,
  flags,
  corrections,
  onOpenInbox,
}: {
  face: number;
  flags: number;
  corrections: number;
  onOpenInbox: () => void;
}) {
  if (face === 0 && flags === 0 && corrections === 0) return null;
  return (
    <Pressable onPress={onOpenInbox} style={styles.preRun}>
      <MfgIcon name="alert" size={20} color={B.amber} />
      <Text style={styles.preRunText} numberOfLines={2}>
        Before approve: {face} face · {flags} flags · {corrections} corrections — tap inbox
      </Text>
      <MfgIcon name="chevron-right" size={18} color={B.muted} />
    </Pressable>
  );
}

export function HrPayrollFab({ visible, onPress, label }: { visible: boolean; onPress: () => void; label: string }) {
  if (!visible) return null;
  const bottom = hrTabFabBottomOffset();
  return (
    <Pressable
      onPress={onPress}
      style={[styles.fab, { bottom }]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <MfgIcon name="add" size={28} color={B.onGreen} />
    </Pressable>
  );
}

export function HrPayrollQuickAddRow({
  canEdit,
  tab,
  onAdvance,
  onDeduction,
}: {
  canEdit: boolean;
  tab: HrPayrollTab;
  onAdvance: () => void;
  onDeduction: () => void;
}) {
  if (!canEdit || (tab !== 'advances' && tab !== 'deductions')) return null;
  return (
    <Pressable
      onPress={tab === 'advances' ? onAdvance : onDeduction}
      style={styles.quickAdd}
    >
      <MfgIcon name="add" size={20} color={B.greenDark} />
      <Text style={styles.quickAddText}>{tab === 'advances' ? 'Record advance' : 'Record deduction'}</Text>
    </Pressable>
  );
}

export type PayslipDetail = {
  employeeName: string;
  employeeCode: string;
  periodLabel: string;
  status: string;
  daysPresent?: number;
  baseAmount?: number;
  gross?: number;
  netPay: number;
  pf?: number;
  esi?: number;
  tds?: number;
  fine?: number;
  advance?: number;
  other?: number;
  incentives?: number;
  branchIncentive?: number;
};

export function HrPayslipSheet({
  visible,
  detail,
  onClose,
  onOpenRun,
}: {
  visible: boolean;
  detail: PayslipDetail | null;
  onClose: () => void;
  onOpenRun?: () => void;
}) {
  if (!detail) return null;
  const rows: [string, number | undefined][] = [
    ['Basic / base', detail.baseAmount],
    ['Branch incentive', detail.branchIncentive],
    ['Incentives', detail.incentives],
    ['PF', detail.pf],
    ['ESI', detail.esi],
    ['TDS', detail.tds],
    ['Fine', detail.fine],
    ['Advance recovery', detail.advance],
    ['Other deductions', detail.other],
  ];
  return (
    <BottomSheet visible={visible} onClose={onClose} title={detail.employeeName} sub={`${detail.employeeCode} · ${detail.periodLabel}`}>
      <View style={styles.payslipStatus}>
        <Pill tone={detail.status === 'PAID' ? 'ok' : detail.status === 'APPROVED' ? 'warn' : 'mute'}>
          {detail.status}
        </Pill>
        {detail.daysPresent != null ? (
          <Text style={styles.payslipDays}>
            Paid days: <Text style={tabular}>{detail.daysPresent}</Text>
          </Text>
        ) : null}
      </View>
      <Text style={styles.payslipSection}>Earnings & deductions</Text>
      {rows.map(([label, val]) =>
        val != null && val !== 0 ? (
          <View key={label} style={styles.payslipRow}>
            <Text style={styles.payslipRowLabel}>{label}</Text>
            <Text style={[styles.payslipRowVal, tabular]}>{inr(val)}</Text>
          </View>
        ) : null,
      )}
      <View style={styles.payslipNet}>
        <Text style={styles.payslipNetLabel}>Net pay</Text>
        <Text style={[styles.payslipNetVal, tabular]}>{inr(detail.netPay)}</Text>
      </View>
      {onOpenRun ? (
        <Pressable onPress={onOpenRun} style={styles.openRun}>
          <Text style={styles.openRunText}>Open payroll run</Text>
          <MfgIcon name="chevron-right" size={18} color={B.greenDark} />
        </Pressable>
      ) : null}
      <View style={{ height: 16 }} />
    </BottomSheet>
  );
}

export function HrPayrollRunCard({
  label,
  status,
  net,
  onPress,
}: {
  label: string;
  status: string;
  net?: number;
  onPress: () => void;
}) {
  const tone = status === 'PAID' ? 'ok' : status === 'DRAFT' ? 'warn' : status === 'APPROVED' ? 'mute' : 'mute';
  return (
    <Row
      title={label}
      sub={status}
      right={net != null ? inr(net) : undefined}
      pills={[{ tone, text: status }]}
      chevron
      onPress={onPress}
    />
  );
}

export { RowGroup };

const styles = StyleSheet.create({
  appBar: {
    backgroundColor: B.surface,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: B.line,
    ...Platform.select({
      ios: {
        shadowColor: '#11261A',
        shadowOpacity: 0.06,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 3 },
    }),
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: B.bg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: B.line,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchInput: { flex: 1, fontSize: 15, fontWeight: '600', color: B.ink, paddingVertical: 8 },
  appBarRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  filterBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: B.bg,
    borderWidth: 1,
    borderColor: B.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: B.green,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterBadgeText: { fontSize: 10, fontWeight: '800', color: B.onGreen },
  scopeCard: {
    backgroundColor: B.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: B.line,
    padding: 12,
    marginBottom: 12,
  },
  scopeRow: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  scopeChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: B.line,
    backgroundColor: B.bg,
  },
  scopeChipOn: { backgroundColor: B.greenSoft, borderColor: B.green },
  scopeChipText: { fontSize: 12, fontWeight: '700', color: B.muted },
  scopeChipTextOn: { color: B.greenDark },
  scopeCaption: { fontSize: 12, color: B.muted, lineHeight: 16 },
  scopeCaptionBold: { fontWeight: '800', color: B.ink },
  tabStrip: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 12,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 12,
    backgroundColor: B.surface,
    borderWidth: 1,
    borderColor: B.line,
  },
  tabBtnOn: { backgroundColor: B.greenSoft, borderColor: B.green },
  tabBtnText: { fontSize: 11, fontWeight: '700', color: B.muted },
  tabBtnTextOn: { color: B.greenDark },
  tabBadge: {
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: B.track,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  tabBadgeOn: { backgroundColor: B.green },
  tabBadgeText: { fontSize: 9, fontWeight: '800', color: B.muted },
  tabBadgeTextOn: { color: B.onGreen },
  kpiStrip: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
    backgroundColor: B.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: B.line,
    padding: 12,
  },
  kpiCell: { flex: 1, alignItems: 'center' },
  kpiCellWide: { flex: 1.4 },
  kpiVal: { fontSize: 16, fontWeight: '800', color: B.ink },
  kpiLabel: { fontSize: 10, fontWeight: '700', color: B.muted, marginTop: 4, textAlign: 'center' },
  preRun: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    backgroundColor: B.amberSoft,
    borderWidth: 1,
    borderColor: B.amber,
    marginBottom: 12,
  },
  preRunText: { flex: 1, fontSize: 12, fontWeight: '600', color: B.ink, lineHeight: 16 },
  fab: {
    position: 'absolute',
    right: 16,
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: B.green,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#11261A',
        shadowOpacity: 0.2,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 8 },
    }),
  },
  quickAdd: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    marginBottom: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: B.line,
    borderStyle: 'dashed',
    backgroundColor: B.surface,
  },
  quickAddText: { fontSize: 14, fontWeight: '800', color: B.greenDark },
  payslipStatus: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  payslipDays: { fontSize: 13, color: B.muted },
  payslipSection: { fontSize: 12, fontWeight: '800', color: B.muted, textTransform: 'uppercase', marginBottom: 8 },
  payslipRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  payslipRowLabel: { fontSize: 14, color: B.muted },
  payslipRowVal: { fontSize: 14, fontWeight: '700', color: B.ink },
  payslipNet: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: B.line,
  },
  payslipNetLabel: { fontSize: 16, fontWeight: '800', color: B.ink },
  payslipNetVal: { fontSize: 18, fontWeight: '800', color: B.greenDark },
  openRun: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 16,
    paddingVertical: 10,
  },
  openRunText: { fontSize: 14, fontWeight: '800', color: B.greenDark },
});
