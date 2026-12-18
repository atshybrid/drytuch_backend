import React from 'react';
import { View, type ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BOTTOM_NAV_SCROLL_PAD } from '../nav/bottom-nav-tokens';
import { ToastHost } from './ui/sheets';
import { B } from './theme';

/** Bottom inset for HR tab screens (handoff tab bar + home indicator). */
export function hrTabScrollPaddingBottom(bottomInset: number) {
  return bottomInset + BOTTOM_NAV_SCROLL_PAD + 16;
}

/** Right-side FAB on HR tab screens — content view already ends at tab bar top. */
export function hrTabFabBottomOffset(): number {
  return 12;
}

/** Add to scroll padding when a 56px FAB sits above the tab bar. */
export function hrTabFabScrollExtra(): number {
  return 56 + hrTabFabBottomOffset() + 12;
}

export function useHrTabScrollPadding(): Pick<ViewStyle, 'paddingBottom'> {
  const insets = useSafeAreaInsets();
  return { paddingBottom: hrTabScrollPaddingBottom(insets.bottom) };
}

/** Pushed HR stack screens (no bottom tab bar). */
export function useHrStackScrollPadding(): Pick<ViewStyle, 'paddingBottom'> {
  const insets = useSafeAreaInsets();
  return { paddingBottom: insets.bottom + 32 };
}

/**
 * Wrap every HR screen (tabs + stack). Applies top safe area so content clears the status bar.
 * Do not add `insets.top` on individual screens — only bottom scroll padding where needed.
 */
export function HrShell({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: B.bg }} edges={['top']}>
      <View style={{ flex: 1, backgroundColor: B.bg }}>
        <ToastHost />
        {children}
      </View>
    </SafeAreaView>
  );
}
