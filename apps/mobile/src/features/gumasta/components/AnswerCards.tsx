import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withSpring, withTiming, Easing } from 'react-native-reanimated';
import { GumastaIcon } from '../gumasta-icons';
import { CountUp, Press, T, inr } from '../ui';
import { PaymentMix } from '../../biller/components/PaymentMix';
import { G } from '../gumasta-theme';
import type { AnswerCard } from '../types';

function GrowBar({ v, max, color }: { v: number; max: number; color: string }) {
  const h = useSharedValue(5);
  useEffect(() => { h.value = withSpring(Math.max(5, (v / Math.max(max, 1)) * 62), { damping: 14, stiffness: 110 }); }, [v, max]);
  const st = useAnimatedStyle(() => ({ height: h.value }));
  return <Animated.View style={[{ width: '100%', borderRadius: 9, backgroundColor: color }, st]} />;
}
function FillBar({ pct, color }: { pct: number; color: string }) {
  const w = useSharedValue(0);
  useEffect(() => { w.value = withTiming(Math.min(100, pct), { duration: 1000, easing: Easing.out(Easing.cubic) }); }, [pct]);
  const st = useAnimatedStyle(() => ({ width: `${w.value}%` as any }));
  return <View style={s.track}><Animated.View style={[{ height: '100%', borderRadius: 4, backgroundColor: color }, st]} /></View>;
}
const Shell = ({ children }: { children: React.ReactNode }) => <Animated.View entering={FadeInDown.springify().damping(15)} style={s.card}>{children}</Animated.View>;

/** Renders any GumastaReply card. Add a new `type` in types.ts + one case here to support a new answer. */
export function AnswerCardView({ card, onAction }: { card: AnswerCard; onAction: (a: string, c?: AnswerCard) => void }) {
  switch (card.type) {
    case 'sales': {
      const mx = Math.max(...card.days.map((d) => d.total), 1);
      const hasMix = card.mix.cash + card.mix.upi + card.mix.card > 0;
      return (
        <Shell>
          <Text style={s.sm}>{card.title}</Text>
          <CountUp to={card.total} ms={900} style={s.big} />
          <View style={s.bars}>
            {card.days.map((d) => (
              <View key={d.id} style={s.bc}>
                <GrowBar v={d.total} max={mx} color={d.highlight ? G.leaf : G.leafSoft} />
                <Text style={s.bl} numberOfLines={1}>{d.label}</Text>
              </View>
            ))}
          </View>
          {hasMix ? <View style={{ marginTop: 14 }}><PaymentMix mix={card.mix} /></View> : null}
        </Shell>
      );
    }
    case 'metrics': {
      const max = Math.max(...card.items.map((it) => it.value), 1);
      return (
        <Shell>
          <Text style={s.sm}>{card.title}</Text>
          {card.items.map((it) => (
            <View key={it.id} style={[s.row, s.ln, { alignItems: 'flex-start' }]}>
              <View style={{ flex: 1 }}>
                <Text style={s.b}>{it.label}</Text>
                <View style={{ width: '100%', marginTop: 8 }}>
                  <FillBar pct={(it.value / max) * 100} color={it.id === 'absent' || it.id === 'not-marked' ? T.bad : T.leaf} />
                </View>
              </View>
              <Text style={s.amt}>
                {it.format === 'count' ? String(it.value) : inr(it.value)}
              </Text>
            </View>
          ))}
        </Shell>
      );
    }
    case 'due':
      return (
        <Shell>
          <View style={s.row}><View style={s.av}><Text style={s.avt}>{card.name[0]}</Text></View><View style={{ flex: 1 }}><Text style={s.b}>{card.name}</Text>{!!card.phone && <Text style={s.mu}>{card.phone}</Text>}</View></View>
          <Text style={[s.sm, { marginTop: 12 }]}>Balance due</Text>
          <CountUp to={card.due} ms={900} style={[s.big, { color: T.bad }]} />
          <FillBar pct={(card.due / Math.max(card.limit, 1)) * 100} color={T.bad} />
          <View style={s.lg}><Text style={s.mu}>Credit limit <Text style={s.bd}>{inr(card.limit)}</Text></Text><Text style={s.mu}>Last bill <Text style={s.bd}>{card.lastBill}</Text></Text></View>
          <View style={s.acts}>
            <Press onPress={() => onAction('reminder', card)} style={[s.btn, { backgroundColor: T.honey }]}><Text style={[s.bt, { color: T.honeyInk }]}>Send reminder</Text></Press>
            <Press onPress={() => onAction('ledger', card)} style={[s.btn, { backgroundColor: T.seg }]}><Text style={s.bt}>Ledger</Text></Press>
          </View>
        </Shell>
      );
    case 'bill':
      return (
        <Shell>
          <View style={s.row}><View style={s.av}><Text style={s.avt}>₹</Text></View><View style={{ flex: 1 }}><Text style={s.b}>{card.no}</Text><Text style={s.mu}>{card.meta}</Text></View><Text style={s.amt}>{inr(card.total)}</Text></View>
          {card.lines.map((l, i) => <View key={`${l.name}-${i}`} style={[s.row, s.ln]}><View style={{ flex: 1 }}><Text style={s.b}>{l.name}</Text><Text style={s.mu}>{l.sub}</Text></View><Text style={s.amt}>{inr(l.amount)}</Text></View>)}
          <View style={s.acts}>
            <Press onPress={() => onAction('reprint', card)} style={[s.btn, { backgroundColor: T.honey, flexDirection: 'row', gap: 6 }]}><GumastaIcon name="printer" size={16} color={T.honeyInk} /><Text style={[s.bt, { color: T.honeyInk }]}>Reprint</Text></Press>
            <Press onPress={() => onAction('share', card)} style={[s.btn, { backgroundColor: T.seg, flexDirection: 'row', gap: 6 }]}><GumastaIcon name="share-variant-outline" size={16} color={T.ink} /><Text style={s.bt}>Share</Text></Press>
          </View>
        </Shell>
      );
    case 'brief':
      return (
        <Shell>
          {card.title ? <Text style={s.sm}>{card.title}</Text> : null}
          {card.lines.map((line, i) => (
            <View key={`${i}-${line.slice(0, 24)}`} style={[s.row, i > 0 && s.ln]}>
              <View style={s.bullet} />
              <Text style={[s.b, { flex: 1, fontWeight: '600' }]}>{line.replace(/\*\*/g, '')}</Text>
            </View>
          ))}
        </Shell>
      );
    case 'stock':
      return (
        <Shell>
          <Text style={s.sm}>Low stock</Text>
          {card.items.map((it, i) => (
            <View key={`${it.name}-${i}`} style={[s.row, s.ln]}>
              <View style={{ flex: 1 }}><Text style={s.b}>{it.name}</Text><Text style={s.mu}>{it.note}</Text><View style={{ width: 110, marginTop: 6 }}><FillBar pct={it.left * 12} color={T.bad} /></View></View>
              <Text style={s.amt}>{it.left} left</Text>
            </View>
          ))}
          <View style={s.acts}><Press onPress={() => onAction('create_order', card)} style={[s.btn, { backgroundColor: T.honey }]}><Text style={[s.bt, { color: T.honeyInk }]}>Create order</Text></Press></View>
        </Shell>
      );
  }
}
const s = StyleSheet.create({
  card: {
    backgroundColor: G.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: G.line,
    shadowColor: G.leafDark,
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  bullet: { width: 8, height: 8, borderRadius: 4, backgroundColor: G.leaf, marginTop: 6 },
  sm: { color: T.muted, fontSize: 12, fontWeight: '600' }, big: { fontSize: 36, fontWeight: '800', color: T.ink, letterSpacing: -1, marginTop: 2, marginBottom: 10 },
  bars: { flexDirection: 'row', gap: 7, height: 86, alignItems: 'flex-end' }, bc: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 5 }, bl: { fontSize: 10.5, color: T.muted, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 }, ln: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: T.line, marginTop: 4 },
  av: { width: 40, height: 40, borderRadius: 14, backgroundColor: T.leafSoft, alignItems: 'center', justifyContent: 'center' }, avt: { color: T.leaf, fontWeight: '800' },
  b: { fontSize: 14, fontWeight: '700', color: T.ink }, mu: { fontSize: 12, color: T.muted }, bd: { color: T.ink, fontWeight: '800' }, amt: { fontWeight: '800', color: T.ink, fontSize: 15 },
  track: { height: 6, borderRadius: 4, backgroundColor: T.seg, overflow: 'hidden' }, lg: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  acts: { flexDirection: 'row', gap: 8, marginTop: 12 }, btn: { flex: 1, borderRadius: 14, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' }, bt: { fontWeight: '700', fontSize: 13.5, color: T.ink },
});
