/**
 * HivePulse-style bottom dock (adapted from prototype HiveDock.tsx).
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  interpolate,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useFocusEffect } from '@react-navigation/native';
import type { BottomTabBarProps, BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MfgIcon, type MfgIconName } from '../../components/mfg-icons';
import { PULSE_T as T } from './pulse-tokens';

const PAD = 5;
const LEAD = { damping: 16, stiffness: 260 };
const LAG = { damping: 20, stiffness: 130 };

/** Scroll content padding so last rows (e.g. Sign out) sit above the floating dock + FAB. */
/** @deprecated use BOTTOM_NAV_SCROLL_PAD from features/nav/branch-bottom-tab-bar */
export const HIVE_DOCK_SCROLL_BOTTOM_PAD = 108;

const ROUTE_ICON: Record<string, MfgIconName> = {
  BranchHome: 'home',
  BranchSale: 'receipt',
  BranchStock: 'cube',
  BranchFinance: 'wallet',
  BranchAttendance: 'person',
  BranchMore: 'more',
};

function isTabHidden(options: BottomTabNavigationOptions) {
  const style = options.tabBarItemStyle;
  if (style && (style as ViewStyle).display === 'none') return true;
  return false;
}

type DockContextValue = {
  collapsed: SharedValue<number>;
  overlayLockCount: number;
  lockOverlay: () => () => void;
};

const DockCtx = createContext<DockContextValue | null>(null);

export function DockProvider({ children }: { children: React.ReactNode }) {
  const collapsed = useSharedValue(0);
  const [overlayLockCount, setOverlayLockCount] = useState(0);
  const lockOverlay = useCallback(() => {
    setOverlayLockCount((n) => n + 1);
    return () => setOverlayLockCount((n) => Math.max(0, n - 1));
  }, []);
  const value = useMemo(
    () => ({ collapsed, overlayLockCount, lockOverlay }),
    [collapsed, overlayLockCount, lockOverlay],
  );
  return <DockCtx.Provider value={value}>{children}</DockCtx.Provider>;
}

export function useDock() {
  const ctx = useContext(DockCtx);
  if (!ctx) throw new Error('DockProvider required');
  return ctx;
}

/** Hide bottom tab bar while a screen-level sheet/modal is open (tab bar renders above screen z-index). */
export function useDockOverlayLock(active: boolean) {
  const { lockOverlay } = useDock();
  useEffect(() => {
    if (!active) return;
    return lockOverlay();
  }, [active, lockOverlay]);
}

/** Show dock when landing on a tab (e.g. More) so Sign out is reachable after scroll. */
export function useExpandDockOnFocus() {
  const { collapsed } = useDock();
  useFocusEffect(
    useCallback(() => {
      collapsed.value = 0;
    }, [collapsed]),
  );
}

export function useDockScroll() {
  const { collapsed } = useDock();
  const last = useSharedValue(0);
  return useAnimatedScrollHandler({
    onScroll: (e) => {
      const y = e.contentOffset.y;
      const d = y - last.value;
      if (d > 6 && y > 48) collapsed.value = withTiming(1, { duration: 280 });
      else if (d < -6 || y < 24) collapsed.value = withTiming(0, { duration: 280 });
      last.value = y;
    },
  });
}

function Badge({ n }: { n: number }) {
  const s = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    s.value = withSequence(withTiming(1.6, { duration: 120 }), withSpring(1, { damping: 8 }));
  }, [n, s]);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  if (!n) return null;
  return (
    <Animated.View style={[styles.badge, a]}>
      <Text style={styles.badgeTx}>{n > 9 ? '9+' : n}</Text>
    </Animated.View>
  );
}

function TabItem({
  label,
  icon,
  active,
  A,
  collapsed,
  badge,
  onPress,
  onLayoutX,
}: {
  label: string;
  icon: MfgIconName;
  active: boolean;
  A: SharedValue<number>;
  collapsed: SharedValue<number>;
  badge?: number;
  onPress: () => void;
  onLayoutX: (x: number) => void;
}) {
  const prog = useSharedValue(active ? 1 : 0);
  const t = useSharedValue(1);
  useEffect(() => {
    prog.value = withSpring(active ? 1 : 0, { damping: 15, stiffness: 150 });
    if (active) {
      t.value = 0;
      t.value = withTiming(1, { duration: 650, easing: Easing.out(Easing.cubic) });
    }
  }, [active, prog, t]);

  const wrap = useAnimatedStyle(() => ({ flexGrow: 1 + (A.value - 1) * prog.value }));
  const ico = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(t.value, [0, 0.35, 1], [1, 1.14, 1]) }],
  }));
  const off = useAnimatedStyle(() => ({ opacity: 1 - prog.value }));
  const on = useAnimatedStyle(() => ({ opacity: prog.value }));
  const labelStyle = useAnimatedStyle(() => {
    const p = prog.value * (1 - collapsed.value);
    return { opacity: p, maxWidth: 56 * p, marginLeft: 6 * p };
  });

  return (
    <Animated.View style={[styles.tabWrap, wrap]} onLayout={(e) => onLayoutX(e.nativeEvent.layout.x)}>
      <Pressable style={styles.tab} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
        <Animated.View style={ico}>
          <View style={{ width: 24, height: 24 }}>
            <Animated.View style={off}>
              <MfgIcon name={icon} size={24} color={T.dockMuted} />
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, on]}>
              <MfgIcon name={icon} size={24} color={T.honeyInk} />
            </Animated.View>
          </View>
          <Badge n={badge ?? 0} />
        </Animated.View>
        <Animated.Text numberOfLines={1} style={[styles.label, labelStyle]}>{label}</Animated.Text>
      </Pressable>
    </Animated.View>
  );
}

export type HiveDockTabBarProps = BottomTabBarProps & {
  onPlus?: () => void;
  showFab?: boolean;
  badges?: Record<string, number>;
};

export function HiveDockTabBar({
  state,
  descriptors,
  navigation,
  onPlus,
  showFab = false,
  badges = {},
}: HiveDockTabBarProps) {
  const { collapsed } = useDock();
  const insets = useSafeAreaInsets();
  const W = useSharedValue(0);
  const xs = useRef<number[]>([]);

  const visibleRoutes = useMemo(
    () =>
      state.routes.filter((route) => {
        const { options } = descriptors[route.key];
        return !isTabHidden(options);
      }),
    [state.routes, descriptors],
  );

  const n = visibleRoutes.length;
  const activeKey = state.routes[state.index]?.key;
  const visibleIndex = Math.max(0, visibleRoutes.findIndex((r) => r.key === activeKey));

  const idx = useSharedValue(visibleIndex);
  const lastIdx = useSharedValue(visibleIndex);
  const left = useSharedValue(0);
  const right = useSharedValue(0);

  useEffect(() => {
    idx.value = visibleIndex;
  }, [visibleIndex, idx]);

  const A = useDerivedValue(() => interpolate(collapsed.value, [0, 1], [2.7, 1.15]));
  const targetL = useDerivedValue(() => {
    if (n <= 0 || W.value === 0) return PAD;
    const u = (W.value - PAD * 2) / (n - 1 + A.value);
    return PAD + u * idx.value;
  });
  const targetR = useDerivedValue(() => {
    if (n <= 0 || W.value === 0) return PAD;
    const u = (W.value - PAD * 2) / (n - 1 + A.value);
    return PAD + u * idx.value + u * A.value;
  });

  useAnimatedReaction(
    () => targetL.value + targetR.value * 1000,
    () => {
      if (W.value === 0 || n <= 0) return;
      const L = targetL.value;
      const R = targetR.value;
      if (lastIdx.value !== idx.value) {
        const dir = idx.value > lastIdx.value ? 1 : -1;
        lastIdx.value = idx.value;
        left.value = withSpring(L, dir > 0 ? LAG : LEAD);
        right.value = withSpring(R, dir > 0 ? LEAD : LAG);
      } else {
        left.value = L;
        right.value = R;
      }
    },
  );

  const bubble = useAnimatedStyle(() => ({
    width: Math.max(0, right.value - left.value),
    transform: [{ translateX: left.value }],
  }));
  const dockH = useAnimatedStyle(() => ({ height: interpolate(collapsed.value, [0, 1], [64, 52]) }));
  const fabStyle = useAnimatedStyle(() => {
    const s = interpolate(collapsed.value, [0, 1], [64, 52]);
    return { width: s, height: s };
  });
  const dockSlide = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(collapsed.value, [0, 1], [0, 96]) }],
    opacity: interpolate(collapsed.value, [0, 1], [1, 0]),
  }));

  if (!n) return null;

  return (
    <Animated.View
      style={[styles.wrap, { bottom: insets.bottom + 12 }, dockSlide]}
      pointerEvents="box-none"
    >
      <Animated.View style={[styles.dock, dockH]} onLayout={(e) => { W.value = e.nativeEvent.layout.width; }}>
        <Animated.View style={[styles.bubble, bubble]} />
        {visibleRoutes.map((route, i) => {
          const { options } = descriptors[route.key];
          const label = options.title ?? route.name;
          const icon = ROUTE_ICON[route.name] ?? 'home';
          const focused = route.key === activeKey;
          return (
            <TabItem
              key={route.key}
              label={label}
              icon={icon}
              active={focused}
              A={A}
              collapsed={collapsed}
              badge={badges[route.name]}
              onLayoutX={(x) => { xs.current[i] = x; }}
              onPress={() => {
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
              }}
            />
          );
        })}
      </Animated.View>
      {showFab && onPlus ? (
        <Pressable onPress={onPlus} accessibilityLabel="New sale">
          <Animated.View style={[styles.fab, fabStyle]}>
            <MfgIcon name="add" size={28} color={T.honeyInk} />
          </Animated.View>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  dock: {
    flex: 1,
    borderRadius: 999,
    backgroundColor: T.dock,
    borderWidth: 1,
    borderColor: T.line,
    flexDirection: 'row',
    paddingHorizontal: PAD,
    overflow: 'hidden',
    shadowColor: '#0E1D15',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  bubble: { position: 'absolute', top: 5, bottom: 5, left: 0, borderRadius: 999, backgroundColor: T.clay },
  tabWrap: { flexBasis: 0, flexGrow: 1, minWidth: 0 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 13, fontWeight: '800', color: T.honeyInk, overflow: 'hidden' },
  badge: {
    position: 'absolute',
    top: -8,
    right: -10,
    minWidth: 15,
    height: 15,
    borderRadius: 9,
    paddingHorizontal: 2,
    backgroundColor: T.bad,
    borderWidth: 2,
    borderColor: T.dock,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeTx: { color: '#fff', fontSize: 10, fontWeight: '800' },
  fab: {
    borderRadius: 999,
    backgroundColor: T.clay,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: T.honey,
    shadowOpacity: 0.7,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
});
