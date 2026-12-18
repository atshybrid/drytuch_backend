import React, { useEffect } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path, Text as SvgText } from 'react-native-svg';
import { MfgIcon } from '../../components/mfg-icons';
import { B } from './biller-nav-theme';

export type HoneyFabVariant = 'sale' | 'people';

export function HoneyFab({
  onPress,
  accessibilityLabel = 'New bill',
  variant = 'sale',
}: {
  onPress: () => void;
  accessibilityLabel?: string;
  variant?: HoneyFabVariant;
}) {
  const t = useSharedValue(0);
  useEffect(() => {
    let on = true;
    AccessibilityInfo.isReduceMotionEnabled().then((r) => {
      if (on && !r) {
        t.value = withRepeat(withTiming(1, { duration: 2600, easing: Easing.linear }), -1, false);
      }
    });
    return () => {
      on = false;
      cancelAnimation(t);
    };
  }, [t]);

  const ring = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 1], [0.5, 0]),
    transform: [{ scale: interpolate(t.value, [0, 1], [0.9, 1.35]) }],
  }));
  const hex = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + 0.07 * Math.sin(t.value * Math.PI) }],
  }));
  const drop = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.15, 0.7, 1], [0, 1, 1, 0]),
    transform: [
      { translateY: interpolate(t.value, [0, 0.15, 0.7, 1], [-3, 0, 17, 20]) },
      { scale: interpolate(t.value, [0, 0.15, 1], [0.4, 1, 0.6]) },
    ],
  }));

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={{ width: 58, height: 58, marginTop: -26 }}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: -5,
            left: -5,
            right: -5,
            bottom: -5,
            borderRadius: 99,
            borderWidth: 2,
            borderColor: B.green,
          },
          ring,
        ]}
      />
      <View
        style={{
          flex: 1,
          borderRadius: 99,
          backgroundColor: B.green,
          borderWidth: 5,
          borderColor: B.bg,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: '#11261A',
          shadowOpacity: 0.2,
          shadowRadius: 9,
          shadowOffset: { width: 0, height: 6 },
          elevation: 6,
        }}
      >
        <Animated.View style={hex}>
          {variant === 'people' ? (
            <MfgIcon name="person" size={26} color={B.onGreen} />
          ) : (
            <Svg width={30} height={30} viewBox="0 0 24 24">
              <Path
                d="M12 2.5l8.2 4.7v9.6L12 21.5l-8.2-4.7V7.2z"
                fill="none"
                stroke={B.onGreen}
                strokeWidth={1.8}
                strokeLinejoin="round"
              />
              <SvgText x={12} y={15.6} textAnchor="middle" fontSize={10.5} fontWeight="800" fill={B.onGreen}>
                ₹
              </SvgText>
            </Svg>
          )}
        </Animated.View>
        {variant === 'sale' ? (
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 6 }, drop]}>
            <Svg width={30} height={30} viewBox="0 0 24 24" style={{ marginTop: -4 }}>
              <Path d="M12 1c1.4 2 2 3 2 4a2 2 0 01-4 0c0-1 .6-2 2-4z" fill="#F2B544" />
            </Svg>
          </Animated.View>
        ) : null}
      </View>
    </Pressable>
  );
}
