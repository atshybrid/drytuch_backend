import React, { useEffect } from 'react';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { MfgIcon, type MfgIconName } from '../../components/mfg-icons';
import { MaterialIcon } from '../../components/material-icon';

type IconProps = { size?: number; color?: string };

export function navIcon(name: MfgIconName) {
  return function NavIcon({ size = 22, color = '#8FB09B' }: IconProps) {
    return <MfgIcon name={name} size={size} color={color} />;
  };
}

export const NavHomeIcon = navIcon('home');
export const NavReceiptIcon = navIcon('receipt');
export const NavChartIcon = navIcon('chart');
export const NavPersonIcon = navIcon('person');
export const NavMoreIcon = navIcon('more');
export const NavWalletIcon = navIcon('wallet');
export const NavCubeIcon = navIcon('cube');
export const NavInboxIcon = navIcon('inbox');
export const NavBuildingIcon = navIcon('business');
export const NavTruckIcon = navIcon('truck');
export const NavPlusIcon = navIcon('add');

/** Raised centre action — receipt / POS with a soft idle pulse. */
/** Raised centre — Gumasta AI (owner desk). */
export function NavCenterAiIcon({ size = 30, color = '#FFFFFF' }: IconProps) {
  const sc = useSharedValue(1);
  useEffect(() => {
    sc.value = withRepeat(
      withSequence(withTiming(1.1, { duration: 1100 }), withTiming(1, { duration: 1100 })),
      -1,
    );
  }, [sc]);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: sc.value }] }));
  return (
    <Animated.View style={a}>
      <MaterialIcon name="robot-happy-outline" size={size} color={color} />
    </Animated.View>
  );
}

export function NavCenterSaleIcon({ size = 28, color = '#3B2705' }: IconProps) {
  const sc = useSharedValue(1);
  useEffect(() => {
    sc.value = withRepeat(
      withSequence(withTiming(1.08, { duration: 900 }), withTiming(1, { duration: 900 })),
      -1,
    );
  }, [sc]);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: sc.value }] }));
  return (
    <Animated.View style={a}>
      <MfgIcon name="receipt" size={size} color={color} />
    </Animated.View>
  );
}
