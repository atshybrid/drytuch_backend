import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { T } from '../ui';
import type { FaceResult } from '../types';

const TONE = { ok: [T.leafSoft, T.leaf], warn: [T.warnSoft, T.honeyText], bad: [T.badSoft, T.bad] } as const;

/** Bottom result card after success. Done / Retry. */
export function ResultSheet({ r, onRetry, onDone }: { r: FaceResult; onRetry: () => void; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const bottom = Math.max(12, insets.bottom + 8);

  return (
    <Animated.View
      entering={SlideInDown.springify().damping(16)}
      exiting={SlideOutDown}
      style={[s.wrap, { bottom }]}
      pointerEvents="box-none"
    >
      <View style={s.card}>
        <View style={s.identity}>
          <View style={s.av}>
            <Text style={s.avt}>{r.name.trim()[0] ?? '?'}</Text>
          </View>
          <View style={s.meta}>
            <Text style={s.n} numberOfLines={2} ellipsizeMode="tail">
              {r.name}
            </Text>
            {!!r.subtitle && (
              <Text style={s.sb} numberOfLines={1} ellipsizeMode="tail">
                {r.subtitle}
              </Text>
            )}
          </View>
        </View>

        <View style={s.timeRow}>
          <Text style={s.t}>{r.timeLabel}</Text>
          {r.matchPct != null ? (
            <Text style={s.match}>Face matched {Math.round(r.matchPct)}%</Text>
          ) : null}
        </View>

        {r.tags && r.tags.length > 0 ? (
          <View style={s.tags}>
            {r.tags.map((tag) => {
              const [bg, fg] = TONE[tag.tone ?? 'ok'];
              return (
                <View key={tag.label} style={[s.tag, { backgroundColor: bg }]}>
                  <Text style={[s.tt, { color: fg }]}>{tag.label}</Text>
                </View>
              );
            })}
          </View>
        ) : null}

        <View style={s.row}>
          <Pressable
            onPress={onRetry}
            accessibilityRole="button"
            style={({ pressed }) => [s.b, s.bSecondary, pressed && s.bPressed]}
          >
            <Text style={[s.bt, { color: T.ink }]}>Retry</Text>
          </Pressable>
          <Pressable
            onPress={onDone}
            accessibilityRole="button"
            style={({ pressed }) => [s.b, s.bPrimary, pressed && s.bPressed]}
          >
            <Text style={s.bt}>Done</Text>
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 50,
    elevation: 24,
    paddingHorizontal: 12,
  },
  card: {
    backgroundColor: T.surface,
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: T.line,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: -4 },
  },
  identity: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  av: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: T.leafSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avt: { color: T.leaf, fontWeight: '800', fontSize: 19 },
  meta: { flex: 1, minWidth: 0 },
  n: { fontSize: 16, fontWeight: '800', color: T.ink, lineHeight: 21 },
  sb: { fontSize: 12, color: T.muted, marginTop: 3, fontWeight: '600' },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
  },
  t: { fontSize: 26, fontWeight: '800', color: T.ink, fontVariant: ['tabular-nums'] },
  match: { flex: 1, textAlign: 'right', fontSize: 13, fontWeight: '700', color: T.muted },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  tag: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  tt: { fontSize: 11.5, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 10, marginTop: 14, width: '100%' },
  b: {
    flex: 1,
    minHeight: 48,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bPressed: { opacity: 0.88 },
  bSecondary: { backgroundColor: T.seg },
  bPrimary: { backgroundColor: T.honey },
  bt: { fontWeight: '800', color: T.honeyInk, fontSize: 15 },
});
