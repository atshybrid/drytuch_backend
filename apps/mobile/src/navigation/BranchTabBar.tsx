import React from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { BottomTabBarProps, type BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from 'react-native-paper';
import { MaterialIcon, type MaterialIconName } from '../components/material-icon';
import { MFG_TAB_ICONS } from '../theme/mfg-tokens';

function isTabHidden(options: BottomTabNavigationOptions) {
  const style = options.tabBarItemStyle;
  if (style && (style as ViewStyle).display === 'none') return true;
  return false;
}

export function BranchTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();

  const visibleRoutes = state.routes.filter((route) => {
    const { options } = descriptors[route.key];
    return !isTabHidden(options);
  });

  const activeKey = state.routes[state.index]?.key;

  return (
    <View
      style={[
        styles.wrap,
        {
          paddingBottom: Math.max(insets.bottom, 6),
          backgroundColor: theme.colors.surface,
          borderTopColor: theme.colors.outlineVariant,
        },
      ]}
    >
      <View style={styles.row}>
        {visibleRoutes.map((route) => {
          const { options } = descriptors[route.key];
          const label = options.title ?? route.name;
          const focused = route.key === activeKey;
          const color = focused ? theme.colors.primary : theme.colors.onSurfaceVariant;
          const icon = MFG_TAB_ICONS[route.name] ?? 'circle-outline';

          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
          };

          return (
            <Pressable key={route.key} onPress={onPress} style={styles.tab} accessibilityRole="button">
              {focused ? (
                <View style={[styles.activeBar, { backgroundColor: theme.colors.primary }]} />
              ) : (
                <View style={styles.activeBarPlaceholder} />
              )}
              <MaterialIcon name={icon as MaterialIconName} size={22} color={color} />
              <Text style={[styles.label, { color, fontWeight: focused ? '600' : '500' }]} numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', paddingTop: 4 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 6, gap: 3, minWidth: 0 },
  activeBar: {
    position: 'absolute',
    top: 0,
    width: 28,
    height: 2,
    borderRadius: 1,
  },
  activeBarPlaceholder: { position: 'absolute', top: 0, width: 28, height: 2 },
  label: { fontSize: 10 },
});
