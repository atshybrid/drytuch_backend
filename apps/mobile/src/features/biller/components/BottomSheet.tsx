import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDockOverlayLock } from '../../manager-pulse/hive-dock';
import { T } from '../ui';

/** Generic bottom sheet. Render at the root of a screen (absolute). Reusable for any sheet. */
export function BottomSheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: React.ReactNode }) {
  useDockOverlayLock(visible);
  const insets = useSafeAreaInsets();
  const y = useSharedValue(1), o = useSharedValue(0);
  useEffect(() => {
    y.value = withSpring(visible ? 0 : 1, { damping: 20, stiffness: 180 });
    o.value = withTiming(visible ? 1 : 0, { duration: 250 });
  }, [visible]);
  const sc = useAnimatedStyle(() => ({ opacity: o.value }));
  const sh = useAnimatedStyle(() => ({ transform: [{ translateY: y.value * 600 }] }));
  return (
    <>
      <Animated.View pointerEvents={visible ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(5,10,7,0.5)', zIndex: 20 }, sc]}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
      </Animated.View>
      <Animated.View
        pointerEvents={visible ? 'auto' : 'none'}
        style={[s.sh, sh, { paddingBottom: Math.max(insets.bottom, 12) + 16 }]}
      >
        <View style={s.gr} />
        {children}
      </Animated.View>
    </>
  );
}
const s = StyleSheet.create({
  sh: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: T.surface, borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 18, zIndex: 21 },
  gr: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: T.line, marginBottom: 14 },
});
