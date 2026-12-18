import React from 'react';
import { IconButton, useTheme } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { CafeStackParamList } from './types';

export function CafeMoreHeaderButton() {
  const nav = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const theme = useTheme();
  return (
    <IconButton
      icon="dots-grid"
      mode="contained-tonal"
      containerColor={theme.colors.surfaceVariant}
      iconColor={theme.colors.primary}
      size={22}
      accessibilityLabel="More options"
      onPress={() => nav.navigate('CafeMore')}
    />
  );
}
