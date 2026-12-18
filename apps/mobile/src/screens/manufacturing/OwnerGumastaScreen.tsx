import React, { useCallback, useEffect } from 'react';
import { StatusBar } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../lib/auth-context';
import { useBranch } from '../../lib/branch-context';
import GumastaScreen from '../../features/gumasta/GumastaScreen';
import { useGumastaOwnerAdapter } from '../../features/gumasta/use-gumasta-owner-adapter';
import { BranchStackParamList } from '../../navigation/types';

export function OwnerGumastaScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const { user } = useAuth();
  const { branch } = useBranch();
  const onBack = useCallback(() => navigation.goBack(), [navigation]);
  const branchLabel = branch?.name ?? user?.tenant?.businessName ?? 'All branches';
  const props = useGumastaOwnerAdapter({ branchName: branchLabel, onBack });

  useEffect(() => {
    const unsub = navigation.addListener('beforeRemove', () => {
      props.stopAudio?.();
    });
    return unsub;
  }, [navigation, props.stopAudio]);

  return (
    <>
      <StatusBar barStyle="dark-content" backgroundColor="#F3F7F4" />
      <GumastaScreen {...props} />
    </>
  );
}
