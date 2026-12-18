import React from 'react';
import { Pressable, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { formatInr } from '../../../lib/format';
import type { CafePassPlanRow } from '../../../lib/cafe-pass-types';

export function PlanSelector({
  plans,
  selectedId,
  onSelect,
}: {
  plans: CafePassPlanRow[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ gap: 8 }}>
      {plans.map((p) => {
        const selected = p.id === selectedId;
        const subtitle = p.rulesSummary[0] ?? 'As per plan rules';
        return (
          <Pressable
            key={p.id}
            onPress={() => onSelect(p.id)}
            style={{
              padding: 14,
              borderRadius: 12,
              borderWidth: 2,
              borderColor: selected ? '#9a3412' : theme.colors.outlineVariant,
              backgroundColor: selected ? '#fff7ed' : theme.colors.surface,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '800', color: theme.colors.onSurface }}>{p.name}</Text>
                <Text style={{ fontSize: 12, marginTop: 4, color: theme.colors.onSurfaceVariant }} numberOfLines={2}>
                  {subtitle}
                </Text>
              </View>
              <Text style={{ fontSize: 15, fontWeight: '900', color: '#9a3412' }}>{formatInr(p.priceMonthly)}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
