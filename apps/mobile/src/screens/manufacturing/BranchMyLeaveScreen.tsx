import React from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { MyLeaveScreen } from '../../features/leave/MyLeaveScreen';
import { useLeaveAdapter } from '../../features/leave/useLeaveAdapter';
import { useBranchOptional } from '../../lib/branch-context';
import { useAuth } from '../../lib/auth-context';

export function BranchMyLeaveScreen() {
  const navigation = useNavigation();
  const branch = useBranchOptional()?.branch ?? null;
  const { user } = useAuth();
  const employeeLabel = user?.fullName ?? user?.firstName ?? branch?.name ?? 'Employee';
  const { data, loading, refreshing, load, apply, cancel, setRefreshing } = useLeaveAdapter(employeeLabel);

  useFocusEffect(
    React.useCallback(() => {
      void load();
    }, [load]),
  );

  return (
    <MyLeaveScreen
      data={data}
      loading={loading}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        void load();
      }}
      onBack={() => navigation.goBack()}
      onApply={apply}
      onCancel={cancel}
    />
  );
}
