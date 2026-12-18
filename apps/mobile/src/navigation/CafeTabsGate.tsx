import React, { useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { CafeTabs } from './CafeTabs';
import { CafeStackParamList } from './types';
import { useCafeCounterGate } from '../lib/cafe-counter-gate-context';
import { LoadingState } from '../components/ui';
import { useAuth } from '../lib/auth-context';
import { sessionFingerprint } from '../lib/session-fingerprint';
import { CafeFaceEnrollmentHost } from '../components/cafe/CafeFaceEnrollmentHost';

/** Loads counter gate then shows tabs — no full-screen settlement trap. */
export function CafeTabsGate() {
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { loading, refresh } = useCafeCounterGate();
  const { user, refreshProfile } = useAuth();
  const tabsKey = sessionFingerprint(user);

  useEffect(() => {
    const unsub = navigation.addListener('focus', () => {
      void refreshProfile();
      void refresh();
    });
    return unsub;
  }, [navigation, refresh, refreshProfile]);

  if (loading) {
    return <LoadingState message="Checking counter shift…" />;
  }

  return (
    <>
      <CafeTabs key={tabsKey} />
      <CafeFaceEnrollmentHost />
    </>
  );
}
