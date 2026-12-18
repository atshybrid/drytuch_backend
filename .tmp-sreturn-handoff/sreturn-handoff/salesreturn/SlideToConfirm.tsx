import React, { useState } from 'react';
import { LayoutChangeEvent, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { ChevronRight } from 'lucide-react-native';
import { B } from './theme';

/** 60px pill, 50px handle. Release past 85% = confirm (haptic). Disabled = 45% opacity, no gesture. Same component can be reused for Close counter. */
export function SlideToConfirm({ label, disabled, onConfirm }: { label: string; disabled?: boolean; onConfirm: () => void }) {
  const [w, setW] = useState(0); const x = useSharedValue(0); const max = Math.max(0, w - 60);
  const done = () => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); onConfirm(); };
  const pan = Gesture.Pan().enabled(!disabled)
    .onUpdate(e => { x.value = Math.max(0, Math.min(max, e.translationX)); })
    .onEnd(() => { if (x.value > max * 0.85) { x.value = withSpring(max); runOnJS(done)(); } else x.value = withSpring(0); });
  const handle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const fill = useAnimatedStyle(() => ({ width: x.value + 55 }));
  return (
    <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} accessibilityRole="adjustable" accessibilityLabel={label}
      accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => !disabled && onConfirm()}
      style={{ height: 60, borderRadius: 30, backgroundColor: B.greenSoft, overflow: 'hidden', justifyContent: 'center', opacity: disabled ? 0.45 : 1 }}>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: B.green, opacity: 0.22 }, fill]} />
      <Text style={{ textAlign: 'center', fontWeight: '800', color: B.green, paddingLeft: 40 }}>{label}</Text>
      <GestureDetector gesture={pan}>
        <Animated.View style={[{ position: 'absolute', left: 5, top: 5, width: 50, height: 50, borderRadius: 25, backgroundColor: B.green, alignItems: 'center', justifyContent: 'center' }, handle]}><ChevronRight size={22} color={B.onGreen} /></Animated.View>
      </GestureDetector>
    </View>);
}
