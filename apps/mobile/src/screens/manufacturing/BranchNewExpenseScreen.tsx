import React, { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { BranchExpenseCreateForm } from '../../components/manufacturing/branch-expense-form-ui';
import { useAuth } from '../../lib/auth-context';
import { getUserPermissions, mfgIsBillerDesk, mfgIsBranchManager } from '../../lib/branch-permissions';
import { useBranch } from '../../lib/branch-context';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { LoadingState } from '../../components/ui';
import type { BranchStackParamList } from '../../navigation/types';

export function BranchNewExpenseScreen() {
  const { branch } = useBranch();
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const { user } = useAuth();
  const permissions = getUserPermissions(user);
  const isManager = mfgIsBranchManager(permissions);
  const isBiller = mfgIsBillerDesk(permissions);
  const [employeeId, setEmployeeId] = useState<string | undefined>();

  useEffect(() => {
    if (!isBiller) return;
    void (async () => {
      try {
        const res = await manufacturingApi.hrmMyEmployee();
        const emp = unwrapData<{ employee?: { id?: string } }>(res.data).employee;
        if (emp?.id) setEmployeeId(String(emp.id));
      } catch {
        setEmployeeId(undefined);
      }
    })();
  }, [isBiller]);

  if (!branch) return <LoadingState message="No branch" />;

  return (
    <BranchExpenseCreateForm
      branchId={branch.id}
      branchName={branch.name}
      managerDesk={isManager}
      personalDesk={isBiller}
      employeeId={employeeId}
      onBack={() => navigation.goBack()}
      onSubmitted={() => navigation.goBack()}
    />
  );
}
