import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { MfgIcon } from './mfg-icons';
import { TRADE_DESK } from '../theme/mfg-tokens';
import type { AttendanceDeskSummary, AttendanceStatus, BranchAttendanceRow } from '../hooks/use-branch-attendance-desk';
import { punchActionLabel } from '../lib/attendance-punch-logic';
import { spacing } from '../theme/design-tokens';

export type AttendanceTab = 'all' | 'present' | 'absent' | 'leave';

const R = 10;

const STATUS_DOT: Record<AttendanceStatus, string> = {
  present: TRADE_DESK.forest,
  absent: TRADE_DESK.alert,
  leave: TRADE_DESK.earth,
};

export function AttendanceDeskHeader({
  branchName,
  workDate,
  onBack,
  onSettings,
}: {
  branchName: string;
  workDate: string;
  onBack?: () => void;
  onSettings?: () => void;
}) {
  const label = new Date(`${workDate}T12:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return (
    <View style={styles.header}>
      <View style={styles.headerRow}>
        {onBack ? (
          <Pressable onPress={onBack} hitSlop={8} style={styles.backBtn}>
            <View style={{ transform: [{ rotate: '90deg' }] }}>
              <MfgIcon name="chevron-down" size={22} color={TRADE_DESK.text} />
            </View>
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Attendance</Text>
          <Text style={styles.headerSub}>{branchName} · {label}</Text>
        </View>
        {onSettings ? (
          <Pressable onPress={onSettings} hitSlop={8} style={styles.backBtn}>
            <MfgIcon name="shield" size={20} color={TRADE_DESK.primary} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function AttendanceSummaryStrip({ summary }: { summary: AttendanceDeskSummary }) {
  const items = [
    { label: 'Staff', value: summary.total },
    { label: 'In', value: summary.present },
    { label: 'Out', value: summary.absent },
    { label: 'Leave', value: summary.onLeave },
  ];
  return (
    <View style={styles.strip}>
      {items.map((it) => (
        <View key={it.label} style={styles.stripItem}>
          <Text style={styles.stripValue}>{it.value}</Text>
          <Text style={styles.stripLabel}>{it.label}</Text>
        </View>
      ))}
    </View>
  );
}

export function AttendanceTabs({
  summary,
  active,
  onChange,
}: {
  summary: AttendanceDeskSummary;
  active: AttendanceTab;
  onChange: (t: AttendanceTab) => void;
}) {
  const tabs: Array<{ id: AttendanceTab; label: string }> = [
    { id: 'all', label: `All ${summary.total}` },
    { id: 'present', label: `In ${summary.present}` },
    { id: 'absent', label: `Out ${summary.absent}` },
    { id: 'leave', label: `Leave ${summary.onLeave}` },
  ];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
      {tabs.map((t) => {
        const on = active === t.id;
        return (
          <Pressable key={t.id} onPress={() => onChange(t.id)} style={[styles.tab, on && styles.tabOn]}>
            <Text style={[styles.tabText, on && styles.tabTextOn]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function AttendanceSearch({ value, onChangeText }: { value: string; onChangeText: (v: string) => void }) {
  return (
    <View style={styles.search}>
      <MfgIcon name="search" size={18} color={TRADE_DESK.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder="Search employee"
        placeholderTextColor={TRADE_DESK.meta}
        style={styles.searchInput}
      />
    </View>
  );
}

export function AttendanceEmployeeCard({
  row,
  onPress,
  onFaceEnroll,
  onVoidCheckout,
}: {
  row: BranchAttendanceRow;
  onPress?: () => void;
  onFaceEnroll?: () => void;
  onVoidCheckout?: () => void;
}) {
  const timeLine =
    row.checkInAt || row.checkOutAt
      ? `In ${row.checkInAt ?? '—'}  ·  Out ${row.checkOutAt ?? '—'}`
      : row.status === 'leave'
        ? 'On leave'
        : 'Not punched today';

  const action =
    !row.punchReady
      ? { label: 'Face setup', tone: 'muted' as const }
      : row.nextPunch === 'DONE'
        ? { label: 'Done', tone: 'done' as const }
        : row.nextPunch === 'CHECK_OUT'
          ? { label: punchActionLabel(row.nextPunch), tone: 'checkout' as const }
          : { label: punchActionLabel(row.nextPunch), tone: 'primary' as const };

  return (
    <Pressable onPress={onPress} style={styles.row}>
      <View style={[styles.dot, { backgroundColor: STATUS_DOT[row.status] }]} />
      <View style={styles.rowBody}>
        <Text style={styles.rowName}>{row.fullName}</Text>
        <Text style={styles.rowMeta}>{row.employeeCode}</Text>
        <Text style={styles.rowTime}>{timeLine}</Text>
      </View>
      {!row.punchReady && onFaceEnroll ? (
        <Pressable onPress={onFaceEnroll} style={styles.chipMuted}>
          <Text style={styles.chipMutedText}>Face</Text>
        </Pressable>
      ) : onVoidCheckout && row.nextPunch === 'DONE' && row.checkOutAt ? (
        <Pressable onPress={onVoidCheckout} style={styles.chipUndo}>
          <Text style={styles.chipUndoText}>Undo out</Text>
        </Pressable>
      ) : (
        <View
          style={[
            styles.chip,
            action.tone === 'primary' && styles.chipPrimary,
            action.tone === 'checkout' && styles.chipCheckout,
            action.tone === 'done' && styles.chipDone,
            action.tone === 'muted' && styles.chipMuted,
          ]}
        >
          <Text
            style={[
              styles.chipText,
              action.tone === 'primary' && styles.chipTextOn,
              action.tone === 'checkout' && styles.chipTextOn,
              action.tone === 'done' && styles.chipTextDone,
            ]}
          >
            {action.label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: spacing.md },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerTitle: { fontSize: 22, fontWeight: '800', color: TRADE_DESK.text, letterSpacing: -0.3 },
  headerSub: { fontSize: 13, color: TRADE_DESK.muted, marginTop: 2 },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: TRADE_DESK.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.divider,
  },
  strip: {
    flexDirection: 'row',
    backgroundColor: TRADE_DESK.surface,
    borderRadius: R,
    paddingVertical: 12,
    marginBottom: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.divider,
  },
  stripItem: { flex: 1, alignItems: 'center' },
  stripValue: { fontSize: 18, fontWeight: '800', color: TRADE_DESK.text },
  stripLabel: { fontSize: 10, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 2, textTransform: 'uppercase' },
  tabRow: { gap: 8, paddingBottom: spacing.sm },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.divider,
  },
  tabOn: { backgroundColor: TRADE_DESK.forestDeep, borderColor: TRADE_DESK.forestDeep },
  tabText: { fontSize: 12, fontWeight: '600', color: TRADE_DESK.textSecondary },
  tabTextOn: { color: '#fff' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: R,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.divider,
    paddingHorizontal: 14,
    marginBottom: spacing.sm,
  },
  searchInput: { flex: 1, paddingVertical: 11, color: TRADE_DESK.text, fontSize: 15 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: TRADE_DESK.divider,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  rowBody: { flex: 1 },
  rowName: { fontSize: 16, fontWeight: '700', color: TRADE_DESK.text },
  rowMeta: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 1 },
  rowTime: { fontSize: 12, color: TRADE_DESK.textSecondary, marginTop: 4, fontWeight: '500' },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    minWidth: 88,
    alignItems: 'center',
  },
  chipPrimary: { backgroundColor: TRADE_DESK.forestDeep },
  chipCheckout: { backgroundColor: '#DC2626' },
  chipDone: { backgroundColor: TRADE_DESK.surfaceMuted },
  chipMuted: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: TRADE_DESK.surfaceMuted,
    borderWidth: 1,
    borderColor: TRADE_DESK.divider,
  },
  chipText: { fontSize: 12, fontWeight: '800', color: TRADE_DESK.textSecondary },
  chipTextOn: { color: '#fff' },
  chipTextDone: { color: TRADE_DESK.muted },
  chipMutedText: { fontSize: 12, fontWeight: '700', color: TRADE_DESK.primary },
  chipUndo: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: 1,
    borderColor: TRADE_DESK.alert,
  },
  chipUndoText: { fontSize: 11, fontWeight: '800', color: TRADE_DESK.alert },
});
