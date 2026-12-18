import React from 'react';
import { RefreshControl, ScrollView, View, type RefreshControlProps, type ViewStyle } from 'react-native';
import { useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { screenPadding, spacing } from '../../theme/design-tokens';

type AppScreenProps = {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  /** Add top safe-area inset (status bar). Use when there is no native stack/tab header. */
  safeTop?: boolean;
  style?: ViewStyle;
  refreshControl?: React.ReactElement<RefreshControlProps>;
};

/** Safe-area screen shell — layout only; use Paper inside for components. */
export function AppScreen({
  children,
  scroll,
  padded = true,
  safeTop = false,
  style,
  refreshControl,
}: AppScreenProps) {
  const paper = useTheme();
  const insets = useSafeAreaInsets();
  const pad = padded
    ? { paddingHorizontal: screenPadding, paddingBottom: insets.bottom + spacing.xl }
    : {};
  const topInset = safeTop ? insets.top + 8 : 8;
  const topPad = scroll ? { paddingTop: topInset } : { paddingTop: topInset };

  if (scroll) {
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: paper.colors.background }}
        contentContainerStyle={[topPad, pad, style]}
        keyboardShouldPersistTaps="handled"
        refreshControl={refreshControl}
      >
        {children}
      </ScrollView>
    );
  }

  return (
    <View
      style={[
        { flex: 1, backgroundColor: paper.colors.background },
        topPad,
        pad,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export { RefreshControl };
