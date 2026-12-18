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

/** Owner tab — plant / factory tools (labels, inbound stock). */
export function OwnerPlantHubScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const { branch } = useBranch();
  const theme = useTheme();

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ManagerDashboardScroll>
        <ManagerTabHeader
          title="Plant"
          subtitle="Factory labels & branch stock movement"
          branchName={branch?.name}
        />
        <ManagerHubCardGrid
          items={[
            {
              id: 'fg-label',
              title: 'FG MRP labels',
              description: '50×25 mm thermal · WiFi printer',
              icon: 'printer-outline',
              iconColor: MFG_DASH.sales,
              onPress: () => navigation.navigate('OwnerFgLabel'),
            },
            {
              id: 'inbound',
              title: 'Receive stock',
              description: 'Plant dispatch → branch',
              icon: 'truck-delivery-outline',
              iconColor: '#E65100',
              onPress: () => navigation.navigate('BranchStockInbound', { tab: 'pending' }),
            },
            {
              id: 'low',
              title: 'Low stock',
              description: 'Reorder at this branch',
              icon: 'package-variant',
              iconColor: MFG_DASH.stock,
              onPress: () => navigation.navigate('BranchLowStock'),
            },
            {
              id: 'request',
              title: 'Stock request',
              description: 'Ask plant for FG',
              icon: 'archive-arrow-down-outline',
              iconColor: '#1565C0',
              onPress: () => navigation.navigate('BranchStockRequest'),
            },
          ]}
        />
      </ManagerDashboardScroll>
    </View>
  );
}
