import React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { Press, T } from '../../biller/ui';

export type Filter = 'all' | 'in' | 'out' | 'tf';
const OPT: [Filter, string, string][] = [
  ['all', 'All', T.ink],
  ['in', 'Money in', T.leaf],
  ['out', 'Money out', T.bad],
  ['tf', 'Transfers', T.honey],
];

export function FilterChips({ value, onChange }: { value: Filter; onChange: (f: Filter) => void }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 14 }}
      style={{ marginHorizontal: -14, marginTop: 14 }}
    >
      {OPT.map(([k, l, c]) => {
        const on = value === k;
        return (
          <Press
            key={k}
            onPress={() => onChange(k)}
            style={[s.c, on && { backgroundColor: c, borderColor: c }]}
          >
            <Text style={[s.t, on && { color: '#fff' }]}>{l}</Text>
          </Press>
        );
      })}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  c: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
  },
  t: { fontSize: 13, fontWeight: '700', color: T.muted },
});
