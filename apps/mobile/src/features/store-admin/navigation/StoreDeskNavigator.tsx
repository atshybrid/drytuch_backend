import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { BottomTabBarProps, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { BlurView } from 'expo-blur';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from '../components/ui';
import { useTheme } from '../theme/ThemeProvider';
import { useApp } from '../store/AppStore';
import { countQueues } from '../lib/orders';
import { ROLES, TabKey } from '../lib/roles';
import DashboardScreen from '../screens/DashboardScreen';
import OrdersScreen from '../screens/OrdersScreen';
import OrderDetailScreen from '../screens/OrderDetailScreen';
import ProductsScreen from '../screens/ProductsScreen';
import ProductEditorScreen from '../screens/ProductEditorScreen';
import MoreScreen from '../screens/MoreScreen';
import SettingsScreen from '../screens/SettingsScreen';
import GstScreen from '../screens/GstScreen';
import {
  BannersScreen,
  CategoriesScreen,
  CouponsScreen,
  ShippingScreen,
  SuppliersScreen,
  TeamScreen,
} from '../screens/ModuleScreens';
import { AccountScreen, PackScreen, ShipHomeScreen } from '../screens/RoleScreens';
import { ChangeMpinScreen } from '../screens/MpinScreen';

const mpinModal = {
  animation: 'slide_from_bottom' as const,
  presentation: 'fullScreenModal' as const,
  gestureEnabled: false,
};

const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();
const stackOpts = {
  headerShown: false,
  animation: 'slide_from_right' as const,
  gestureEnabled: true,
};

const HomeStack = () => (
  <Stack.Navigator screenOptions={stackOpts}>
    <Stack.Screen name="Dashboard" component={DashboardScreen} />
  </Stack.Navigator>
);
const OrdersStack = () => (
  <Stack.Navigator screenOptions={stackOpts}>
    <Stack.Screen name="Orders" component={OrdersScreen} />
    <Stack.Screen name="OrderDetail" component={OrderDetailScreen} />
  </Stack.Navigator>
);
const ProductsStack = () => (
  <Stack.Navigator screenOptions={stackOpts}>
    <Stack.Screen name="Products" component={ProductsScreen} />
    <Stack.Screen
      name="ProductEditor"
      component={ProductEditorScreen}
      options={{ animation: 'slide_from_bottom' }}
    />
  </Stack.Navigator>
);
const MoreStack = () => (
  <Stack.Navigator screenOptions={stackOpts}>
    <Stack.Screen name="More" component={MoreScreen} />
    <Stack.Screen name="Settings" component={SettingsScreen} />
    <Stack.Screen name="Gst" component={GstScreen} />
    <Stack.Screen name="Coupons" component={CouponsScreen} />
    <Stack.Screen name="Categories" component={CategoriesScreen} />
    <Stack.Screen name="Banners" component={BannersScreen} />
    <Stack.Screen name="Suppliers" component={SuppliersScreen} />
    <Stack.Screen name="Shipping" component={ShippingScreen} />
    <Stack.Screen name="Team" component={TeamScreen} />
    <Stack.Screen name="ChangeMpin" component={ChangeMpinScreen} options={mpinModal} />
  </Stack.Navigator>
);
const ShipStack = () => (
  <Stack.Navigator screenOptions={stackOpts}>
    <Stack.Screen name="ShipHome" component={ShipHomeScreen} />
    <Stack.Screen name="OrderDetail" component={OrderDetailScreen} />
  </Stack.Navigator>
);
const PackStack = () => (
  <Stack.Navigator screenOptions={stackOpts}>
    <Stack.Screen name="Pack" component={PackScreen} />
    <Stack.Screen name="OrderDetail" component={OrderDetailScreen} />
  </Stack.Navigator>
);
const GstStack = () => (
  <Stack.Navigator screenOptions={stackOpts}>
    <Stack.Screen name="GstHome" component={GstScreen} />
  </Stack.Navigator>
);
const AccountStack = () => (
  <Stack.Navigator screenOptions={stackOpts}>
    <Stack.Screen name="Account" component={AccountScreen} />
    <Stack.Screen name="ChangeMpin" component={ChangeMpinScreen} options={mpinModal} />
  </Stack.Navigator>
);

const TAB_DEF: Record<TabKey, { label: string; icon: IconName; component: React.ComponentType }> = {
  HomeTab: { label: 'Home', icon: 'home', component: HomeStack },
  OrdersTab: { label: 'Orders', icon: 'file-text', component: OrdersStack },
  ProductsTab: { label: 'Products', icon: 'box', component: ProductsStack },
  MoreTab: { label: 'Store', icon: 'grid', component: MoreStack },
  ShipTab: { label: 'Shipping', icon: 'truck', component: ShipStack },
  PackTab: { label: 'To pack', icon: 'package', component: PackStack },
  GstTab: { label: 'GSTR-1', icon: 'file-text', component: GstStack },
  AccountTab: { label: 'Account', icon: 'user', component: AccountStack },
};

function TabBar({ state, navigation }: BottomTabBarProps) {
  const { c, fonts, dark } = useTheme();
  const { orders } = useApp();
  const insets = useSafeAreaInsets();
  const toPack = countQueues(orders).pack;
  const nested = state.routes[state.index].state;
  if (nested && (nested.index ?? 0) > 0) return null;
  return (
    <View style={[styles.wrap, { bottom: insets.bottom + 10 }]}>
      <BlurView
        intensity={Platform.OS === 'ios' ? 60 : 0}
        tint={dark ? 'dark' : 'light'}
        style={[
          styles.bar,
          {
            borderColor: c.line,
            backgroundColor: Platform.OS === 'ios' ? 'transparent' : c.surface,
          },
        ]}
      >
        {state.routes.map((r, i) => {
          const on = state.index === i;
          const m = TAB_DEF[r.name as TabKey];
          const badge = (r.name === 'OrdersTab' || r.name === 'PackTab') && toPack > 0;
          return (
            <Pressable
              key={r.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={m.label}
              onPress={() => {
                Haptics.selectionAsync();
                navigation.navigate(r.name);
              }}
              style={styles.tab}
            >
              <TabPill on={on}>
                <Icon name={m.icon} size={20} color={on ? c.primaryInk : c.muted} />
              </TabPill>
              <Text
                style={{
                  fontFamily: fonts.bodySemi,
                  fontSize: 11,
                  color: on ? c.primaryInk : c.muted,
                }}
              >
                {m.label}
              </Text>
              {badge ? (
                <View
                  style={[styles.badge, { backgroundColor: c.bad, borderColor: c.surface }]}
                >
                  <Text style={{ color: '#fff', fontFamily: fonts.bodyBold, fontSize: 10.5 }}>
                    {toPack}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </BlurView>
    </View>
  );
}

function TabPill({ on, children }: { on: boolean; children: React.ReactNode }) {
  const { c } = useTheme();
  const a = useAnimatedStyle(() => ({
    width: withSpring(on ? 56 : 44, { damping: 16 }),
    backgroundColor: on ? c.primarySoft : 'transparent',
  }));
  return <Animated.View style={[styles.pill, a]}>{children}</Animated.View>;
}

function RoleTabs() {
  const { role } = useApp();
  return (
    <Tabs.Navigator
      key={role}
      screenOptions={{ headerShown: false }}
      tabBar={(p) => <TabBar {...p} />}
    >
      {ROLES[role].tabs.map((k) => (
        <Tabs.Screen key={k} name={k} component={TAB_DEF[k].component} />
      ))}
    </Tabs.Navigator>
  );
}

/** Nested under MainNavigator — auth is handled by Gumasta login. */
export function StoreDeskNavigator() {
  return <RoleTabs />;
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12 },
  bar: {
    flexDirection: 'row',
    height: 66,
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
    padding: 6,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  pill: { height: 28, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 2,
    left: '56%',
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
});
