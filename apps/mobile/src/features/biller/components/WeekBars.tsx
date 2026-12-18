import React, { useEffect } from 'react';
import { StyleSheet, Text, View, LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import * as Haptics from '../../pos/pos-haptics';
import { T } from '../ui';

export interface WeekDay { label: string; date: string; total: number }
const H = 92;

function Bar({ v, max, state }: { v: number; max: number; state: 'idle' | 'sel' | 'today' }) {
  const h = useSharedValue(6);
  useEffect(() => { h.value = withSpring(Math.max(6, (v / Math.max(max, 1)) * H), { damping: 16, stiffness: 120 }); }, [v, max]);
  const st = useAnimatedStyle(() => ({ height: h.value }));
  const bg = state === 'sel' ? T.honey : state === 'today' ? T.leaf : T.seg;
  return <Animated.View style={[{ width: '100%', borderRadius: 12, backgroundColor: bg }, st]} />;
}

/** 7 animated bars. Tap or drag across to select; parent owns `selected` (-1 = all). */
export function WeekBars({ days, selected, onSelect }: { days: WeekDay[]; selected: number; onSelect: (i: number) => void }) {
  const max = Math.max(...days.map((d) => d.total), 1);
  const w = useSharedValue(0);
  const pick = (i: number) => { if (i !== selected) { Haptics.selectionAsync(); onSelect(i); } };
  const pan = Gesture.Pan().minDistance(0).onBegin((e) => { runOnJS(pick)(Math.min(days.length - 1, Math.max(0, Math.floor((e.x / w.value) * days.length)))); })
    .onUpdate((e) => { runOnJS(pick)(Math.min(days.length - 1, Math.max(0, Math.floor((e.x / w.value) * days.length)))); });
  return (
    <GestureDetector gesture={pan}>
      <View style={s.row} onLayout={(e: LayoutChangeEvent) => (w.value = e.nativeEvent.layout.width)}>
        {days.map((d, i) => (
          <View key={d.date} style={s.c}>
            <Bar v={d.total} max={max} state={i === selected ? 'sel' : i === days.length - 1 ? 'today' : 'idle'} />
            <Text style={[s.d, i === selected && { color: T.ink }]}>{d.label}</Text>
          </View>
        ))}
      </View>
    </GestureDetector>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, height: 130, alignItems: 'flex-end' },
  c: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', gap: 6, height: '100%' },
  d: { fontSize: 11.5, color: T.muted, fontWeight: '600' },
});
