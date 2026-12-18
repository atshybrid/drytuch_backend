import React from 'react';
import { ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTheme } from 'react-native-paper';
import { useBranch } from '../../lib/branch-context';
import {
  MFG_DASH,
  ManagerHubCardGrid,
  ManagerTabHeader,
} from '../../components/manufacturing/branch-manager-dashboard';
import { BranchStackParamList } from '../../navigation/types';
import { spacing } from '../../theme/design-tokens';

export function BranchReportsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const { branch } = useBranch();
  const theme = useTheme();

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl }}>
        <ManagerTabHeader title="Reports" subtitle="Sales, items & treasury" branchName={branch?.name} />
        <ManagerHubCardGrid
          items={[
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
              description: 'Bills & totals',
              icon: 'chart-bar',
              iconColor: MFG_DASH.sales,
              onPress: () => navigation.navigate('BranchSalesReport'),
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
              description: 'Branch spends',
              icon: 'cash',
              iconColor: MFG_DASH.cash,
              onPress: () => navigation.navigate('BranchExpenseReport'),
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
              id: 'pay',
              title: 'My incentives',
              description: 'Branch sales incentive share',
              icon: 'wallet-outline',
              iconColor: '#2E7D32',
              onPress: () => navigation.navigate('BranchMyPay'),
            },
          ]}
        />
      </ScrollView>
    </View>
  );
}
