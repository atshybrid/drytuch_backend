import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Button, IconButton, Text, useTheme } from 'react-native-paper';
import { addIstCalendarDays, istCalendarDate, todayIso } from '../lib/format';
import { TRADE_DESK } from '../theme/mfg-tokens';
import { spacing } from '../theme/design-tokens';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function parseYmd(ymd: string) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function ymdFromUtc(d: Date) {
  return d.toISOString().slice(0, 10);
}

function monthLabel(ymd: string) {
  const d = parseYmd(ymd);
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

type Props = {
  value: string;
  onChange: (ymd: string) => void;
  formatLabel: (ymd: string) => string;
};

export function FleetLogDatePicker({ value, onChange, formatLabel }: Props) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState(value);

  const today = todayIso();
  const isToday = value === today;

  const grid = useMemo(() => {
    const anchor = parseYmd(viewMonth);
    const year = anchor.getUTCFullYear();
    const month = anchor.getUTCMonth();
    const first = new Date(Date.UTC(year, month, 1));
    const startPad = first.getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const cells: Array<{ ymd: string | null; disabled: boolean }> = [];
    for (let i = 0; i < startPad; i++) cells.push({ ymd: null, disabled: true });
    for (let day = 1; day <= daysInMonth; day++) {
      const ymd = ymdFromUtc(new Date(Date.UTC(year, month, day)));
      cells.push({ ymd, disabled: ymd > today });
    }
    return cells;
  }, [viewMonth, today]);

  const shiftMonth = (delta: number) => {
    const d = parseYmd(viewMonth);
    d.setUTCMonth(d.getUTCMonth() + delta);
    setViewMonth(ymdFromUtc(d));
  };

  return (
    <>
      <View style={styles.bar}>
        <IconButton icon="chevron-left" onPress={() => onChange(addIstCalendarDays(value, -1))} />
        <Pressable style={styles.centerTap} onPress={() => { setViewMonth(value); setOpen(true); }}>
          <Text variant="titleSmall" style={{ fontWeight: '700' }}>{formatLabel(value)}</Text>
          <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
            Tap to pick date · {value}
          </Text>
        </Pressable>
        <IconButton
          icon="chevron-right"
          disabled={isToday}
          onPress={() => !isToday && onChange(addIstCalendarDays(value, 1))}
        />
      </View>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={[styles.sheet, { backgroundColor: theme.colors.surface }]} onPress={() => {}}>
            <View style={styles.monthRow}>
              <IconButton icon="chevron-left" onPress={() => shiftMonth(-1)} />
              <Text variant="titleMedium" style={{ fontWeight: '700', flex: 1, textAlign: 'center' }}>
                {monthLabel(viewMonth)}
              </Text>
              <IconButton icon="chevron-right" onPress={() => shiftMonth(1)} />
            </View>
            <View style={styles.weekRow}>
              {WEEKDAYS.map((w) => (
                <Text key={w} style={styles.weekCell}>{w}</Text>
              ))}
            </View>
            <View style={styles.grid}>
              {grid.map((cell, i) => {
                if (!cell.ymd) return <View key={`e-${i}`} style={styles.dayCell} />;
                const selected = cell.ymd === value;
                const isTodayCell = cell.ymd === today;
                return (
                  <Pressable
                    key={cell.ymd}
                    disabled={cell.disabled}
                    onPress={() => {
                      onChange(cell.ymd!);
                      setOpen(false);
                    }}
                    style={[
                      styles.dayCell,
                      selected && { backgroundColor: TRADE_DESK.primary },
                      isTodayCell && !selected && styles.todayRing,
                      cell.disabled && styles.dayDisabled,
                    ]}
                  >
                    <Text
                      style={{
                        fontWeight: selected || isTodayCell ? '700' : '500',
                        color: selected ? '#fff' : cell.disabled ? theme.colors.outline : theme.colors.onSurface,
                      }}
                    >
                      {Number(cell.ymd.slice(8, 10))}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Button mode="contained-tonal" onPress={() => { onChange(istCalendarDate()); setOpen(false); }}>
              Today
            </Button>
            <Button mode="text" onPress={() => setOpen(false)} style={{ marginTop: spacing.xs }}>
              Close
            </Button>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    backgroundColor: TRADE_DESK.card,
  },
  centerTap: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  sheet: { borderRadius: 16, padding: spacing.md },
  monthRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  weekRow: { flexDirection: 'row', marginBottom: 4 },
  weekCell: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600', opacity: 0.65 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.md },
  dayCell: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    marginVertical: 2,
  },
  todayRing: { borderWidth: 1, borderColor: TRADE_DESK.primary },
  dayDisabled: { opacity: 0.35 },
});
