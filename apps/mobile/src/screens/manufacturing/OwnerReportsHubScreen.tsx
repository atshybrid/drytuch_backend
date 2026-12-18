import React from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTheme } from 'react-native-paper';
import { useBranch } from '../../lib/branch-context';
import {
  MFG_DASH,
  ManagerDashboardScroll,
  ManagerHubCardGrid,
  ManagerTabHeader,
} from '../../components/manufacturing/branch-manager-dashboard';
import { BranchStackParamList } from '../../navigation/types';

/** Owner tab — branch KPI reports (not billing). */
export function OwnerReportsHubScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const { branch } = useBranch();
  const theme = useTheme();

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ManagerDashboardScroll>
        <ManagerTabHeader
          title="Reports"
          subtitle="Sales, treasury & stock for this branch"
          branchName={branch?.name}
        />
        <ManagerHubCardGrid
          items={[
            {
              id: 'gumasta',
              title: 'Gumasta AI',
              description: 'Telugu / English — sales, GST, reports',
              icon: 'chat-processing-outline',
              iconColor: '#B9793A',
              onPress: () => navigation.navigate('OwnerGumasta'),
            },
            {
              id: 'analytics',
              title: 'Sales analytics',
              description: '6-month trend & growth',
              icon: 'chart-line',
              iconColor: '#6A1B9A',
              onPress: () => navigation.navigate('BranchSalesAnalytics'),
            },
            {
              id: 'sales',
              title: 'Sales report',
              description: 'Cash · UPI · card · filters',
              icon: 'chart-bar',
              iconColor: MFG_DASH.sales,
              onPress: () => navigation.navigate('OwnerSalesReport'),
            },
            {
              id: 'item',
              title: 'Item-wise sales',
              description: 'By product & date range',
              icon: 'format-list-bulleted',
              iconColor: '#1565C0',
              onPress: () => navigation.navigate('BranchItemSales'),
            },
            {
              id: 'exp',
              title: 'Expense report',
              description: 'All branches & companies',
              icon: 'cash',
              iconColor: MFG_DASH.cash,
              onPress: () => navigation.navigate('OwnerExpenseReport'),
            },
            {
              id: 'low',
              title: 'Low stock',
              description: 'Reorder list',
              icon: 'package-variant',
              iconColor: MFG_DASH.stock,
              onPress: () => navigation.navigate('BranchLowStock'),
            },
            {
              id: 'day',
              title: 'Day book',
              description: 'Daily treasury',
              icon: 'book-open-outline',
              iconColor: '#B8860B',
              onPress: () => navigation.navigate('BranchDayBook'),
            },
            {
              id: 'cash',
              title: 'Cash ledger',
              description: 'Branch cash in / out',
              icon: 'wallet-outline',
              iconColor: MFG_DASH.cash,
              onPress: () => navigation.navigate('BranchCashLedger'),
            },
            {
              id: 'returns',
              title: 'Sale returns',
              description: 'Refunds & approvals',
              icon: 'backup-restore',
              iconColor: '#C62828',
              onPress: () => navigation.navigate('BranchSaleReturns'),
            },
          ]}
        />
      </ManagerDashboardScroll>
    </View>
  );
}
