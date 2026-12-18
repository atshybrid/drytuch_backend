import React, { useMemo } from 'react';
import { Platform, Pressable, Text, View, ViewStyle } from 'react-native';
import type { BottomTabBarProps, BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from '../pos/pos-haptics';
import { MfgIcon, type MfgIconName } from '../../components/mfg-icons';
import { getBranchTabOrder, type BranchNavProfile } from '../../lib/branch-tab-config';
import { B, BILLER_TAB_BAR_HEIGHT } from './biller-nav-theme';
import { HoneyFab, type HoneyFabVariant } from './HoneyFab';

function isTabHidden(options: BottomTabNavigationOptions) {
  const style = options.tabBarItemStyle;
  if (style && (style as ViewStyle).display === 'none') return true;
  return false;
}

type Slot =
  | { kind: 'tab'; route: string; label: string; icon: MfgIconName; badge?: number }
  | { kind: 'fab' }
  | { kind: 'reports' };

function billerSlots(): Slot[] {
  return [
    { kind: 'tab', route: 'BranchHome', label: 'Home', icon: 'home' },
    { kind: 'tab', route: 'BranchAttendance', label: 'Profile', icon: 'person' },
    { kind: 'fab' },
    { kind: 'reports' },
    { kind: 'tab', route: 'BranchMore', label: 'More', icon: 'more' },
  ];
}

function deskSlots(profile: BranchNavProfile, visible: Set<string>, badges?: Record<string, number>): Slot[] {
  const meta = getBranchTabOrder(profile).filter((t) => visible.has(t.id));
  if (!meta.length) return [];
  const mid = Math.ceil(meta.length / 2);
  const left = meta.slice(0, mid).map((t) => ({
    kind: 'tab' as const,
    route: t.id,
    label: t.label,
    icon: t.icon,
    badge: badges?.[t.id],
  }));
  const right = meta.slice(mid).map((t) => ({
    kind: 'tab' as const,
    route: t.id,
    label: t.label,
    icon: t.icon,
    badge: badges?.[t.id],
  }));
  return [...left, { kind: 'fab' }, ...right];
}

export type ManufacturingHandoffTabBarProps = BottomTabBarProps & {
  profile: BranchNavProfile;
  onCenterPress: () => void;
  centerA11yLabel?: string;
  centerFabVariant?: HoneyFabVariant;
  badges?: Record<string, number>;
};

export function ManufacturingHandoffTabBar({
  state,
  descriptors,
  navigation,
  profile,
  onCenterPress,
  centerA11yLabel = 'New bill',
  centerFabVariant = 'sale',
  badges,
}: ManufacturingHandoffTabBarProps) {
  const insets = useSafeAreaInsets();
  const activeName = state.routes[state.index]?.name;

  const visibleNames = useMemo(() => {
    const names = new Set<string>();
    for (const route of state.routes) {
      const { options } = descriptors[route.key];
      if (!isTabHidden(options)) names.add(route.name);
    }
    return names;
  }, [state.routes, descriptors]);

  const slots = useMemo(() => {
    if (profile === 'biller') return billerSlots();
    if (profile === 'hr_admin') {
      return deskSlots('hr_admin', visibleNames, badges);
    }
    if (profile === 'owner' || profile === 'manager') return deskSlots(profile, visibleNames, badges);
    return deskSlots('manager', visibleNames, badges);
  }, [profile, visibleNames, badges]);

  const openReports = () => {
    const parent = navigation.getParent();
    if (parent) parent.navigate('BranchSalesReport' as never);
  };

  return (
    <View
      style={{
        height: BILLER_TAB_BAR_HEIGHT + insets.bottom,
        paddingBottom: insets.bottom,
        backgroundColor: B.surface,
        borderTopWidth: 1,
        borderTopColor: B.line,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-around',
        paddingTop: 12,
        paddingHorizontal: 8,
        ...Platform.select({
          ios: {
            shadowColor: '#11261A',
            shadowOpacity: 0.16,
            shadowRadius: 20,
            shadowOffset: { width: 0, height: -6 },
          },
          android: { elevation: 12 },
        }),
      }}
    >
      {slots.map((slot) => {
        if (slot.kind === 'fab') {
          return (
            <HoneyFab
              key="fab"
              variant={centerFabVariant}
              accessibilityLabel={centerA11yLabel}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                onCenterPress();
              }}
            />
          );
        }
        if (slot.kind === 'reports') {
          return (
            <Pressable
              key="reports"
              accessibilityRole="button"
              accessibilityLabel="Reports"
              onPress={() => {
                Haptics.selectionAsync();
                openReports();
              }}
              style={{ width: 56, alignItems: 'center', gap: 3, opacity: 0.75 }}
            >
              <MfgIcon name="chart" size={22} color={B.muted} />
              <Text style={{ fontSize: 11, fontWeight: '700', color: B.muted }}>Reports</Text>
            </Pressable>
          );
        }
        const on = activeName === slot.route;
        const onPress = () => {
          Haptics.selectionAsync();
          if (!on) navigation.navigate(slot.route as never);
        };
        return (
          <Pressable
            key={slot.route}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={slot.label}
            onPress={onPress}
            style={{ width: 56, alignItems: 'center', gap: 3, opacity: on ? 1 : 0.75 }}
          >
            <View>
              <MfgIcon name={slot.icon} size={22} color={on ? B.green : B.muted} />
              {slot.badge && slot.badge > 0 ? (
                <View
                  style={{
                    position: 'absolute',
                    top: -4,
                    right: -10,
                    minWidth: 16,
                    height: 16,
                    borderRadius: 8,
                    backgroundColor: '#C23B2E',
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingHorizontal: 3,
                  }}
                >
                  <Text style={{ color: '#fff', fontSize: 9, fontWeight: '800' }}>
                    {slot.badge > 99 ? '99+' : slot.badge}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={{
                fontSize: 11,
                fontWeight: '700',
                color: on ? B.green : B.muted,
                textAlign: 'center',
                width: 56,
              }}
            >
              {slot.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
