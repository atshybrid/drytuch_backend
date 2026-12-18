import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

const FADE_MS = 100;

type Props = {
  visible: boolean;
  onClose: () => void;
  onDismissed?: () => void;
  scrimClosable?: boolean;
  sheetStyle?: ViewStyle;
  children: React.ReactNode;
};

/**
 * In-screen bottom sheet — no translateY (Android was stuck ~10% open until retouch).
 */
export function PosBottomSheet({
  visible,
  onClose,
  onDismissed,
  scrimClosable = true,
  sheetStyle,
  children,
}: Props) {
  const [mounted, setMounted] = useState(visible);
  const scrimOpacity = useSharedValue(visible ? 1 : 0);
  const onCloseRef = useRef(onClose);
  const onDismissedRef = useRef(onDismissed);
  onCloseRef.current = onClose;
  onDismissedRef.current = onDismissed;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      scrimOpacity.value = withTiming(1, { duration: FADE_MS });
      return;
    }
    if (!mounted) return;
    scrimOpacity.value = withTiming(0, { duration: FADE_MS });
    const id = setTimeout(() => {
      setMounted(false);
      onDismissedRef.current?.();
    }, FADE_MS + 30);
    return () => clearTimeout(id);
  }, [visible, mounted, scrimOpacity]);

  const scrimAnim = useAnimatedStyle(() => ({
    opacity: scrimOpacity.value,
  }));

  if (!mounted) return null;

  return (
    <View style={styles.root} pointerEvents={visible ? 'auto' : 'box-none'} collapsable={false}>
      <Animated.View style={[styles.scrim, scrimAnim]} pointerEvents={visible ? 'auto' : 'none'}>
        <Pressable
          style={StyleSheet.absoluteFillObject}
          onPress={scrimClosable ? () => onCloseRef.current() : undefined}
          accessibilityLabel="Close"
        />
      </Animated.View>
      <View
        style={[styles.sheet, sheetStyle]}
        pointerEvents={visible ? 'auto' : 'none'}
        collapsable={false}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 200,
    elevation: 200,
    justifyContent: 'flex-end',
  },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(4,10,6,.55)' },
  sheet: {
    width: '100%',
    backgroundColor: '#fff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '92%',
  },
});
