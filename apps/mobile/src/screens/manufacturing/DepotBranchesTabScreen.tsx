import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { DepotChildScreen, DepotPillTabs } from '../../components/manufacturing/depot-child-ui';
import { useTradeDepotDesk } from '../../lib/depot-context';
import { tradeDeskScreenStyle } from '../../theme/mfg-tokens';
import type { DepotTabParamList } from '../../navigation/types';
import { DepotBranchRequestsScreen } from './DepotBranchRequestsScreen';
import { DepotBranchReturnsScreen } from './DepotBranchReturnsScreen';
import { DepotTransfersScreen } from './DepotTransfersScreen';

type Seg = 'requests' | 'returns' | 'transfers';

export function DepotBranchesTabScreen() {
  const { desk } = useTradeDepotDesk();
  const route = useRoute<RouteProp<DepotTabParamList, 'DepotBranches'>>();
  const pending = desk?.summary.pendingBranchStockRequests ?? 0;
  const pendingReturns = (desk?.summary as { pendingBranchStockReturns?: number })?.pendingBranchStockReturns ?? 0;
  const initial = route.params?.segment === 'transfers' ? 'transfers' : 'requests';
  const [seg, setSeg] = useState<Seg>(initial);
  const receiveMode = route.params?.receiveMode === true;
  const icPoNo = route.params?.icPoNo;

  useFocusEffect(
    useCallback(() => {
      if (route.params?.segment === 'transfers' || route.params?.receiveMode) {
        setSeg('transfers');
      }
    }, [route.params?.segment, route.params?.receiveMode]),
  );

  return (
    <View style={[tradeDeskScreenStyle(), { flex: 1 }]}>
      <DepotChildScreen eyebrow="Outlets only — not factory inward" title="Branches" />
      <DepotPillTabs
        value={seg}
        onChange={setSeg}
        options={[
          { id: 'requests', label: pending > 0 ? `Requests · ${pending}` : 'Requests' },
          {
            id: 'returns',
            label: pendingReturns > 0 ? `Returns · ${pendingReturns}` : 'Returns',
          },
          { id: 'transfers', label: 'Transfers' },
        ]}
      />
      {seg === 'requests' ? (
        <DepotBranchRequestsScreen embedded />
      ) : seg === 'returns' ? (
        <DepotBranchReturnsScreen embedded />
      ) : (
        <DepotTransfersScreen
          embedded
          transfersTab={!receiveMode}
          receiveMode={receiveMode}
          icPoNo={icPoNo}
        />
      )}
    </View>
  );
}
