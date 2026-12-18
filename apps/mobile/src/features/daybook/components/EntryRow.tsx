import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from '../daybook-icons';
import { Press, T, inr } from '../../biller/ui';
import { ACCOUNT_LABEL, Account, DayBookEntry } from '../types';

const PILL: Record<Account, [string, string]> = {
  cash: [T.leafSoft, T.leaf],
  bank: [T.blueSoft, T.blue],
  upi: [T.violetSoft, T.violet],
};
const Pill = ({ a }: { a: Account }) => (
  <View style={[s.pill, { backgroundColor: PILL[a][0] }]}>
    <Text style={[s.pt, { color: PILL[a][1] }]}>{ACCOUNT_LABEL[a]}</Text>
  </View>
);
const COL = {
  in: { bg: T.leafSoft, fg: T.leaf, Icon: ArrowDownLeft },
  out: { bg: T.badSoft, fg: T.bad, Icon: ArrowUpRight },
  tf: { bg: T.warnSoft, fg: T.honey, Icon: ArrowLeftRight },
};

export function EntryRow({
  e,
  index,
  onOpen,
}: {
  e: DayBookEntry;
  index: number;
  onOpen: (e: DayBookEntry) => void;
}) {
  const [open, setOpen] = useState(false);
  const dir = e.kind === 'transfer' ? 'tf' : e.amount > 0 ? 'in' : 'out';
  const c = COL[dir];
  const sign = dir === 'tf' ? '' : e.amount > 0 ? '+' : '−';
  const Icon = c.Icon;
  return (
    <Animated.View
      entering={FadeInDown.delay(Math.min(index, 8) * 50).springify().damping(16)}
      layout={LinearTransition.springify().damping(18)}
    >
      <Pressable onPress={() => setOpen(!open)} style={s.row}>
        <View style={s.m}>
          <View style={[s.ic, { backgroundColor: c.bg }]}>
            <Icon size={19} color={c.fg} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.tt}>
              {dir === 'tf'
                ? `Transfer · ${e.title}`
                : e.kind === 'sale'
                  ? `Sale · ${e.title}`
                  : `Expense · ${e.title}`}
            </Text>
            <View style={s.ss}>
              {dir === 'tf' ? (
                <>
                  <Pill a={e.from!} />
                  <Text style={s.mu}>→</Text>
                  <Pill a={e.to!} />
                </>
              ) : (
                <>
                  <Pill a={e.account!} />
                  <Text style={s.mu}>{e.time}</Text>
                </>
              )}
            </View>
          </View>
          <Text style={[s.amt, { color: c.fg }]}>
            {sign}
            {inr(Math.abs(e.amount))}
          </Text>
        </View>
        {open ? (
          <Animated.View entering={FadeIn.duration(220)} style={{ marginLeft: 50, marginTop: 12 }}>
            <View style={s.box}>
              {dir === 'tf' ? (
                <>
                  <View style={s.leg}>
                    <Pill a={e.from!} />
                    <Text style={s.lt}>Money out</Text>
                    <Text style={[s.la, { color: T.bad }]}>−{inr(e.amount)}</Text>
                  </View>
                  <View style={s.leg}>
                    <Pill a={e.to!} />
                    <Text style={s.lt}>Money in</Text>
                    <Text style={[s.la, { color: T.leaf }]}>+{inr(e.amount)}</Text>
                  </View>
                </>
              ) : null}
              <View style={s.kv}>
                <Text style={s.mu}>Reference</Text>
                <Text style={s.v}>{e.ref}</Text>
              </View>
              {e.note ? (
                <View style={s.kv}>
                  <Text style={s.mu}>Note</Text>
                  <Text style={[s.v, { flex: 1, textAlign: 'right' }]}>{e.note}</Text>
                </View>
              ) : null}
              <View style={s.kv}>
                <Text style={s.mu}>By</Text>
                <Text style={s.v}>{e.by} · {e.time}</Text>
              </View>
            </View>
            {dir !== 'tf' ? (
              <View style={s.acts}>
                <Press
                  onPress={() => onOpen(e)}
                  style={[s.btn, { backgroundColor: T.honey }]}
                >
                  <Text style={[s.bt, { color: T.honeyInk }]}>
                    {e.kind === 'sale' ? 'View bill' : 'View expense'}
                  </Text>
                </Press>
              </View>
            ) : null}
          </Animated.View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  row: { paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: T.line },
  m: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ic: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  tt: { fontSize: 14.5, fontWeight: '700', color: T.ink },
  ss: { flexDirection: 'row', gap: 6, alignItems: 'center', marginTop: 3 },
  mu: { fontSize: 12, color: T.muted },
  pill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  pt: { fontSize: 10.5, fontWeight: '800' },
  amt: { fontSize: 16.5, fontWeight: '800' },
  box: { backgroundColor: T.bg, borderRadius: 16, padding: 12, gap: 7 },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  v: { fontSize: 12.5, fontWeight: '700', color: T.ink },
  leg: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lt: { flex: 1, fontWeight: '700', color: T.ink },
  la: { fontWeight: '800', fontSize: 14 },
  acts: { flexDirection: 'row', marginTop: 10 },
  btn: { flex: 1, borderRadius: 13, paddingVertical: 10, alignItems: 'center' },
  bt: { fontWeight: '700', fontSize: 12.5 },
});
