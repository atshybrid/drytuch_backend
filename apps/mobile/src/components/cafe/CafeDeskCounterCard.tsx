import React from 'react';
import { Pressable, View } from 'react-native';
import { Card, Icon, Text } from 'react-native-paper';
import { formatInr } from '../../lib/format';
import { counterStatusMeta } from '../../lib/cafe-counter-status';

type Shift = {
  openingCash: number;
  cashSales: number;
  cashExpenses: number;
  expectedInDrawer: number;
};

type Props = {
  status: string;
  shift: Shift;
  billCount?: number;
  shiftSales?: number;
  ledgerReady: boolean;
  syncFailed?: boolean;
  carryover?: boolean;
  shiftBusinessDate?: string;
  onManageShift: (intent?: 'open' | 'close' | 'manage') => void;
};

/** Slim desk row — full settlement lives on Counter shift screen. */
export function CafeDeskCounterCard({
  status,
  shift,
  billCount = 0,
  shiftSales = 0,
  ledgerReady,
  syncFailed,
  carryover,
  shiftBusinessDate,
  onManageShift,
}: Props) {
  const isOpen = status === 'OPEN';
  const meta = counterStatusMeta(status);

  let subtitle = meta.hint;
  if (syncFailed) {
    subtitle = 'Sync failed — pull to refresh';
  } else if (!ledgerReady) {
    subtitle = 'Treasury not ready — check API';
  } else if (carryover && shiftBusinessDate) {
    subtitle = `Settlement required (${shiftBusinessDate}) — tap to close shift`;
  } else if (isOpen) {
    subtitle =
      billCount > 0 || shiftSales > 0
        ? `${billCount} bills · ${formatInr(shiftSales)} · drawer ${formatInr(shift.expectedInDrawer)}`
        : `Drawer ${formatInr(shift.expectedInDrawer)} expected`;
  } else if (status === 'CLOSED_PENDING') {
    subtitle = 'Awaiting manager approval';
  }

  return (
    <Pressable onPress={() => onManageShift('manage')} accessibilityRole="button">
      <Card
        mode="outlined"
        style={{
          marginBottom: 10,
          borderRadius: 12,
          borderColor: syncFailed || !ledgerReady ? '#fecaca' : '#e2e8f0',
        }}
      >
        <Card.Content style={{ paddingVertical: 10, paddingHorizontal: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                backgroundColor: meta.bg,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon source="cash-register" size={22} color={meta.color} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="titleSmall" style={{ fontWeight: '800' }} numberOfLines={1}>
                Counter shift
              </Text>
              <Text
                variant="bodySmall"
                style={{ marginTop: 2, opacity: 0.72 }}
                numberOfLines={2}
              >
                {subtitle}
              </Text>
            </View>
            <View
              style={{
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 16,
                backgroundColor: meta.bg,
              }}
            >
              <Text style={{ fontWeight: '800', fontSize: 11, color: meta.color }}>{meta.short}</Text>
            </View>
            <Icon source="chevron-right" size={22} color="#94a3b8" />
          </View>
        </Card.Content>
      </Card>
    </Pressable>
  );
}
