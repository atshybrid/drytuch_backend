import React from 'react';
import { Pressable, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import type { PendingTokenRow } from '../CafePendingTokensList';
import { pickupPhaseColor } from '../../../lib/cafe-token-phase';

type Props = {
  tokens: PendingTokenRow[];
  onPress: () => void;
};

export function CafeCounterLiveTokensCard({ tokens, onPress }: Props) {
  const theme = useTheme();
  const ready = tokens.filter((t) => t.pickupPhase === 'READY').length;
  const partial = tokens.filter((t) => t.pickupPhase === 'PARTIAL_READY').length;
  const preview = tokens.slice(0, 3);

  return (
    <Pressable
      onPress={onPress}
      style={{
        flex: 1,
        minHeight: 88,
        padding: 12,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: theme.colors.outlineVariant,
        backgroundColor: '#fff7ed',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon source="ticket" size={22} color="#c2410c" />
          <Text style={{ fontSize: 11, fontWeight: '800', color: theme.colors.onSurfaceVariant }}>TOKENS</Text>
        </View>
        <Icon source="chevron-up" size={20} color={theme.colors.onSurfaceVariant} />
      </View>
      <Text style={{ fontSize: 26, fontWeight: '900', marginTop: 4, color: '#9a3412' }}>{tokens.length}</Text>
      <Text style={{ fontSize: 10, fontWeight: '600', color: theme.colors.onSurfaceVariant, marginBottom: 8 }}>
        Tap for queue · {ready} ready{partial > 0 ? ` · ${partial} partial` : ''}
      </Text>
      {preview.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {preview.map((t) => {
            const phase = t.pickupPhase ?? 'KITCHEN';
            const color = pickupPhaseColor(phase);
            return (
              <View
                key={t.id}
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 8,
                  backgroundColor: `${color}20`,
                }}
              >
                <Text style={{ fontSize: 10, fontWeight: '800', color }}>{t.token}</Text>
              </View>
            );
          })}
          {tokens.length > preview.length ? (
            <Text style={{ fontSize: 10, fontWeight: '700', opacity: 0.5, alignSelf: 'center' }}>
              +{tokens.length - preview.length}
            </Text>
          ) : null}
        </View>
      ) : (
        <Text style={{ fontSize: 11, opacity: 0.55 }}>No open tokens</Text>
      )}
    </Pressable>
  );
}
