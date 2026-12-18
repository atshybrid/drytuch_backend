import React from 'react';
import { View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { formatPassDateShort } from '../../../lib/pass-card-format';

export type PassRedemptionRow = {
  id: string;
  date: string;
  tokenNo?: string | null;
  itemsLabel?: string;
};

export function PassUsageTimeline({ rows }: { rows: PassRedemptionRow[] }) {
  const theme = useTheme();
  if (rows.length === 0) {
    return (
      <Text style={{ paddingHorizontal: 16, paddingVertical: 12, color: theme.colors.onSurfaceVariant }}>
        No redemptions recorded yet.
      </Text>
    );
  }
  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
      {rows.map((r) => (
        <View
          key={r.id}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: 12,
            borderBottomWidth: 1,
            borderBottomColor: theme.colors.outlineVariant,
            gap: 12,
          }}
        >
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: 16,
              backgroundColor: '#dcfce7',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon source="check" size={18} color="#15803d" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '800', fontSize: 14 }}>{formatPassDateShort(r.date)}</Text>
            <Text style={{ fontSize: 13, marginTop: 2, color: theme.colors.onSurfaceVariant }}>
              {r.itemsLabel ?? 'Pass meal'}
            </Text>
            {r.tokenNo ? (
              <Text style={{ fontSize: 11, marginTop: 2, color: theme.colors.onSurfaceVariant }}>
                Bill / token #{r.tokenNo}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}
