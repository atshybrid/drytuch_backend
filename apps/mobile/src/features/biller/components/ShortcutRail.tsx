import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { BarChart3, Boxes, CalendarCheck, Calculator, Users, Wallet } from '../biller-icons';
import { Press, T } from '../ui';
import type { ShortcutKey } from '../types';

const ITEMS: { k: ShortcutKey; label: string; Icon: any; bg: string; fg: string }[] = [
  { k: 'billing', label: 'Billing', Icon: Calculator, bg: T.leafSoft, fg: T.leaf },
  { k: 'reports', label: 'Reports', Icon: BarChart3, bg: T.warnSoft, fg: T.honeyText },
  { k: 'attendance', label: 'Attendance', Icon: CalendarCheck, bg: T.leafSoft, fg: T.leaf },
  { k: 'expenses', label: 'Expenses', Icon: Wallet, bg: T.warnSoft, fg: T.clay },
  { k: 'customers', label: 'Customers', Icon: Users, bg: T.warnSoft, fg: T.honeyText },
  { k: 'stock', label: 'Stock', Icon: Boxes, bg: T.leafSoft, fg: T.leaf },
];
/** Horizontal shortcut cards. Pass a subset via `keys` to reorder/hide. */
export function ShortcutRail({ onPress, keys }: { onPress: (k: ShortcutKey) => void; keys?: ShortcutKey[] }) {
  const list = keys ? keys.map((k) => ITEMS.find((i) => i.k === k)!) : ITEMS;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }} style={{ marginHorizontal: -16 }}>
      {list.map(({ k, label, Icon, bg, fg }) => (
        <Press key={k} onPress={() => onPress(k)} style={s.c}>
          <View style={[s.ic, { backgroundColor: bg }]}><Icon size={20} color={fg} /></View>
          <Text style={s.t}>{label}</Text>
        </Press>
      ))}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  c: { width: 96, backgroundColor: T.surface, borderRadius: 22, borderWidth: 1, borderColor: T.line, padding: 12 },
  ic: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  t: { fontSize: 12.5, fontWeight: '700', color: T.ink },
});
