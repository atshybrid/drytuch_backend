import React from 'react';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useBranch } from '../../lib/branch-context';
import { todayIso } from '../../lib/format';
import { FleetOdometerCapture } from './fleet-odometer-capture';
import type { BranchStackParamList } from '../../navigation/types';

export function BranchFleetOdometerScreen() {
  const route = useRoute<RouteProp<BranchStackParamList, 'BranchFleetOdometer'>>();
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const { branch } = useBranch();

  const { vehicleId, registrationNo, vehiclePhotoUrl, readingType, logDate, lastKnownKm } = route.params;

  if (!branch?.id) return null;

  return (
    <FleetOdometerCapture
      retailBranchId={branch.id}
      vehicleId={vehicleId}
      registrationNo={registrationNo}
      vehiclePhotoUrl={vehiclePhotoUrl}
      readingType={readingType}
      logDate={logDate ?? todayIso()}
      lastKnownKm={lastKnownKm}
      onSaved={(km) => {
        navigation.navigate('BranchFleet', {
          odometerSaved: { registrationNo, km },
        });
      }}
      onCancel={() => navigation.goBack()}
    />
  );
}
