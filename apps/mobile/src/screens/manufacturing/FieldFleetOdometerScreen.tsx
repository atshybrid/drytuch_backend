import React from 'react';
import { Alert } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { todayIso } from '../../lib/format';
import { FleetOdometerCapture } from './fleet-odometer-capture';
import type { FieldStackParamList } from '../../navigation/types';

export function FieldFleetOdometerScreen() {
  const route = useRoute<RouteProp<FieldStackParamList, 'FieldFleetOdometer'>>();
  const navigation = useNavigation<NativeStackNavigationProp<FieldStackParamList>>();

  const {
    vehicleId,
    registrationNo,
    retailBranchId,
    readingType = 'DAY_START',
    logDate,
    lastKnownKm,
  } = route.params;

  return (
    <FleetOdometerCapture
      retailBranchId={retailBranchId}
      vehicleId={vehicleId}
      registrationNo={registrationNo}
      readingType={readingType}
      logDate={logDate ?? todayIso()}
      lastKnownKm={lastKnownKm}
      onSaved={() => {
        Alert.alert('Saved', 'Odometer reading recorded.');
        navigation.goBack();
      }}
      onCancel={() => navigation.goBack()}
    />
  );
}
