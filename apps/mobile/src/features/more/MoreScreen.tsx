import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialIcon } from '../../components/material-icon';
import { M } from './theme';
import type { MoreData, RowId } from './types';
import { AttentionChips, Group, Hero } from './parts';
import { SignOutSheet } from './SignOutSheet';

type Props = {
  data: MoreData;
  onOpen: (id: RowId) => void;
  onSignOut: () => void;
};

/** Presentational body — wrap in `MoreTabScroll` from the tab screen. */
export function MoreScreen({ data, onOpen, onSignOut }: Props) {
  const [q, setQ] = useState('');
  const [out, setOut] = useState(false);
  const f = q.trim().toLowerCase();
  const groups = useMemo(
    () =>
      data.groups
        .map((g) => ({
          ...g,
          rows: g.rows.filter(
            (r) => !f || `${r.title} ${r.subtitle}`.toLowerCase().includes(f),
          ),
        }))
        .filter((g) => g.rows.length),
    [data, f],
  );

  return (
    <View style={{ backgroundColor: M.bg }}>
      <Text
        style={{
          fontSize: 32,
          fontWeight: '800',
          letterSpacing: -0.6,
          color: M.ink,
          marginBottom: 12,
          paddingHorizontal: 18,
        }}
      >
        More
      </Text>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 9,
          height: 46,
          borderRadius: 15,
          backgroundColor: M.surface,
          borderWidth: 1,
          borderColor: M.line,
          paddingHorizontal: 14,
          marginBottom: 14,
          marginHorizontal: 18,
        }}
      >
        <MaterialIcon name="magnify" size={20} color={M.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search screens"
          placeholderTextColor={M.muted}
          style={{ flex: 1, color: M.ink }}
          returnKeyType="search"
          onSubmitEditing={Keyboard.dismiss}
        />
      </View>
      {!f ? (
        <>
          <View style={{ paddingHorizontal: 18 }}>
            <Hero d={data} onProfile={() => onOpen('profile')} />
          </View>
          <AttentionChips items={data.attention} onPress={(a) => onOpen(a.target)} />
        </>
      ) : null}
      <View style={{ paddingHorizontal: 18 }}>
        {groups.map((g, i) => (
          <Group key={g.title} g={g} i={i} onPress={onOpen} />
        ))}
        {!groups.length ? (
          <View style={{ alignItems: 'center', padding: 36 }}>
            <Text style={{ fontWeight: '800', color: M.ink, fontSize: 16 }}>No screen found</Text>
            <Text style={{ color: M.muted }}>Try “leave”, “stock” or “salary”.</Text>
          </View>
        ) : null}
        {!f ? (
          <>
            <Pressable
              onPress={() => setOut(true)}
              style={{
                marginTop: 22,
                height: 52,
                borderRadius: 18,
                backgroundColor: M.redSoft,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              <MaterialIcon name="logout" size={20} color={M.red} />
              <Text style={{ color: M.red, fontWeight: '800', fontSize: 15.5 }}>Sign out</Text>
            </Pressable>
            <Text style={{ textAlign: 'center', color: M.muted, fontSize: 12, marginTop: 12, marginBottom: 8 }}>
              Vedic Hivery · branch desk · {data.appVersion}
            </Text>
          </>
        ) : null}
      </View>
      <SignOutSheet visible={out} onClose={() => setOut(false)} onConfirm={() => { setOut(false); onSignOut(); }} />
    </View>
  );
}

export function MoreLoading() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: M.bg, minHeight: 200 }}>
      <ActivityIndicator color={M.green} />
    </View>
  );
}
