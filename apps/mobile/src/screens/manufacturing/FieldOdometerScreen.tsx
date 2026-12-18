import React from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { HrmScreenHeader } from '../../components/branch-hrm-ui';
import { tradeDeskScreenStyle, TRADE_DESK } from '../../components/branch-trade-dashboard-ui';
import { PrimaryButton, Screen } from '../../components/ui';
import { useFieldDesk } from '../../lib/field-context';
import { spacing } from '../../theme/design-tokens';
import type { FieldStackParamList } from '../../navigation/types';

/** Routes to shared fleet odometer flow when branch id is available for API compatibility. */
export function FieldOdometerScreen() {
  const { desk } = useFieldDesk();
  const navigation = useNavigation<NativeStackNavigationProp<FieldStackParamList>>();
  const vehicle = desk?.vehicle;
  const branchId = vehicle?.fleetRetailBranchId;

  return (
    <Screen scroll style={tradeDeskScreenStyle()}>
      <HrmScreenHeader title="Vehicle" subtitle={vehicle?.registrationNo ?? '—'} />
      <View style={{ padding: spacing.lg, gap: spacing.md }}>
        {!vehicle ? (
          <Text style={{ color: TRADE_DESK.muted }}>No vehicle assigned. Ask admin on web → Field ops.</Text>
        ) : !branchId ? (
          <Text style={{ color: TRADE_DESK.muted }}>
            Vehicle needs a fleet branch link for odometer photos. Admin: Fleet → link vehicle to a hub branch, or
            assign primary branch.
          </Text>
        ) : (
          <>
            <Text style={{ color: TRADE_DESK.muted, lineHeight: 20 }}>
              In-app odometer scan with ML Kit OCR (same as branch fleet).
            </Text>
            <PrimaryButton
              label="Log odometer reading"
              onPress={() =>
                navigation.navigate('FieldFleetOdometer', {
                  vehicleId: vehicle.id,
                  retailBranchId: branchId,
                  registrationNo: vehicle.registrationNo,
                })
              }
            />
          </>
        )}
      </View>
    </Screen>
  );
}
