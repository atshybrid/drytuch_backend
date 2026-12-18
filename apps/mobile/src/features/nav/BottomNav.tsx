import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, LayoutChangeEvent } from 'react-native';
import Animated, { FadeInDown, LinearTransition, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';
import * as Haptics from '../pos/pos-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { T } from './bottom-nav-tokens';

export type NavVariant = 'pill' | 'bar' | 'island';
export interface NavTab {
  key: string;
  label: string;
  Icon: React.ComponentType<{ size?: number; color?: string }>;
  badge?: number;
  center?: boolean;
}
export interface BottomNavProps {
  tabs: NavTab[];
  active: string;
  onChange: (key: string) => void;
  variant?: NavVariant;
  /** pill variant: FAB shown beside the dock. bar/island: use `center: true` on a tab instead. */
  fab?: { Icon: NavTab['Icon']; onPress: () => void };
  hidden?: boolean;           // slide the nav away (e.g. while scrolling down)
  haptics?: boolean;
  /** Raised centre FAB colour (bar variant). */
  centerAccent?: 'honey' | 'leaf';
}
const DIM = '#8FB09B';

/** Per-icon micro animation: spring bounce when the tab becomes active. */
function IconWrap({ on, Icon, color, size = 22 }: { on: boolean; Icon: NavTab['Icon']; color: string; size?: number }) {
  const sc = useSharedValue(1), ty = useSharedValue(0);
  useEffect(() => {
    if (on) { sc.value = withSequence(withTiming(1.3, { duration: 120 }), withSpring(1.1, { damping: 8, stiffness: 220 })); ty.value = withSequence(withTiming(-6, { duration: 120 }), withSpring(-2, { damping: 9 })); }
    else { sc.value = withSpring(1); ty.value = withSpring(0); }
  }, [on]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: ty.value }, { scale: sc.value }] }));
  return <Animated.View style={st}><Icon size={size} color={color} /></Animated.View>;
}
function Badge({ n, style }: { n?: number; style?: any }) {
  if (!n) return null;
  return <Animated.View key={n} entering={ZoomIn.springify().damping(8)} style={[s.bd, style]}><Text style={s.bdt}>{n > 99 ? '99+' : n}</Text></Animated.View>;
}

export function BottomNav({ tabs, active, onChange, variant = 'pill', fab, hidden, haptics = true, centerAccent = 'honey' }: BottomNavProps) {
  const ins = useSafeAreaInsets();
  const bottom = Math.max(ins.bottom, 10);
  const y = useSharedValue(0);
  useEffect(() => { y.value = withSpring(hidden ? 140 : 0, { damping: 16, stiffness: 140 }); }, [hidden]);
  const hide = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const press = (k: string) => { if (haptics) Haptics.selectionAsync(); onChange(k); };

  /* ---------- PILL: stretching active tab + separate FAB ---------- */
  if (variant === 'pill') {
    return (
      <Animated.View style={[s.pillWrap, { bottom }, hide]} pointerEvents="box-none">
        <View style={s.pillDock}>
          {tabs.filter((t) => !t.center).map((t) => {
            const on = t.key === active;
            return (
              <Pressable key={t.key} onPress={() => press(t.key)}>
                <Animated.View layout={LinearTransition.springify().damping(15)} style={[s.pillTab, on && { backgroundColor: T.honey }]}>
                  <IconWrap on={on} Icon={t.Icon} color={on ? T.honeyInk : DIM} />
                  {on && <Animated.Text entering={FadeInDown.duration(200)} style={s.pillLb}>{t.label}</Animated.Text>}
                  <Badge n={t.badge} style={{ top: 2, right: on ? 4 : 2 }} />
                </Animated.View>
              </Pressable>
            );
          })}
        </View>
        {fab && (
          <Pressable
            onPress={() => {
              if (haptics) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              fab.onPress();
            }}
          >
            <View style={s.fab}><fab.Icon size={30} color={T.honeyInk} /></View>
          </Pressable>
        )}
      </Animated.View>
    );
  }

  /* ---------- BAR: full width, sliding top indicator, raised centre action ---------- */
  if (variant === 'bar') return <BarNav {...{ tabs, active, press, bottom, hide, hidden, centerAccent }} />;

  /* ---------- ISLAND: floating glass pill with sliding bubble ---------- */
  const i = Math.max(0, tabs.findIndex((t) => t.key === active));
  return <IslandNav {...{ tabs, i, press, bottom, hide }} />;
}

function BarNav({ tabs, active, press, bottom, hide, hidden, centerAccent = 'honey' }: { tabs: NavTab[]; active: string; press: (k: string) => void; bottom: number; hide: ReturnType<typeof useAnimatedStyle>; hidden?: boolean; centerAccent?: 'honey' | 'leaf' }) {
  const [w, setW] = useState(0);
  const cell = w / tabs.length, i = Math.max(0, tabs.findIndex((t: NavTab) => t.key === active));
  const x = useSharedValue(0);
  useEffect(() => { if (cell) x.value = withSpring(i * cell + cell / 2 - 17, { damping: 13, stiffness: 170 }); }, [i, cell]);
  const ind = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Animated.View pointerEvents={hidden ? 'none' : 'box-none'} style={[s.bar, { paddingBottom: bottom }, hide]} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}>
      <Animated.View style={[s.ind, ind]} />
      {tabs.map((t: NavTab) => {
        const on = t.key === active;
        if (t.center) {
          const iconColor = centerAccent === 'leaf' ? '#FFFFFF' : T.honeyInk;
          return (
            <Pressable key={t.key} style={s.cell} onPress={() => press(t.key)}>
              <View style={[s.ctr, centerAccent === 'leaf' && s.ctrLeaf]}>
                <t.Icon size={28} color={iconColor} />
              </View>
            </Pressable>
          );
        }
        return (
          <Pressable key={t.key} style={s.cell} onPress={() => press(t.key)}>
            <IconWrap on={on} Icon={t.Icon} color={on ? T.honey : DIM} />
            <Text style={[s.bl, { opacity: on ? 1 : 0, color: T.leaf }]}>{t.label}</Text>
            <Badge n={t.badge} style={{ top: 6, right: '26%' }} />
          </Pressable>
        );
      })}
    </Animated.View>
  );
}

function IslandNav({ tabs, i, press, bottom, hide }: any) {
  const x = useSharedValue(i * 56);
  useEffect(() => { x.value = withSpring(i * 56, { damping: 12, stiffness: 190 }); }, [i]);
  const bub = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Animated.View style={[s.islWrap, { bottom }, hide]} pointerEvents="box-none">
      <View style={s.isl}>
        <Animated.View style={[s.bub, bub]} />
        {tabs.map((t: NavTab, k: number) => (
          <Pressable key={t.key} style={s.islIt} onPress={() => press(t.key)}>
            <IconWrap on={k === i} Icon={t.Icon} color={k === i ? T.honeyInk : DIM} />
            <Badge n={t.badge} style={{ top: 2, right: 2 }} />
          </Pressable>
        ))}
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  bd: { position: 'absolute', minWidth: 18, height: 18, borderRadius: 9, backgroundColor: T.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, borderWidth: 2, borderColor: T.surface },
  bdt: { color: '#fff', fontSize: 10.5, fontWeight: '800' },
  pillWrap: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', gap: 10, alignItems: 'center', zIndex: 10 },
  pillDock: {
    flex: 1,
    height: 64,
    borderRadius: 32,
    backgroundColor: T.dock,
    borderWidth: 1,
    borderColor: T.line,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 6,
    gap: 2,
    shadowColor: '#0E1D15',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  pillTab: { height: 52, minWidth: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 14 },
  pillLb: { color: T.honeyInk, fontWeight: '700', fontSize: 14.5, marginRight: 2 },
  fab: { width: 64, height: 64, borderRadius: 32, backgroundColor: T.honey, alignItems: 'center', justifyContent: 'center', shadowColor: T.honey, shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    minHeight: 78,
    backgroundColor: T.dock,
    borderTopWidth: 1,
    borderTopColor: T.line,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    flexDirection: 'row',
    paddingHorizontal: 6,
    paddingTop: 10,
    zIndex: 10,
    shadowColor: '#0E1D15',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 8,
  },
  ind: { position: 'absolute', top: 0, left: 0, width: 34, height: 4, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: T.leaf },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: 56, gap: 3 },
  bl: { fontSize: 11, fontWeight: '700', height: 13 },
  ctr: { width: 64, height: 64, borderRadius: 32, backgroundColor: T.honey, alignItems: 'center', justifyContent: 'center', marginBottom: 12, borderWidth: 7, borderColor: T.bg, shadowColor: T.honey, shadowOpacity: 0.5, shadowRadius: 12, elevation: 8, transform: [{ translateY: -14 }] },
  ctrLeaf: { backgroundColor: T.leaf, shadowColor: T.leaf },
  islWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 10 },
  isl: {
    flexDirection: 'row',
    gap: 4,
    padding: 6,
    borderRadius: 34,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderWidth: 1,
    borderColor: T.line,
    shadowColor: '#0E1D15',
    shadowOpacity: 0.1,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 14 },
    elevation: 12,
  },
  bub: { position: 'absolute', top: 6, left: 6, width: 52, height: 52, borderRadius: 26, backgroundColor: T.leafSoft },
  islIt: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
});
