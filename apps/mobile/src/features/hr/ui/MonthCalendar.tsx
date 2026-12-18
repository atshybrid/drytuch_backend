import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { B, tabular } from '../theme';
import type { AttendanceStatus } from '../types';
import { STATUS_LABEL } from '../hrRules';

const dot: Record<AttendanceStatus, string> = { PRESENT: B.green, HALF_DAY: B.amber, LEAVE: B.slate, ABSENT: B.amber, HOLIDAY: B.muted, ON_DUTY: B.copper };
/** Month grid, Mon-first. Employee self, employee-in-HR-admin, manager team calendar all use this. `marks` = what to draw under the date. */
export function MonthCalendar({ year, month, today, status, onDay, pendingDays = [] }: { year: number; month: number; today: number; status: (d: number) => AttendanceStatus | null; onDay: (d: number) => void; pendingDays?: number[] }) {
  const first = (new Date(year, month, 1).getDay() + 6) % 7; const n = new Date(year, month + 1, 0).getDate();
  const cells = [...Array(first).fill(0), ...Array.from({ length: n }, (_, i) => i + 1)];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <Text key={i} style={{ width: '14.28%', textAlign: 'center', color: B.muted, fontSize: 11, marginBottom: 6 }}>{x}</Text>)}
      {cells.map((d, i) => { const s = d ? status(d) : null; return (
        <View key={i} style={{ width: '14.28%', alignItems: 'center', marginBottom: 6 }}>
          {d ? <Pressable onPress={() => onDay(d)} accessibilityLabel={`${d}, ${s ? STATUS_LABEL[s] : 'no record'}`} style={{ width: 40, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: d === today ? 2 : 0, borderColor: B.greenDark, opacity: d > today ? 0.4 : 1 }}>
            <Text style={[{ color: B.ink, fontWeight: '700' }, tabular]}>{d}</Text>
            {s ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dot[s], marginTop: 3 }} /> : null}
            {pendingDays.includes(d) ? <View style={{ position: 'absolute', top: 4, right: 4, width: 6, height: 6, borderRadius: 3, backgroundColor: B.amber }} /> : null}</Pressable> : null}
        </View>); })}
    </View>);
}
