import React from 'react';
import { View } from 'react-native';
import { Text } from 'react-native-paper';
import type { PassUiStatus } from '../../../lib/cafe-pass-types';

const META: Record<
  PassUiStatus,
  { label: string; color: string; bg: string }
> = {
  ACTIVE: { label: 'Active', color: '#15803d', bg: '#dcfce7' },
  EXPIRING: { label: 'Expiring', color: '#c2410c', bg: '#ffedd5' },
  EXPIRED: { label: 'Expired', color: '#b91c1c', bg: '#fee2e2' },
  UPCOMING: { label: 'Upcoming', color: '#0369a1', bg: '#e0f2fe' },
  INACTIVE: { label: 'Inactive', color: '#64748b', bg: '#f1f5f9' },
};

export function PassStatusBadge({
  status,
  daysLeft,
  compact,
}: {
  status: PassUiStatus;
  daysLeft?: number;
  compact?: boolean;
}) {
  const meta = META[status];
  let label = meta.label;
  if (status === 'EXPIRING' && daysLeft != null && daysLeft >= 0) {
    label = daysLeft === 0 ? 'Ends today' : `Expiring in ${daysLeft}d`;
  }
  return (
    <View
      style={{
        paddingHorizontal: compact ? 8 : 10,
        paddingVertical: compact ? 3 : 4,
        borderRadius: 6,
        backgroundColor: meta.bg,
      }}
    >
      <Text style={{ fontSize: compact ? 10 : 11, fontWeight: '800', color: meta.color }}>{label}</Text>
    </View>
  );
}
