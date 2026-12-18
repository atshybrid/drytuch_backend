import React, { useCallback } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { DayBookScreen } from '../../features/daybook/DayBookScreen';
import { useDayBookProps } from '../../features/daybook/use-day-book-props';
import { useBranch } from '../../lib/branch-context';
import { LoadingState } from '../../components/ui';
import type { BranchStackParamList } from '../../navigation/types';

export function BranchDayBookScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList, 'BranchDayBook'>>();
  const { branch } = useBranch();
  const props = useDayBookProps(navigation);

  const onRefresh = useCallback(() => {
    void props.refetch();
  }, [props.refetch]);

  if (props.loading && !props.entries.length) {
    return <LoadingState />;
  }

  return (
    <DayBookScreen
      {...props}
      branchName={branch?.name}
      refreshing={props.loading}
      onRefresh={onRefresh}
    />
  );
}
