import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Press, T, inr } from '../../biller/ui';
import { ACCOUNT_LABEL, Account } from '../types';

const DOT: Record<Account, string> = { cash: T.leaf, bank: T.blue, upi: T.violet };

export function BalanceChips({
  balances,
  selected,
  onSelect,
}: {
  balances: Record<Account, number>;
  selected: Account | null;
  onSelect: (a: Account | null) => void;
}) {
  return (
    <View style={s.row}>
      {(Object.keys(balances) as Account[]).map((k, i) => {
        const on = selected === k;
        return (
          <Animated.View key={k} entering={FadeInDown.delay(i * 70).springify()} style={{ flex: 1 }}>
            <Press
              onPress={() => onSelect(on ? null : k)}
              style={[s.b, on && { borderColor: T.honey, backgroundColor: T.warnSoft }]}
            >
              <View style={s.t}>
                <View style={[s.dot, { backgroundColor: DOT[k] }]} />
                <Text style={s.l}>{ACCOUNT_LABEL[k].toUpperCase()}</Text>
              </View>
              <Text style={s.v}>{inr(balances[k])}</Text>
            </Press>
          </Animated.View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  b: {
    backgroundColor: T.surface,
    borderWidth: 1.5,
    borderColor: T.line,
    borderRadius: 20,
    padding: 12,
  },
  t: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  l: { fontSize: 11, fontWeight: '700', letterSpacing: 0.9, color: T.muted },
  v: { fontSize: 18, fontWeight: '800', color: T.ink, marginTop: 4 },
});
