import React, { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { MfgIcon } from '../../components/mfg-icons';
import { LEAVE_T } from './leave-tokens';

const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function isoFromParts(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function inRange(iso: string, start: string | null, end: string | null): boolean {
  if (!start || !end) return false;
  const x = iso.slice(0, 10);
  return x >= start.slice(0, 10) && x <= end.slice(0, 10);
}

export function RangeCalendar({
  year,
  month,
  onMonthChange,
  start,
  end,
  onSelect,
}: {
  year: number;
  month: number;
  onMonthChange: (y: number, m: number) => void;
  start: string | null;
  end: string | null;
  onSelect: (iso: string) => void;
}) {
  const cells = useMemo(() => {
    const first = new Date(year, month, 1);
    const startPad = first.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const rows: Array<{ iso: string; day: number } | null> = [];
    for (let i = 0; i < startPad; i++) rows.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      rows.push({ iso: isoFromParts(year, month, d), day: d });
    }
    return rows;
  }, [year, month]);

  const prev = () => {
    if (month === 0) onMonthChange(year - 1, 11);
    else onMonthChange(year, month - 1);
  };
  const next = () => {
    if (month === 11) onMonthChange(year + 1, 0);
    else onMonthChange(year, month + 1);
  };

  const today = new Date().toISOString().slice(0, 10);

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <Pressable onPress={prev} hitSlop={12} accessibilityLabel="Previous month">
          <View style={{ transform: [{ rotate: '90deg' }] }}>
            <MfgIcon name="chevron-down" size={20} color={LEAVE_T.ink} />
          </View>
        </Pressable>
        <Text style={{ fontSize: 16, fontWeight: '800', color: LEAVE_T.ink }}>
          {MONTHS[month]} {year}
        </Text>
        <Pressable onPress={next} hitSlop={12} accessibilityLabel="Next month">
          <View style={{ transform: [{ rotate: '-90deg' }] }}>
            <MfgIcon name="chevron-down" size={20} color={LEAVE_T.ink} />
          </View>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', marginBottom: 6 }}>
        {WEEK.map((w, i) => (
          <Text key={`${w}-${i}`} style={{ flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600', color: LEAVE_T.muted }}>
            {w}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((cell, i) => {
          if (!cell) {
            return <View key={`e-${i}`} style={{ width: `${100 / 7}%`, aspectRatio: 1 }} />;
          }
          const selected = start?.slice(0, 10) === cell.iso;
          const inSel = inRange(cell.iso, start, end);
          const isToday = cell.iso === today;
          return (
            <Pressable
              key={cell.iso}
              onPress={() => onSelect(cell.iso)}
              style={{
                width: `${100 / 7}%`,
                aspectRatio: 1,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: inSel ? LEAVE_T.leafSoft : 'transparent',
                  borderWidth: selected || isToday ? 2 : 0,
                  borderColor: selected ? LEAVE_T.leaf : isToday ? LEAVE_T.ink : 'transparent',
                }}
              >
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: selected ? '800' : '600',
                    color: LEAVE_T.ink,
                  }}
                >
                  {cell.day}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function pickRangeTap(prevStart: string | null, prevEnd: string | null, iso: string): { start: string; end: string | null } {
  if (!prevStart || (prevStart && prevEnd)) {
    return { start: iso, end: null };
  }
  if (iso < prevStart) return { start: iso, end: prevStart };
  return { start: prevStart, end: iso };
}
