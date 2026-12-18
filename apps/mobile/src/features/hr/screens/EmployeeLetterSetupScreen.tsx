import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { BranchStackParamList } from '../../../navigation/types';
import { navigateEmployeeLetterPreview } from '../lib/employee-letter-nav';
import { B } from '../theme';

/** Legacy route — redirects to PDF preview (data comes from employee profile). */
export function EmployeeLetterSetupScreen() {
  const navigation = useNavigation();
  const route = useRoute<RouteProp<BranchStackParamList, 'EmployeeLetterSetup'>>();

  useEffect(() => {
    navigateEmployeeLetterPreview(navigation, route.params);
  }, [navigation, route.params]);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: B.bg }}>
      <ActivityIndicator size="large" color={B.green} />
    </View>
  );
}
