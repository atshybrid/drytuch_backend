import React, { useMemo } from 'react';
import { Alert } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useTabOptions } from './useTabOptions';
import { BranchTabParamList } from './types';
import { BranchHomeScreen } from '../screens/manufacturing/BranchHomeScreen';
import { BranchBillerHomeScreen } from '../screens/manufacturing/BranchBillerHomeScreen';
import { BranchSaleScreen } from '../screens/manufacturing/BranchSaleScreen';
import { BranchPosSaleEntry } from '../features/pos/branch-pos-sale-entry';
import { BranchSelfAttendanceScreen } from '../screens/manufacturing/BranchSelfAttendanceScreen';
import { BranchStockScreen } from '../screens/manufacturing/BranchStockScreen';
import { BranchFinanceHubScreen } from '../screens/manufacturing/BranchFinanceHubScreen';
import { BranchMoreScreen } from '../screens/manufacturing/BranchMoreScreen';
import { useAuth } from '../lib/auth-context';
import { useBranch } from '../lib/branch-context';
import {
  getUserPermissions,
  mfgCanBranchFinance,
  mfgCanBranchSales,
  mfgCanBranchStock,
} from '../lib/branch-permissions';
import { getBranchNavProfile, getBranchTabOrder } from '../lib/branch-tab-config';
import { sessionFingerprint } from '../lib/session-fingerprint';
import { OwnerInboxScreen } from '../screens/manufacturing/OwnerInboxScreen';
import { OwnerReportsHubScreen } from '../screens/manufacturing/OwnerReportsHubScreen';
import { OwnerPlantHubScreen } from '../screens/manufacturing/OwnerPlantHubScreen';
import { MfgIcon, type MfgIconName } from '../components/mfg-icons';
import { DockProvider } from '../features/manager-pulse/hive-dock';
import { ManufacturingHandoffTabBar } from '../features/biller-nav/ManufacturingHandoffTabBar';
import { BranchTabBar } from './BranchTabBar';
import { MfgDeskNotificationHost } from '../components/manufacturing/mfg-desk-notification-host';
import { useBillerCounterGate } from '../hooks/use-biller-counter-gate';
import { OwnerInboxProvider, useOwnerInboxContextOptional } from '../lib/owner-inbox-context';
import { HrHomeScreen } from '../features/hr/screens/HrHomeScreen';
import { HrAttendanceScreen } from '../features/hr/screens/HrAttendanceScreen';
import { HrPeopleScreen } from '../features/hr/screens/HrPeopleScreen';
import { HrPayrollTabScreen } from '../features/hr/screens/HrPayrollTabScreen';
import { HrMoreScreen } from '../features/hr/screens/HrMoreScreen';

const Tab = createBottomTabNavigator<BranchTabParamList>();

function TabIcon({ name, focused }: { name: MfgIconName; focused: boolean }) {
  const opts = useTabOptions();
  const color = focused ? opts.tabBarActiveTintColor : opts.tabBarInactiveTintColor;
  return <MfgIcon name={name} size={20} color={color} />;
}

const hiddenTab = {
  tabBarItemStyle: { display: 'none' as const },
  tabBarButton: () => null,
  headerShown: false,
};

function BranchTabsNavigator({ isOwner }: { isOwner: boolean }) {
  const opts = useTabOptions();
  const { user } = useAuth();
  const { branch } = useBranch();
  const permissions = getUserPermissions(user);
  const profile = getBranchNavProfile(
    permissions,
    branch?.deskRole,
    (user?.roles ?? []).map((r) => r.code),
  );
  const isBiller = profile === 'biller';
  const isManager = profile === 'manager';
  const isHrAdmin = profile === 'hr_admin';
  const ownerInbox = useOwnerInboxContextOptional();

  const showSales = !isOwner && !isHrAdmin && mfgCanBranchSales(permissions);
  const showStock = isOwner || isHrAdmin || (isManager && mfgCanBranchStock(permissions));
  const showFinance = isOwner || isHrAdmin || (isManager && mfgCanBranchFinance(permissions));

  const ownerTabTitles = useMemo(() => {
    const map = new Map(getBranchTabOrder('owner').map((t) => [t.id, t.label]));
    return map;
  }, []);

  const ownerTabBadges = useMemo(() => {
    if (!isOwner || !ownerInbox || ownerInbox.totalPending <= 0) return undefined;
    return { BranchHome: ownerInbox.totalPending };
  }, [isOwner, ownerInbox?.totalPending]);

  const HomeScreen = isOwner
    ? OwnerInboxScreen
    : isHrAdmin
      ? HrHomeScreen
      : isBiller
        ? BranchBillerHomeScreen
        : BranchHomeScreen;
  const StockScreen = isOwner ? OwnerReportsHubScreen : isHrAdmin ? HrPeopleScreen : BranchStockScreen;
  const FinanceScreen = isOwner ? OwnerPlantHubScreen : isHrAdmin ? HrPayrollTabScreen : BranchFinanceHubScreen;
  const AttendanceScreen = isHrAdmin ? HrAttendanceScreen : BranchSelfAttendanceScreen;
  const MoreScreen = isHrAdmin ? HrMoreScreen : BranchMoreScreen;

  const billerCounter = useBillerCounterGate();
  const billTabBlocked = useMemo(
    () =>
      isBiller &&
      (billerCounter.blockReason === 'pending_approval' ||
        billerCounter.payload.billingStatus === 'CLOSED_PENDING'),
    [isBiller, billerCounter.blockReason, billerCounter.payload.billingStatus],
  );

  const billTabListeners = useMemo(
    () => ({
      tabPress: (e: { preventDefault: () => void }) => {
        if (!billTabBlocked) return;
        e.preventDefault();
        Alert.alert(
          'Handover pending',
          'Branch manager must approve your cash handover before you can bill. Check Dashboard for status.',
        );
      },
    }),
    [billTabBlocked],
  );

  const useHandoffTabBar = isOwner || isManager || isBiller || isHrAdmin;

  return (
    <Tab.Navigator
      tabBar={(props) => {
        const focusedRoute = props.state.routes[props.state.index]?.name;
        const immersiveSale = focusedRoute === 'BranchSale';
        if (useHandoffTabBar && immersiveSale) return null;
        const openDeskSale = () => {
          if (billTabBlocked) {
            Alert.alert(
              'Handover pending',
              'Branch manager must approve your cash handover before you can bill. Check Dashboard for status.',
            );
            return;
          }
          props.navigation.navigate('BranchSale');
        };
        const openGumasta = () => {
          const stack = props.navigation.getParent();
          if (stack) stack.navigate('OwnerGumasta');
        };
        if (useHandoffTabBar) {
          const navProfile = isOwner ? 'owner' : isHrAdmin ? 'hr_admin' : isBiller ? 'biller' : 'manager';
          return (
            <ManufacturingHandoffTabBar
              {...props}
              profile={navProfile}
              badges={ownerTabBadges}
              onCenterPress={
                isOwner
                  ? openGumasta
                  : isHrAdmin
                    ? () => props.navigation.navigate('BranchStock')
                    : openDeskSale
              }
              centerA11yLabel={isOwner ? 'Gumasta agent' : isHrAdmin ? 'People' : 'New bill'}
              centerFabVariant={isHrAdmin ? 'people' : 'sale'}
            />
          );
        }
        return <BranchTabBar {...props} />;
      }}
      screenOptions={{
        ...opts,
        headerShown: false,
        ...(useHandoffTabBar ? { tabBarStyle: { display: 'none', height: 0 } } : {}),
      }}
    >
      <Tab.Screen
        name="BranchHome"
        component={HomeScreen}
        options={{
          title: isOwner ? (ownerTabTitles.get('BranchHome') ?? 'Inbox') : 'Home',
          tabBarIcon: ({ focused }) => (
            <TabIcon name={isOwner ? 'inbox' : isBiller ? 'home' : isManager ? 'chart' : 'home'} focused={focused} />
          ),
        }}
      />
      <Tab.Screen
        name="BranchSale"
        component={isManager || isBiller ? BranchPosSaleEntry : BranchSaleScreen}
        listeners={isBiller ? billTabListeners : undefined}
        options={{
          title: isBiller ? 'Bill' : 'Sales',
          ...(showSales && !(isBiller || isManager) ? {} : hiddenTab),
          tabBarIcon: ({ focused }) => <TabIcon name="receipt" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="BranchAttendance"
        component={AttendanceScreen}
        options={{
          title: 'Attendance',
          ...(isBiller || isHrAdmin ? {} : hiddenTab),
          tabBarIcon: ({ focused }) => <TabIcon name="person" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="BranchStock"
        component={StockScreen}
        options={{
          title: isHrAdmin ? 'People' : isOwner ? (ownerTabTitles.get('BranchStock') ?? 'Reports') : 'Stock',
          ...(isHrAdmin ? hiddenTab : showStock ? {} : hiddenTab),
          tabBarIcon: ({ focused }) => <TabIcon name={isOwner ? 'chart' : 'cube'} focused={focused} />,
        }}
      />
      <Tab.Screen
        name="BranchFinance"
        component={FinanceScreen}
        options={{
          title: isOwner
            ? (ownerTabTitles.get('BranchFinance') ?? 'Plant')
            : isManager
              ? 'Cash'
              : 'Finance',
          ...(showFinance ? {} : hiddenTab),
          tabBarIcon: ({ focused }) => <TabIcon name={isOwner ? 'cube' : 'wallet'} focused={focused} />,
        }}
      />
      <Tab.Screen
        name="BranchMore"
        component={MoreScreen}
        options={{
          title: 'More',
          tabBarIcon: ({ focused }) => <TabIcon name="more" focused={focused} />,
        }}
      />
    </Tab.Navigator>
  );
}

export function BranchTabs() {
  const { user } = useAuth();
  const { branch } = useBranch();
  const profile = getBranchNavProfile(
    getUserPermissions(user),
    branch?.deskRole,
    (user?.roles ?? []).map((r) => r.code),
  );
  const isOwner = profile === 'owner';
  const navKey = `${sessionFingerprint(user)}|${branch?.id ?? ''}|${branch?.deskRole ?? ''}|${profile}`;

  return (
    <DockProvider key={navKey}>
      <MfgDeskNotificationHost />
      {isOwner ? (
        <OwnerInboxProvider branchId={branch?.id}>
          <BranchTabsNavigator isOwner />
        </OwnerInboxProvider>
      ) : (
        <BranchTabsNavigator isOwner={false} />
      )}
    </DockProvider>
  );
}
