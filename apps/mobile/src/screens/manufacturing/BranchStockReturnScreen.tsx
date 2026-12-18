import React, { useCallback } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBranch } from '../../lib/branch-context';
import { ReturnToDepotScreen } from '../../features/return-depot/ReturnToDepotScreen';
import { EMPTY_RETURN_DATA, useReturnAdapter } from '../../features/return-depot/useReturnAdapter';
import { footerAboveTabBar } from '../../features/nav/bottom-nav-tokens';
import { B } from '../../features/return-depot/theme';

export function BranchStockReturnScreen({
  embedded = false,
  searchQuery = '',
}: {
  embedded?: boolean;
  searchQuery?: string;
}) {
  const { branch } = useBranch();
  const insets = useSafeAreaInsets();
  const bottomInset = embedded ? footerAboveTabBar(insets.bottom) : insets.bottom;
  const { data, loading, reload, submit } = useReturnAdapter(branch?.id, branch?.legalEntityId);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  if (!branch) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: B.bg }}>
        <ActivityIndicator color={B.green} />
      </View>
    );
  }

  const display = data ?? EMPTY_RETURN_DATA;

  return (
    <View style={{ flex: 1, backgroundColor: B.bg }}>
      {loading && display.items.length === 0 && display.returns.length === 0 ? (
        <View style={{ position: 'absolute', top: 12, right: 16, zIndex: 2 }}>
          <ActivityIndicator color={B.green} />
        </View>
      ) : null}
      <ReturnToDepotScreen
        data={display}
        query={searchQuery}
        onSubmit={submit}
        bottomInset={bottomInset}
        compact={embedded}
      />
    </View>
  );
}
