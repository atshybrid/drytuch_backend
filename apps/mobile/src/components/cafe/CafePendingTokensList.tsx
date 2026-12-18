import React, { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { Button, Card, Icon, Text } from 'react-native-paper';
import { cafeOrderItemsSummary } from '../../lib/cafe-order-status';
import {
  formatElapsedMinutes,
  kitchenPhaseColor,
  kitchenPhaseLabel,
  pickupPhaseColor,
  pickupPhaseLabel,
} from '../../lib/cafe-token-phase';
import { callTokenAtCounter } from '../../hooks/use-cafe-order-alerts';
import { formatTokenTimingLine } from '../../lib/cafe-token-timing';
import { resolvePublicUrl } from '../../lib/media-url';
import { orderSourceLabel } from './dashboard/DashboardUi';

export type PendingTokenLine = {
  itemName?: string;
  quantity?: number;
  imageUrl?: string | null;
};

export type PendingTokenRow = {
  id: string;
  token: string;
  orderType?: string;
  tableNo?: string;
  customerName?: string;
  kitchenPhase?: string;
  pickupPhase?: string;
  minutesSinceBill?: number | null;
  minutesSinceReady?: number | null;
  minutesPrep?: number | null;
  minutesAtCounter?: number | null;
  billedAt?: string | null;
  readyAt?: string | null;
  servedAt?: string | null;
  lines: PendingTokenLine[];
  readyLines?: PendingTokenLine[];
  coverImageUrl?: string | null;
  orderKitchenComplete?: boolean;
  simplePhase?: 'OPEN' | 'READY' | 'DONE';
};

export type CafeOrderWorkflowMode = 'STANDARD' | 'SIMPLE';

type Props = {
  tokens: PendingTokenRow[];
  canManage?: boolean;
  onServed?: (orderId: string) => void;
  onMarkReady?: (orderId: string) => void;
  orderWorkflow?: CafeOrderWorkflowMode;
  fullList?: boolean;
  maxItems?: number;
  onViewAll?: () => void;
  sectionTitle?: string;
  /** Rich cards on home dashboards; `desk` is an alias for `dashboard`. */
  variant?: 'default' | 'desk' | 'dashboard';
};

function tokenBadgeParts(token: string): { short: string; label: string } {
  const trimmed = token.trim();
  const short = trimmed.replace(/^T-?/i, '') || trimmed || '—';
  const label = /^T/i.test(trimmed) ? trimmed : trimmed ? `T-${short}` : 'Token';
  return { short, label };
}

function firstCoverUri(row: PendingTokenRow): string | undefined {
  const fromRow = row.coverImageUrl ? resolvePublicUrl(row.coverImageUrl) : undefined;
  if (fromRow) return fromRow;
  for (const line of row.lines) {
    const uri = line.imageUrl ? resolvePublicUrl(line.imageUrl) : undefined;
    if (uri) return uri;
  }
  return undefined;
}

function simplePhaseLabel(phase: PendingTokenRow['simplePhase']): string {
  if (phase === 'READY') return 'Ready — call customer';
  if (phase === 'OPEN') return 'In kitchen';
  if (phase === 'DONE') return 'Complete';
  return '';
}

export function CafePendingTokensList({
  tokens,
  canManage,
  onServed,
  onMarkReady,
  orderWorkflow = 'STANDARD',
  fullList = false,
  maxItems,
  onViewAll,
  sectionTitle = 'Token queue',
  variant = 'default',
}: Props) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!tokens.length) return;
    const t = setInterval(() => setTick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, [tokens.length]);
  const limit = fullList ? undefined : maxItems ?? tokens.length;
  const visible = limit != null && limit < tokens.length ? tokens.slice(0, limit) : tokens;
  const hidden = tokens.length - visible.length;
  const richCard = variant === 'dashboard' || variant === 'desk' || fullList;

  return (
    <View style={{ marginTop: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10 }}>
        <Text variant="titleMedium" style={{ fontWeight: '800' }}>
          {fullList ? 'All open orders' : sectionTitle}
        </Text>
        <View
          style={{
            minWidth: 28,
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: 20,
            backgroundColor: '#fff7ed',
            alignItems: 'center',
          }}
        >
          <Text variant="labelLarge" style={{ fontWeight: '900', color: '#c2410c' }}>{tokens.length}</Text>
        </View>
      </View>
      {fullList ? (
        <Text variant="bodySmall" style={{ opacity: 0.5, marginBottom: 10 }}>
          {orderWorkflow === 'SIMPLE'
            ? 'Order → KOT print → mark ready → complete'
            : 'Bill → kitchen → ready → hand to customer'}
        </Text>
      ) : null}
      {tokens.length === 0 ? (
        <Card mode="outlined" style={{ backgroundColor: '#fafafa', borderColor: '#e2e8f0', borderRadius: 14 }}>
          <Card.Content>
            <Text variant="bodyMedium" style={{ opacity: 0.55, textAlign: 'center' }}>
              No open tokens — all served
            </Text>
          </Card.Content>
        </Card>
      ) : (
        visible.map((row, index) => (
          <TokenQueueCard
            key={row.id}
            row={row}
            rich={richCard}
            isLast={index >= visible.length - 1}
            canManage={canManage}
            busyId={busyId}
            tick={tick}
            onServed={onServed}
            onMarkReady={onMarkReady}
            orderWorkflow={orderWorkflow}
            setBusyId={setBusyId}
          />
        ))
      )}
      {!fullList && hidden > 0 && onViewAll ? (
        <Button mode="text" icon="chevron-right" onPress={onViewAll} style={{ marginTop: 4 }}>
          View all {tokens.length} tokens
        </Button>
      ) : null}
    </View>
  );
}

function TokenQueueCard({
  row,
  rich,
  isLast,
  canManage,
  busyId,
  tick,
  onServed,
  onMarkReady,
  orderWorkflow,
  setBusyId,
}: {
  row: PendingTokenRow;
  rich: boolean;
  isLast: boolean;
  canManage?: boolean;
  busyId: string | null;
  tick: number;
  onServed?: (orderId: string) => void;
  onMarkReady?: (orderId: string) => void;
  orderWorkflow?: CafeOrderWorkflowMode;
  setBusyId: (id: string | null) => void;
}) {
  const simple = orderWorkflow === 'SIMPLE';
  const simplePhase = row.simplePhase ?? (row.orderKitchenComplete ? 'READY' : 'OPEN');
  const kPhase = row.kitchenPhase ?? 'NEW';
  const pPhase = row.pickupPhase ?? 'KITCHEN';
  const kColor = kitchenPhaseColor(kPhase);
  const pColor = pickupPhaseColor(pPhase);
  const mins = row.minutesSinceBill ?? row.minutesPrep;
  const isReady = simple
    ? simplePhase === 'READY'
    : pPhase === 'READY' || pPhase === 'PARTIAL_READY';
  const statusLabel = simple
    ? simplePhaseLabel(simplePhase)
    : isReady
      ? pickupPhaseLabel(pPhase)
      : kitchenPhaseLabel(kPhase);
  const statusColor = simple ? (simplePhase === 'READY' ? '#15803d' : '#c2410c') : isReady ? pColor : kColor;
  const { short, label } = tokenBadgeParts(row.token);
  const coverUri = firstCoverUri(row);
  const borderReady = isReady ? (pPhase === 'READY' ? '#15803d' : '#ca8a04') : '#e7e5e4';

  return (
    <Card
      mode="elevated"
      style={{
        marginBottom: isLast ? 0 : 12,
        backgroundColor: '#fff',
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: isReady ? 2 : 1,
        borderColor: borderReady,
      }}
    >
      {rich && coverUri ? (
        <Image source={{ uri: coverUri }} style={{ width: '100%', height: 88 }} resizeMode="cover" />
      ) : null}
      <Card.Content style={{ paddingVertical: rich ? 14 : 12, paddingHorizontal: rich ? 14 : 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <View
            style={{
              minWidth: 56,
              paddingVertical: 8,
              paddingHorizontal: 6,
              borderRadius: 14,
              backgroundColor: isReady ? '#dcfce7' : '#fff7ed',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: 10, fontWeight: '800', color: '#78716c', letterSpacing: 0.5 }}>TOKEN</Text>
            <Text style={{ fontSize: 26, fontWeight: '900', color: isReady ? '#15803d' : '#c2410c', lineHeight: 30 }}>
              {short}
            </Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Text numberOfLines={1} style={{ fontWeight: '900', fontSize: 15, flex: 1 }}>
                {label}
              </Text>
              {mins != null ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Icon source="clock-outline" size={14} color="#c2410c" />
                  <Text style={{ fontSize: 13, fontWeight: '800', color: '#c2410c' }}>
                    {formatElapsedMinutes(mins)}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text numberOfLines={1} style={{ fontSize: 12, opacity: 0.55, marginTop: 3, fontWeight: '600' }}>
              {orderSourceLabel(row.orderType, row.tableNo, row.customerName)}
            </Text>
            {!simple ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                <PhaseChip label={kitchenPhaseLabel(kPhase)} color={kColor} />
                <PhaseChip label={pickupPhaseLabel(pPhase)} color={pColor} />
              </View>
            ) : null}
          </View>
          {!rich && coverUri ? (
            <Image
              source={{ uri: coverUri }}
              style={{ width: 52, height: 52, borderRadius: 12, backgroundColor: '#f5f5f4' }}
            />
          ) : null}
          {rich && !coverUri ? (
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 12,
                backgroundColor: '#ffedd5',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon source="food" size={26} color="#c2410c" />
            </View>
          ) : null}
        </View>

        <View
          style={{
            marginTop: 12,
            padding: 10,
            borderRadius: 12,
            backgroundColor: '#fafaf9',
            borderWidth: 1,
            borderColor: '#e7e5e4',
          }}
        >
          <Text style={{ fontSize: 11, fontWeight: '800', color: '#78716c', marginBottom: 6 }}>ITEMS</Text>
          {row.lines.length === 0 ? (
            <Text style={{ fontSize: 13, opacity: 0.5 }}>—</Text>
          ) : (
            row.lines.slice(0, rich ? 6 : 4).map((line, i) => (
              <TokenLineRow key={`${line.itemName}-${i}`} line={line} />
            ))
          )}
          {row.lines.length > (rich ? 6 : 4) ? (
            <Text style={{ fontSize: 11, marginTop: 4, opacity: 0.5, fontWeight: '600' }}>
              +{row.lines.length - (rich ? 6 : 4)} more
            </Text>
          ) : null}
          {pPhase === 'PARTIAL_READY' && (row.readyLines?.length ?? 0) > 0 ? (
            <Text variant="labelSmall" style={{ marginTop: 8, color: '#ca8a04', fontWeight: '800' }}>
              Ready now: {cafeOrderItemsSummary(row.readyLines ?? [])}
            </Text>
          ) : null}
        </View>

        <View
          style={{
            marginTop: 10,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <Text variant="labelSmall" style={{ opacity: 0.55, fontWeight: '600', flex: 1 }}>
            {formatTokenTimingLine(row, Date.now())}
            {tick > 0 ? '' : ''}
          </Text>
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

        {canManage && simple && simplePhase === 'OPEN' ? (
          <Button
            mode="contained"
            compact
            icon="check-circle"
            loading={busyId === row.id}
            disabled={busyId === row.id}
            style={{ marginTop: 12 }}
            onPress={() => {
              void (async () => {
                setBusyId(row.id);
                try {
                  await Promise.resolve(onMarkReady?.(row.id));
                } finally {
                  setBusyId(null);
                }
              })();
            }}
          >
            Order ready
          </Button>
        ) : null}

        {canManage && (simple ? simplePhase === 'READY' : isReady) ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <Button
              mode="contained-tonal"
              compact
              icon="bullhorn"
              onPress={() => void callTokenAtCounter(row.token)}
              style={{ flex: 1 }}
            >
              Call token
            </Button>
            <Button
              mode="contained"
              compact
              icon={simple && row.orderType === 'DELIVERY' ? 'truck-check' : 'hand-heart'}
              loading={busyId === row.id}
              disabled={busyId === row.id}
              style={{ flex: 1 }}
              onPress={() => {
                void (async () => {
                  setBusyId(row.id);
                  try {
                    await Promise.resolve(onServed?.(row.id));
                  } finally {
                    setBusyId(null);
                  }
                })();
              }}
            >
              {simple && row.orderType === 'DELIVERY' ? 'Delivery done' : simple ? 'Complete' : 'Served'}
            </Button>
          </View>
        ) : null}
      </Card.Content>
    </Card>
  );
}

function TokenLineRow({ line }: { line: PendingTokenLine }) {
  const q = Number(line.quantity ?? 1);
  const name = String(line.itemName ?? 'Item').trim();
  const uri = line.imageUrl ? resolvePublicUrl(line.imageUrl) : undefined;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
      {uri ? (
        <Image source={{ uri }} style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: '#e7e5e4' }} />
      ) : (
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 8,
            backgroundColor: '#ffedd5',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon source="silverware-fork-knife" size={16} color="#c2410c" />
        </View>
      )}
      <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', lineHeight: 18 }} numberOfLines={2}>
        {q > 1 ? `${q}× ` : ''}
        {name}
      </Text>
    </View>
  );
}

function PhaseChip({ label, color }: { label: string; color: string }) {
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: `${color}18` }}>
      <Text variant="labelSmall" style={{ color, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}
