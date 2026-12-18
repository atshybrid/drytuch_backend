import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, LinearTransition, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import * as Haptics from '../../pos/pos-haptics';
import { Plus } from '../biller-icons';
import { T } from '../ui';

export interface DockTab { key: string; label: string; Icon: any }
export interface DockAction { key: string; label: string; Icon: any }

/** Bottom pill dock (active tab stretches with label) + FAB speed-dial. Sits absolute at bottom of the screen. */
export function HiveDock({ tabs, active, onChange, actions, onAction, bottom = 14 }:
  { tabs: DockTab[]; active: string; onChange: (k: string) => void; actions: DockAction[]; onAction: (k: string) => void; bottom?: number }) {
  const [open, setOpen] = useState(false);
  const r = useSharedValue(0);
  const toggle = (v: boolean) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setOpen(v); r.value = withSpring(v ? 135 : 0, { damping: 12, stiffness: 180 }); };
  const rot = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return (
    <>
      {open && <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(5,10,7,0.45)', zIndex: 8 }]} onPress={() => toggle(false)} />}
      {open && (
        <View style={[s.sd, { bottom: bottom + 76 }]} pointerEvents="box-none">
          {actions.map(({ key, label, Icon }, i) => (
            <Animated.View key={key} entering={FadeInDown.delay(i * 50).springify()} exiting={FadeOutDown}>
              <Pressable style={s.act} onPress={() => { toggle(false); onAction(key); }}>
                <View style={s.aic}><Icon size={16} color={T.honeyInk} /></View><Text style={s.at}>{label}</Text>
              </Pressable>
            </Animated.View>
          ))}
        </View>
      )}
      <View style={[s.wrap, { bottom }]} pointerEvents="box-none">
        <View style={s.dock}>
          {tabs.map(({ key, label, Icon }) => {
            const on = key === active;
            return (
              <Pressable key={key} onPress={() => { Haptics.selectionAsync(); onChange(key); }}>
                <Animated.View layout={LinearTransition.springify().damping(15)} style={[s.tab, on && s.tabOn]}>
                  <Icon size={22} color={on ? T.honeyInk : '#8FB09B'} />
                  {on && <Animated.Text entering={FadeInDown.duration(200)} style={s.tl}>{label}</Animated.Text>}
                </Animated.View>
              </Pressable>
            );
          })}
        </View>
        <Pressable onPress={() => toggle(!open)}><Animated.View style={[s.fab, rot]}><Plus size={30} color={T.honeyInk} /></Animated.View></Pressable>
      </View>
    </>
  );
}
const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', gap: 10, alignItems: 'center', zIndex: 10 },
  dock: { flex: 1, height: 64, borderRadius: 32, backgroundColor: T.dock, flexDirection: 'row', alignItems: 'center', padding: 6, gap: 2, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 10 },
  tab: { height: 52, minWidth: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 14 },
  tabOn: { backgroundColor: T.honey }, tl: { color: T.honeyInk, fontWeight: '700', fontSize: 14.5 },
  fab: { width: 64, height: 64, borderRadius: 32, backgroundColor: T.honey, alignItems: 'center', justifyContent: 'center', shadowColor: T.honey, shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  sd: { position: 'absolute', right: 12, gap: 8, alignItems: 'flex-end', zIndex: 9 },
  act: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: T.surface, borderRadius: 999, paddingVertical: 8, paddingLeft: 8, paddingRight: 14, borderWidth: 1, borderColor: T.line },
  aic: { width: 32, height: 32, borderRadius: 16, backgroundColor: T.honey, alignItems: 'center', justifyContent: 'center' }, at: { fontWeight: '700', fontSize: 13.5, color: T.ink },
});
