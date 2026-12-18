import React from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { Button, Icon, Modal, Portal, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PendingTokenRow } from '../CafePendingTokensList';
import { cafeOrderItemsSummary } from '../../../lib/cafe-order-status';
import {
  kitchenPhaseColor,
  kitchenPhaseLabel,
  pickupPhaseColor,
  pickupPhaseLabel,
} from '../../../lib/cafe-token-phase';
import { formatTokenTimingLine } from '../../../lib/cafe-token-timing';
import { resolvePublicUrl } from '../../../lib/media-url';
import { callTokenAtCounter } from '../../../hooks/use-cafe-order-alerts';
import { orderSourceLabel } from './DashboardUi';

type Props = {
  visible: boolean;
  tokens: PendingTokenRow[];
  selected: PendingTokenRow | null;
  canManage?: boolean;
  onClose: () => void;
  onSelect: (row: PendingTokenRow | null) => void;
  onServed?: (orderId: string) => Promise<void>;
};

function tokenLabel(token: string) {
  const trimmed = token.trim();
  const short = trimmed.replace(/^T-?/i, '') || trimmed || '—';
  return /^T/i.test(trimmed) ? trimmed : trimmed ? `T-${short}` : 'Token';
}

export function CafeCounterTokenSheet({
  visible,
  tokens,
  selected,
  canManage,
  onClose,
  onSelect,
  onServed,
}: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const row = selected;

  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onClose}
        contentContainerStyle={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          margin: 0,
          borderTopLeftRadius: 22,
          borderTopRightRadius: 22,
          backgroundColor: theme.colors.surface,
          maxHeight: '92%',
          paddingBottom: insets.bottom + 8,
        }}
      >
        <View
          style={{
            paddingHorizontal: 18,
            paddingTop: 14,
            paddingBottom: 12,
            borderBottomWidth: 1,
            borderBottomColor: theme.colors.outlineVariant,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <View style={{ flex: 1 }}>
            <Text variant="titleLarge" style={{ fontWeight: '900' }}>
              {row ? tokenLabel(row.token) : 'Token queue'}
            </Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 2 }}>
              {row ? orderSourceLabel(row.orderType, row.tableNo) : `${tokens.length} waiting · tap a token`}
            </Text>
          </View>
          <Pressable onPress={onClose} hitSlop={12}>
            <Icon source="close" size={24} />
          </Pressable>
        </View>

        <ScrollView
          style={{ maxHeight: '100%' }}
          contentContainerStyle={{ padding: 16, paddingBottom: 24 }}
          keyboardShouldPersistTaps="handled"
        >
          {row ? (
            <TokenDetailBody row={row} canManage={canManage} onServed={onServed} onBack={() => onSelect(null)} />
          ) : (
            tokens.map((t) => {
              const pPhase = t.pickupPhase ?? 'KITCHEN';
              const isReady = pPhase === 'READY' || pPhase === 'PARTIAL_READY';
              const statusColor = isReady ? pickupPhaseColor(pPhase) : kitchenPhaseColor(t.kitchenPhase ?? 'NEW');
              const statusLabel = isReady
                ? pickupPhaseLabel(pPhase)
                : kitchenPhaseLabel(t.kitchenPhase ?? 'NEW');
              return (
                <Pressable
                  key={t.id}
                  onPress={() => onSelect(t)}
                  style={{
                    marginBottom: 10,
                    padding: 14,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: theme.colors.outlineVariant,
                    backgroundColor: theme.colors.surface,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: 20, fontWeight: '900' }}>{tokenLabel(t.token)}</Text>
                    <View
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 8,
                        backgroundColor: `${statusColor}18`,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '800', color: statusColor }}>{statusLabel}</Text>
                    </View>
                  </View>
                  <Text style={{ marginTop: 6, fontSize: 13, opacity: 0.7 }} numberOfLines={2}>
                    {cafeOrderItemsSummary(t.lines)}
                  </Text>
                  <Text style={{ marginTop: 6, fontSize: 11, opacity: 0.5, fontWeight: '600' }}>
                    {formatTokenTimingLine(t, Date.now())}
                  </Text>
                </Pressable>
              );
            })
          )}
        </ScrollView>
      </Modal>
    </Portal>
  );
}

function TokenDetailBody({
  row,
  canManage,
  onServed,
  onBack,
}: {
  row: PendingTokenRow;
  canManage?: boolean;
  onServed?: (orderId: string) => Promise<void>;
  onBack: () => void;
}) {
  const theme = useTheme();
  const pPhase = row.pickupPhase ?? 'KITCHEN';
  const isReady = pPhase === 'READY' || pPhase === 'PARTIAL_READY';
  const statusColor = isReady ? pickupPhaseColor(pPhase) : kitchenPhaseColor(row.kitchenPhase ?? 'NEW');
  const statusLabel = isReady ? pickupPhaseLabel(pPhase) : kitchenPhaseLabel(row.kitchenPhase ?? 'NEW');

  return (
    <View>
      <Button mode="text" icon="chevron-left" onPress={onBack} style={{ alignSelf: 'flex-start', marginBottom: 8 }}>
        All tokens
      </Button>
      <View
        style={{
          padding: 14,
          borderRadius: 14,
          backgroundColor: '#fafaf9',
          borderWidth: 1,
          borderColor: '#e7e5e4',
          marginBottom: 12,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontSize: 12, fontWeight: '800', color: '#78716c' }}>STATUS</Text>
          <Text style={{ fontSize: 12, fontWeight: '800', color: statusColor }}>{statusLabel}</Text>
        </View>
        {row.customerName ? (
          <Text style={{ marginTop: 8, fontWeight: '700' }}>{row.customerName}</Text>
        ) : null}
        <Text style={{ marginTop: 6, fontSize: 12, opacity: 0.65 }}>{formatTokenTimingLine(row, Date.now())}</Text>
      </View>

      <Text style={{ fontSize: 12, fontWeight: '800', color: '#78716c', marginBottom: 8 }}>ITEMS</Text>
      {row.lines.map((line, i) => {
        const uri = line.imageUrl ? resolvePublicUrl(line.imageUrl) : undefined;
        return (
          <View
            key={`${line.itemName}-${i}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 }}
          >
            {uri ? (
              <Image source={{ uri }} style={{ width: 44, height: 44, borderRadius: 10 }} />
            ) : (
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 10,
                  backgroundColor: '#ffedd5',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon source="food" size={22} color="#c2410c" />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '800' }}>{line.itemName ?? 'Item'}</Text>
              <Text style={{ fontSize: 12, opacity: 0.6 }}>Qty {Number(line.quantity ?? 1)}</Text>
            </View>
          </View>
        );
      })}

      {pPhase === 'PARTIAL_READY' && (row.readyLines?.length ?? 0) > 0 ? (
        <Text style={{ marginBottom: 12, color: '#ca8a04', fontWeight: '800' }}>
          Ready: {cafeOrderItemsSummary(row.readyLines ?? [])}
        </Text>
      ) : null}

      {canManage && isReady ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <Button
            mode="contained-tonal"
            icon="bullhorn"
            style={{ flex: 1 }}
            onPress={() => void callTokenAtCounter(row.token)}
          >
            Call token
          </Button>
          <Button
            mode="contained"
            icon="hand-heart"
            style={{ flex: 1 }}
            onPress={() => void onServed?.(row.id)}
          >
            Served
          </Button>
        </View>
      ) : null}
    </View>
  );
}
