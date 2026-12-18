import React, { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { addIstCalendarDays, istCalendarDate, monthStart } from '../../lib/format';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';

export type TreasuryPeriod = { from: string; to: string };

type Preset = 'today' | 'week' | 'month' | 'lastMonth';

function weekStartIso(): string {
  const today = istCalendarDate();
  const d = new Date(`${today}T12:00:00+05:30`);
  const day = d.getDay();
  const diff = day === 0 ? 6 : day - 1;
  d.setDate(d.getDate() - diff);
  return istCalendarDate(d);
}

export function treasuryPeriodForPreset(preset: Preset): TreasuryPeriod {
  const to = istCalendarDate();
  if (preset === 'today') return { from: to, to };
  if (preset === 'week') return { from: weekStartIso(), to };
  if (preset === 'lastMonth') {
    const fromThisMonth = monthStart();
    const end = addIstCalendarDays(fromThisMonth, -1);
    return { from: `${end.slice(0, 7)}-01`, to: end };
  }
  return { from: monthStart(), to };
}

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

export function TreasuryPeriodPicker({
  period,
  onChange,
  allowCustom = false,
}: {
  period: TreasuryPeriod;
  onChange: (p: TreasuryPeriod) => void;
  /** Show Custom chip + tap to pick from / to dates (reports). */
  allowCustom?: boolean;
}) {
  const [dateField, setDateField] = useState<'from' | 'to' | null>(null);

  const active = useMemo(() => {
    const month = treasuryPeriodForPreset('month');
    const lastMonth = treasuryPeriodForPreset('lastMonth');
    const week = treasuryPeriodForPreset('week');
    const today = treasuryPeriodForPreset('today');
    if (period.from === today.from && period.to === today.to) return 'today';
    if (period.from === week.from && period.to === week.to) return 'week';
    if (period.from === month.from && period.to === month.to) return 'month';
    if (period.from === lastMonth.from && period.to === lastMonth.to) return 'lastMonth';
    return 'custom';
  }, [period]);

  const setPreset = (p: Preset) => onChange(treasuryPeriodForPreset(p));

  const onPickDate = (field: 'from' | 'to', event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') setDateField(null);
    if (event.type === 'dismissed' || !date) return;
    const v = isoDate(date);
    if (field === 'from') {
      const to = period.to < v ? v : period.to;
      onChange({ from: v, to });
    } else {
      const from = period.from > v ? v : period.from;
      onChange({ from, to: v });
    }
    if (Platform.OS === 'ios') setDateField(null);
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Period</Text>
      <View style={styles.row}>
        {(['today', 'week', 'month', 'lastMonth'] as Preset[]).map((p) => (
          <Pressable
            key={p}
            onPress={() => setPreset(p)}
            style={[styles.chip, active === p && styles.chipActive]}
          >
            <Text style={[styles.chipText, active === p && styles.chipTextActive]}>
              {p === 'today'
                ? 'Today'
                : p === 'week'
                  ? 'This week'
                  : p === 'lastMonth'
                    ? 'Last month'
                    : 'This month'}
            </Text>
          </Pressable>
        ))}
        {allowCustom ? (
          <Pressable
            onPress={() => onChange({ ...period })}
            style={[styles.chip, active === 'custom' && styles.chipActive]}
          >
            <Text style={[styles.chipText, active === 'custom' && styles.chipTextActive]}>Custom</Text>
          </Pressable>
        ) : null}
      </View>
      {allowCustom ? (
        <View style={styles.customRow}>
          <Pressable onPress={() => setDateField('from')} style={styles.dateBtn}>
            <Text style={styles.dateBtnLabel}>From</Text>
            <Text style={styles.dateBtnValue}>{period.from}</Text>
          </Pressable>
          <Text style={styles.dateArrow}>→</Text>
          <Pressable onPress={() => setDateField('to')} style={styles.dateBtn}>
            <Text style={styles.dateBtnLabel}>To</Text>
            <Text style={styles.dateBtnValue}>{period.to}</Text>
          </Pressable>
        </View>
      ) : (
        <Text style={styles.range}>
          {period.from} → {period.to}
        </Text>
      )}
      {dateField ? (
        <DateTimePicker
          value={new Date((dateField === 'to' ? period.to : period.from) || isoDate(new Date()))}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={(e, d) => onPickDate(dateField, e, d)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: 14,
    backgroundColor: TRADE_DESK.card,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: TRADE_DESK.muted,
    marginBottom: spacing.sm,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: TRADE_DESK.bg,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  chipActive: {
    backgroundColor: TRADE_DESK.primary,
    borderColor: TRADE_DESK.primary,
  },
  chipText: { fontSize: 13, fontWeight: '600', color: TRADE_DESK.text },
  chipTextActive: { color: '#fff' },
  range: { marginTop: spacing.sm, fontSize: 12, color: TRADE_DESK.muted },
  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: spacing.sm,
  },
  dateBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: TRADE_DESK.bg,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  dateBtnLabel: { fontSize: 10, fontWeight: '700', color: TRADE_DESK.muted, textTransform: 'uppercase' },
  dateBtnValue: { fontSize: 14, fontWeight: '700', color: TRADE_DESK.text, marginTop: 2 },
  dateArrow: { fontSize: 14, color: TRADE_DESK.muted, fontWeight: '600' },
});
