import React from 'react';
import Animated from 'react-native-reanimated';
import { RefreshControl, type RefreshControlProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing } from '../../theme/design-tokens';
import { BOTTOM_NAV_SCROLL_PAD } from '../nav/bottom-nav-tokens';
import { useDockScroll } from './hive-dock';
import { PULSE_T } from './pulse-tokens';

export function PulseDeskScroll({
  children,
  refreshControl,
}: {
  children: React.ReactNode;
  refreshControl?: React.ReactElement<RefreshControlProps>;
}) {
  const insets = useSafeAreaInsets();
  const onScroll = useDockScroll();
  return (
    <Animated.ScrollView
      onScroll={onScroll}
      scrollEventThrottle={16}
      style={{ flex: 1, backgroundColor: PULSE_T.bg }}
      contentContainerStyle={{
        paddingTop: insets.top,
        paddingBottom: insets.bottom + spacing.lg + BOTTOM_NAV_SCROLL_PAD,
      }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={refreshControl}
    >
      {children}
    </Animated.ScrollView>
  );
}
