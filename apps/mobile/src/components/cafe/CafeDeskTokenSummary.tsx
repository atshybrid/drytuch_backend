import React from 'react';
import { View } from 'react-native';
import { Button, Card, Text } from 'react-native-paper';
import type { PendingTokenRow } from './CafePendingTokensList';
import { pickupPhaseLabel, pickupPhaseColor } from '../../lib/cafe-token-phase';

type Props = {
  tokens: PendingTokenRow[];
  onViewAll: () => void;
};

export function CafeDeskTokenSummary({ tokens, onViewAll }: Props) {
  const ready = tokens.filter((t) => t.pickupPhase === 'READY').length;
  const partial = tokens.filter((t) => t.pickupPhase === 'PARTIAL_READY').length;
  const kitchen = tokens.filter(
    (t) =>
      t.pickupPhase === 'KITCHEN' ||
      t.pickupPhase === 'QUEUED' ||
      t.pickupPhase === 'BILLING',
  ).length;
  const preview = tokens
    .filter((t) => t.pickupPhase === 'READY' || t.pickupPhase === 'PARTIAL_READY')
    .slice(0, 2);

  return (
    <Card mode="outlined" style={{ marginBottom: 16, borderRadius: 14, borderColor: '#e2e8f0' }}>
      <Card.Content>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text variant="titleMedium" style={{ fontWeight: '800' }}>Live tokens</Text>
          <Text variant="labelLarge" style={{ fontWeight: '800', opacity: 0.5 }}>{tokens.length} open</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, marginBottom: 12 }}>
          <StatPill label="Complete" value={ready} color="#15803d" />
          <StatPill label="Partial" value={partial} color="#ca8a04" />
          <StatPill label="Kitchen" value={kitchen} color="#c2410c" />
        </View>
        {preview.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            {preview.map((t) => (
              <View
                key={t.id}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 10,
                  backgroundColor: `${pickupPhaseColor(t.pickupPhase ?? 'READY')}14`,
                }}
              >
                <Text variant="labelLarge" style={{ fontWeight: '800' }}>{t.token}</Text>
                <Text variant="labelSmall" style={{ opacity: 0.6 }}>
                  {pickupPhaseLabel(t.pickupPhase ?? 'READY')}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text variant="bodySmall" style={{ opacity: 0.5, marginBottom: 12 }}>
            {tokens.length ? 'No tokens ready to call yet' : 'No open tokens'}
          </Text>
        )}
        <Button mode="outlined" icon="format-list-bulleted" onPress={onViewAll}>
          All tokens ({tokens.length})
        </Button>
      </Card.Content>
    </Card>
  );
}

function StatPill({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View
      style={{
        flex: 1,
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderRadius: 10,
        backgroundColor: `${color}12`,
      }}
    >
      <Text variant="labelSmall" style={{ color, fontWeight: '700' }}>{label}</Text>
      <Text variant="titleLarge" style={{ fontWeight: '900', color }}>{value}</Text>
    </View>
  );
}
