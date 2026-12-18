// Custom bottom tab bar for React Navigation (@react-navigation/bottom-tabs).
// Layout: Home | Profile | [center honey "New bill" button] | Reports | More
// Exact spec from reference/hivery-biller-dashboard-v2.html (.nav): 78px dock (+ safe-area), white (#fff), 1px top border, 24px top radius, soft upward shadow,
// 12px top padding, items 56px wide, icon 22px, label 11px/700, inactive = muted @ 75% opacity, active = green @ 100%.
import React from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { BarChart3, Home, MoreHorizontal, User } from 'lucide-react-native';
import { B } from './theme';
import { HoneyFab } from './HoneyFab';

// Map YOUR route names here. Order = left to right. 'NEW_BILL' is the center action (not a tab screen).
export const TABS = [
  { route: 'Home', label: 'Home', Icon: Home },
  { route: 'Profile', label: 'Profile', Icon: User },
  { route: 'NEW_BILL', label: '', Icon: null },
  { route: 'Reports', label: 'Reports', Icon: BarChart3 },
  { route: 'More', label: 'More', Icon: MoreHorizontal },
] as const;
export const NEW_BILL_TARGET = 'Sales'; // existing New bill / POS screen name in our navigator

export function BillerTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const activeName = state.routes[state.index]?.name;
  return (
    <View style={{ height: 78 + insets.bottom, paddingBottom: insets.bottom, backgroundColor: B.surface, borderTopWidth: 1, borderTopColor: B.line, borderTopLeftRadius: 24, borderTopRightRadius: 24,
      flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-around', paddingTop: 12, paddingHorizontal: 8,
      ...Platform.select({ ios: { shadowColor: '#11261A', shadowOpacity: 0.16, shadowRadius: 20, shadowOffset: { width: 0, height: -6 } }, android: { elevation: 12 } }) }}>
      {TABS.map(t => {
        if (t.route === 'NEW_BILL') return <HoneyFab key="fab" onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); navigation.navigate(NEW_BILL_TARGET as never); }} />;
        const on = activeName === t.route, Icon = t.Icon!;
        return (
          <Pressable key={t.route} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t.label}
            onPress={() => { Haptics.selectionAsync(); if (!on) navigation.navigate(t.route as never); }}
            style={{ width: 56, alignItems: 'center', gap: 3, opacity: on ? 1 : 0.75 }}>
            <Icon size={22} color={on ? B.green : B.muted} strokeWidth={1.9} />
            <Text style={{ fontSize: 11, fontWeight: '700', color: on ? B.green : B.muted }}>{t.label}</Text>
          </Pressable>);
      })}
    </View>);
}
export default BillerTabBar;
