/**
 * Shared POS cart bar — biller + manager Sales tab (Hivery POS).
 */
import React, { useCallback, useEffect } from 'react';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, ShoppingBasket } from '../../features/pos/pos-icons';
import { CountUp, Press, T } from '../../ui/pos-primitives';
import { usePos } from '../../features/pos/store';

export function PosCartBar({ onNext, hidden }: { onNext: () => void; hidden?: boolean }) {
  const { c } = usePos();
  const insets = useSafeAreaInsets();
  const y = useSharedValue(160);
  const pop = useSharedValue(1);

  const snapBarPosition = useCallback(
    (animated: boolean) => {
      const target = c.count > 0 ? 0 : 160;
      cancelAnimation(y);
      if (animated) {
        y.value = withSpring(target, { damping: 14, stiffness: 120 });
      } else {
        y.value = target;
      }
    },
    [c.count, y],
  );

  useFocusEffect(
    useCallback(() => {
      Keyboard.dismiss();
      snapBarPosition(false);
    }, [snapBarPosition]),
  );

  useEffect(() => {
    const hide = Keyboard.addListener('keyboardDidHide', () => snapBarPosition(false));
    return () => hide.remove();
  }, [snapBarPosition]);

  useEffect(() => {
    snapBarPosition(true);
  }, [c.count > 0, snapBarPosition]);
  useEffect(() => {
    if (c.count) pop.value = withSequence(withTiming(1.2, { duration: 100 }), withSpring(1, { damping: 7 }));
  }, [c.count, pop]);
  const bar = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const bk = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  return (
    <Animated.View
      style={[s.cart, { bottom: insets.bottom + 14 }, bar, hidden && s.cartHidden]}
      pointerEvents={c.count && !hidden ? 'auto' : 'none'}
      collapsable={false}
    >
      <Animated.View style={[s.basket, bk]}>
        <ShoppingBasket size={24} color={T.onDock} />
        <View style={s.cc}>
          <Text style={s.ccTx}>{c.count}</Text>
        </View>
      </Animated.View>
      <View style={{ flex: 1 }}>
        <Text style={s.itemsMeta}>
          {c.count} {c.count === 1 ? 'item' : 'items'}
        </Text>
        <CountUp to={c.sub} ms={450} style={s.total} prefix="₹" />
      </View>
      <Press onPress={onNext} style={s.go}>
        <Text style={s.goTx}>Continue</Text>
        <ArrowRight size={18} color={T.honeyInk} strokeWidth={2.6} />
      </Press>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  cart: {
    position: 'absolute',
    left: 12,
    right: 12,
    height: 68,
    borderRadius: 999,
    backgroundColor: T.dock,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
    paddingRight: 8,
    gap: 12,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    zIndex: 90,
    elevation: 90,
  },
  cartHidden: { opacity: 0 },
  basket: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cc: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: T.honey,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  ccTx: { color: T.honeyInk, fontSize: 11, fontWeight: '800' },
  itemsMeta: { color: T.onDockMuted, fontSize: 12, fontWeight: '600' },
  total: { color: T.onDock, fontSize: 20, fontWeight: '800' },
  go: {
    height: 52,
    borderRadius: 999,
    backgroundColor: T.honey,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  goTx: { color: T.honeyInk, fontSize: 15, fontWeight: '800' },
});
