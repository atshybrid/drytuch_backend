import React, { useCallback } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MoreLoading, MoreScreen } from '../../features/more/MoreScreen';
import type { RowId } from '../../features/more/types';
import { resolveMoreRole, useMoreAdapter } from '../../features/more/useMoreAdapter';
import { navigateOwnerMoreRow } from '../../lib/mfg-owner-screen-nav';
import { MoreTabScroll } from '../../components/manufacturing/more-tab-scroll';
import { useAuth } from '../../lib/auth-context';
import { useBranch } from '../../lib/branch-context';
import { navigateBillerFaceEnroll } from '../../lib/biller-attendance-nav';
import { useBillerSelfAttendanceSummary } from '../../hooks/use-biller-self-attendance-summary';
import { getUserPermissions } from '../../lib/branch-permissions';
import type { BranchStackParamList } from '../../navigation/types';
import { M } from '../../features/more/theme';
import { MFG_NOTIFY_TEST_COUNT } from '../../lib/mfg-desk-notification-test';

export function BranchMoreScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const { user, logout, refreshProfile } = useAuth();
  const { branch } = useBranch();
  const permissions = getUserPermissions(user);
  const role = resolveMoreRole(user, permissions, branch?.deskRole);
  const { data, loading, load } = useMoreAdapter({ branch, user, permissions, role });
  const { summary: attendance, reload: reloadAttendance } = useBillerSelfAttendanceSummary();
  const [refreshing, setRefreshing] = React.useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([
      refreshProfile(),
      load(),
      role === 'biller' ? reloadAttendance() : Promise.resolve(),
    ]);
    setRefreshing(false);
  }, [load, refreshProfile, reloadAttendance, role]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const onOpen = useCallback(
    (id: RowId) => {
      if (role === 'owner' && navigateOwnerMoreRow(navigation, id)) {
        return;
      }
      switch (id) {
        case 'attendance':
          navigation.navigate(
            permissions.includes('manufacture.branch.manage') ? 'BranchAttendance' : 'BranchSelfAttendance',
          );
          break;
        case 'team':
          navigation.navigate('BranchTeam');
          break;
        case 'fleet':
          navigation.navigate('BranchFleet');
          break;
        case 'reports':
          navigation.navigate('BranchReports');
          break;
        case 'lowStock':
          navigation.navigate('BranchLowStock');
          break;
        case 'leave':
          navigation.navigate('BranchMyLeave');
          break;
        case 'teamLeave':
          navigation.navigate('BranchLeaveApprovals');
          break;
        case 'salary':
          navigation.navigate('BranchMyPay');
          break;
        case 'profile':
          navigation.navigate('BranchMyProfile');
          break;
        case 'printer':
          navigation.navigate('PrinterSettings');
          break;
        case 'sales':
          navigation.navigate('BranchSalesReport');
          break;
        case 'saleReturns':
          navigation.navigate('BranchSaleReturns');
          break;
        case 'expenses':
          navigation.navigate('BranchExpenses');
          break;
        case 'fieldVisits':
          navigation.navigate('BranchFieldVisits');
          break;
        case 'faceEnroll':
          navigateBillerFaceEnroll(navigation, attendance);
          break;
        default:
          break;
      }
    },
    [attendance, navigation, permissions, role],
  );

  return (
    <View style={{ flex: 1, backgroundColor: M.bg }}>
      <MoreTabScroll
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={M.green} />
        }
      >
        {loading && !data ? (
          <MoreLoading />
        ) : data ? (
          <MoreScreen data={data} onOpen={onOpen} onSignOut={() => void logout()} />
        ) : (
          <MoreLoading />
        )}
        {__DEV__ ? (
          <Pressable
            onPress={() => navigation.navigate('MfgDeskNotificationTest')}
            style={{
              marginHorizontal: 16,
              marginBottom: 24,
              padding: 14,
              borderRadius: 14,
              backgroundColor: '#13251B',
            }}
          >
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 14 }}>Test desk notifications ({MFG_NOTIFY_TEST_COUNT})</Text>
            <Text style={{ color: '#8FB09B', fontSize: 12, marginTop: 4 }}>Dev only — debug APK</Text>
          </Pressable>
        ) : null}
      </MoreTabScroll>
    </View>
  );
}
