import React from 'react';
import { Pressable, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { formatPassDateShort } from '../../../lib/pass-card-format';
import {
  customerInitials,
  formatPassDisplayId,
  type CafePassRow,
  type PassUiStatus,
} from '../../../lib/cafe-pass-types';
import { PassStatusBadge } from './PassStatusBadge';

export type PassCardProps = {
  customer: string;
  mobile: string;
  plan: string;
  startDate: string;
  endDate: string;
  daysLeft: number;
  daysTotal: number;
  daysUsed: number;
  status: PassUiStatus;
  passId: string;
  qrAvailable?: boolean;
  onPress?: () => void;
  variant?: 'list' | 'compact';
};

export function PassCard({
  customer,
  mobile,
  plan,
  startDate,
  endDate,
  daysLeft,
  daysTotal,
  daysUsed,
  status,
  passId,
  qrAvailable = true,
  onPress,
  variant = 'list',
}: PassCardProps) {
  const theme = useTheme();
  const progress = daysTotal > 0 ? daysUsed / daysTotal : 0;
  const dimmed = status === 'EXPIRED' || status === 'INACTIVE';

  const content = (
    <View
      style={{
        marginHorizontal: variant === 'list' ? 16 : 0,
        marginBottom: 10,
        padding: 14,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: theme.colors.outlineVariant,
        backgroundColor: theme.colors.surface,
        opacity: dimmed ? 0.92 : 1,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: '#ffedd5',
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: 12,
          }}
        >
          <Text style={{ fontWeight: '900', color: '#9a3412', fontSize: 14 }}>{customerInitials(customer)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '800', flex: 1, color: theme.colors.onSurface }}>
              {customer}
            </Text>
            <PassStatusBadge status={status} daysLeft={daysLeft} compact />
          </View>
          <Text style={{ fontSize: 13, marginTop: 2, color: theme.colors.onSurfaceVariant }}>{mobile}</Text>
          <Text style={{ fontSize: 13, marginTop: 8, fontWeight: '600', color: theme.colors.onSurface }}>{plan}</Text>
          <Text style={{ fontSize: 12, marginTop: 4, color: theme.colors.onSurfaceVariant }}>
            {formatPassDateShort(startDate)} → {formatPassDateShort(endDate)}
          </Text>
        </View>
        {onPress ? <Icon source="chevron-right" size={22} color={theme.colors.onSurfaceVariant} /> : null}
      </View>

      <View style={{ marginTop: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
          <Text style={{ fontSize: 11, fontWeight: '700', color: theme.colors.onSurfaceVariant }}>Days remaining</Text>
          <Text style={{ fontSize: 13, fontWeight: '800', color: theme.colors.onSurface }}>
            {Math.max(0, daysLeft)} / {daysTotal}
          </Text>
        </View>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.colors.surfaceVariant, overflow: 'hidden' }}>
          <View
            style={{
              height: 6,
              width: `${Math.min(100, Math.round(progress * 100))}%`,
              backgroundColor: status === 'EXPIRED' ? '#94a3b8' : '#9a3412',
              borderRadius: 3,
            }}
          />
        </View>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10, justifyContent: 'space-between' }}>
        <Text style={{ fontSize: 11, color: theme.colors.onSurfaceVariant }}>
          Pass ID {formatPassDisplayId(passId)}
        </Text>
        {qrAvailable ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icon source="qrcode" size={14} color={theme.colors.onSurfaceVariant} />
            <Text style={{ fontSize: 11, color: theme.colors.onSurfaceVariant }}>QR</Text>
          </View>
        ) : null}
      </View>
    </View>
  );

  if (onPress) {
    return <Pressable onPress={onPress}>{content}</Pressable>;
  }
  return content;
}

export function PassCardFromRow({ row, onPress }: { row: CafePassRow; onPress?: () => void }) {
  return (
    <PassCard
      customer={row.customerName}
      mobile={row.mobile}
      plan={row.planName}
      startDate={row.validFrom}
      endDate={row.validTo}
      daysLeft={row.daysLeft}
      daysTotal={row.totalDays}
      daysUsed={row.daysUsed}
      status={row.status}
      passId={row.id}
      onPress={onPress}
    />
  );
}
