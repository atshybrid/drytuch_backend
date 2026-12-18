import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { MfgIcon } from '../../components/mfg-icons';
import { M, tabular } from './theme';
import { ROW_ICON } from './icons';
import type { Attention, MoreData, MoreGroup, RowId } from './types';

export function Hero({ d, onProfile }: { d: MoreData; onProfile: () => void }) {
  const ini = d.user.name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const stats: [string, string][] = [
    ['Present', d.today.present],
    ['Bills today', String(d.today.billsToday)],
    ['Cash in', `₹${d.today.cashIn.toLocaleString('en-IN')}`],
  ];
  return (
    <Animated.View entering={FadeInDown.duration(350)}>
      <LinearGradient
        colors={[M.greenDark, '#2A5A3A']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: 26, padding: 18, marginBottom: 12 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View
            style={{
              width: 58,
              height: 58,
              borderRadius: 19,
              backgroundColor: 'rgba(255,255,255,.16)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,.25)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800' }}>{ini}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#fff', fontSize: 19, fontWeight: '800' }}>{d.user.name}</Text>
            <Text style={{ color: 'rgba(255,255,255,.82)', fontSize: 13, marginTop: 2 }}>{d.user.role}</Text>
            <Text style={{ color: 'rgba(255,255,255,.82)', fontSize: 13 }}>
              {d.user.branchLabel}
              {d.user.city ? ` · ${d.user.city}` : ''}
            </Text>
          </View>
        </View>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: 12,
          }}
        >
          {d.user.onDutySince ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: 'rgba(255,255,255,.14)',
                borderRadius: 99,
                paddingHorizontal: 10,
                paddingVertical: 4,
              }}
            >
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#7FE0A6' }} />
              <Text style={{ color: '#fff', fontSize: 11.5, fontWeight: '700' }}>
                On duty since {d.user.onDutySince}
              </Text>
            </View>
          ) : (
            <View />
          )}
          <Pressable
            onPress={onProfile}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              backgroundColor: '#fff',
              borderRadius: 99,
              paddingHorizontal: 12,
              paddingVertical: 6,
            }}
          >
            <Text style={{ color: M.greenDark, fontWeight: '700', fontSize: 12.5 }}>View profile</Text>
            <MfgIcon name="chevron-right" size={14} color={M.greenDark} />
          </Pressable>
        </View>
        <View
          style={{
            flexDirection: 'row',
            marginTop: 16,
            paddingTop: 12,
            borderTopWidth: 1,
            borderTopColor: 'rgba(255,255,255,.16)',
          }}
        >
          {stats.map(([l, v], i) => (
            <View
              key={l}
              style={{
                flex: 1,
                paddingLeft: i ? 14 : 0,
                borderLeftWidth: i ? 1 : 0,
                borderLeftColor: 'rgba(255,255,255,.16)',
              }}
            >
              <Text style={{ color: 'rgba(255,255,255,.7)', fontSize: 11, fontWeight: '600' }}>{l}</Text>
              <Text style={[{ color: '#fff', fontSize: 19, fontWeight: '800' }, tabular]}>{v}</Text>
            </View>
          ))}
        </View>
      </LinearGradient>
    </Animated.View>
  );
}

export function AttentionChips({
  items,
  onPress,
}: {
  items: Attention[];
  onPress: (a: Attention) => void;
}) {
  if (!items.length) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -18, flexGrow: 0, marginBottom: 4 }}
      contentContainerStyle={{ paddingHorizontal: 18, gap: 8 }}
    >
      {items.map((a) => (
        <Pressable
          key={a.id}
          onPress={() => onPress(a)}
          style={{
            height: 36,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 7,
            paddingHorizontal: 13,
            borderRadius: 99,
            backgroundColor: M.amberSoft,
          }}
        >
          <View
            style={{
              minWidth: 20,
              height: 20,
              borderRadius: 10,
              backgroundColor: M.amber,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: 5,
            }}
          >
            <Text style={[{ color: '#fff', fontSize: 11.5, fontWeight: '800' }, tabular]}>{a.count}</Text>
          </View>
          <Text style={{ color: M.amber, fontWeight: '700', fontSize: 13 }}>{a.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function Group({
  g,
  onPress,
  i,
}: {
  g: MoreGroup;
  onPress: (id: RowId) => void;
  i: number;
}) {
  return (
    <View>
      <Text
        style={{
          fontSize: 12,
          fontWeight: '800',
          letterSpacing: 1.4,
          color: M.muted,
          marginTop: 20,
          marginBottom: 8,
          marginLeft: 4,
        }}
      >
        {g.title.toUpperCase()}
      </Text>
      <Animated.View
        entering={FadeInDown.delay(i * 50).duration(350)}
        style={{
          backgroundColor: M.surface,
          borderRadius: 22,
          borderWidth: 1,
          borderColor: M.line,
          overflow: 'hidden',
        }}
      >
        {g.rows.map((r, j) => (
          <Pressable
            key={r.id}
            onPress={() => onPress(r.id)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 13,
              padding: 13,
              paddingHorizontal: 14,
              borderTopWidth: j ? 1 : 0,
              borderTopColor: M.line,
            }}
          >
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 13,
                backgroundColor: M.greenSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <MfgIcon name={ROW_ICON[r.id]} size={20} color={M.green} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15.5, fontWeight: '700', color: M.ink }}>{r.title}</Text>
              <Text numberOfLines={1} style={[{ fontSize: 13, color: M.muted, marginTop: 1 }, tabular]}>
                {r.subtitle}
              </Text>
            </View>
            {r.badge === 'dot' ? (
              <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: M.amber }} />
            ) : r.badge && r.badge > 0 ? (
              <View
                style={{
                  minWidth: 24,
                  height: 24,
                  borderRadius: 12,
                  backgroundColor: M.amberSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 7,
                }}
              >
                <Text style={[{ fontSize: 12, fontWeight: '800', color: M.amber }, tabular]}>{r.badge}</Text>
              </View>
            ) : null}
            <MfgIcon name="chevron-right" size={18} color={M.muted} />
          </Pressable>
        ))}
      </Animated.View>
    </View>
  );
}
