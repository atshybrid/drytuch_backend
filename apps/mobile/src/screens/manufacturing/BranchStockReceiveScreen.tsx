import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { unwrapData } from '../../lib/unwrap';
import {
  ReceiveItemSheet,
  ReceiveLineCard,
  ReceiveStatsBar,
  ReceiveStockHeader,
} from '../../components/branch-stock-receive-ui';
import { TRADE_DESK, tradeDeskScreenStyle } from '../../components/branch-trade-dashboard-ui';
import { TradeDeskSafeScreen } from '../../components/trade-desk-safe-screen';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MfgIcon } from '../../components/mfg-icons';
import { LoadingState, Screen } from '../../components/ui';
import { BranchStackParamList } from '../../navigation/types';
import type { ReceiveLine, StockRequest } from './stock/stock-types';
import {
  buildReceiveLines,
  buildRequestDetailLines,
  stockRequestRequestedTotal,
} from './stock/stock-receive-utils';
import { canReceiveBranchStockRequest } from './stock/stock-inbound-utils';

export function BranchStockReceiveScreen() {
  const { branch } = useBranch();
  const navigation = useNavigation();
  const route = useRoute<RouteProp<BranchStackParamList, 'BranchStockReceive'>>();
  const [loading, setLoading] = useState(true);
  const [request, setRequest] = useState<StockRequest | null>(null);
  const [lines, setLines] = useState<ReceiveLine[]>([]);
  const [search, setSearch] = useState('');
  const [activeLine, setActiveLine] = useState<ReceiveLine | null>(null);
  const [receiving, setReceiving] = useState(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    void (async () => {
      if (!branch) return;
      setLoading(true);
      try {
        const res = await manufacturingApi.listBranchStockRequests(branch.id);
        const data = unwrapData<{ requests?: StockRequest[] }>(res.data);
        const found = (data.requests ?? []).find((r) => r.id === route.params.requestId) ?? null;
        setRequest(found);
        if (found) {
          const canReceive = canReceiveBranchStockRequest(found);
          setLines(canReceive ? buildReceiveLines(found) : buildRequestDetailLines(found));
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [branch, route.params.requestId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return lines;
    return lines.filter((l) => l.productName.toLowerCase().includes(q));
  }, [lines, search]);

  const stats = useMemo(() => {
    const shippedQty = lines.reduce((s, l) => s + l.dispatchedQty, 0);
    const requestedQty = request ? stockRequestRequestedTotal(request) : shippedQty;
    const receivedFromReceipt = Number(
      request?.receiveReceipt?.receivedGoodTotal ??
        request?.qtySummary?.receivedGoodTotal ??
        NaN,
    );
    const received =
      Number.isFinite(receivedFromReceipt) && receivedFromReceipt >= 0
        ? receivedFromReceipt
        : lines.filter((l) => l.saved).reduce((s, l) => s + (l.receivedQty - l.damageQty), 0);
    const damaged = lines.reduce((s, l) => s + l.damageQty, 0);
    return { requestedQty, shippedQty, received, damaged };
  }, [lines, request]);

  const canReceive = request ? canReceiveBranchStockRequest(request) : false;
  const allSaved = lines.length > 0 && lines.every((l) => l.saved);

  const uploadDamagePhotos = async (photos: ReceiveLine['damagePhotos']) => {
    const urls: string[] = [];
    for (const file of photos) {
      const up = await manufacturingApi.uploadExpenseReceipt(file);
      const data = unwrapData<{ url?: string }>(up.data);
      if (data.url) urls.push(data.url);
    }
    return urls;
  };

  const confirm = () => {
    if (!branch || !request || !lines.length || !allSaved) return;
    Alert.alert('Complete receiving', 'Add verified stock to branch inventory?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Complete',
        onPress: async () => {
          setReceiving(true);
          try {
            const payloadLines = await Promise.all(
              lines.map(async (l) => {
                let damageNote = l.damageNote.trim();
                if (l.damagePhotos.length) {
                  const urls = await uploadDamagePhotos(l.damagePhotos);
                  if (urls.length) {
                    damageNote = [damageNote, `Damage photos: ${urls.join(', ')}`].filter(Boolean).join('\n');
                  }
                }
                return {
                  variantId: l.variantId,
                  receivedQty: l.receivedQty,
                  damageQty: l.damageQty > 0 ? l.damageQty : undefined,
                  damageNote: damageNote || undefined,
                };
              }),
            );
            await manufacturingApi.receiveBranchStockRequest(branch.id, request.id, { lines: payloadLines });
            Alert.alert('Received', 'Stock added to branch inventory.', [
              { text: 'OK', onPress: () => navigation.goBack() },
            ]);
          } catch (e) {
            Alert.alert('Failed', e instanceof Error ? e.message : 'Receive failed');
          } finally {
            setReceiving(false);
          }
        },
      },
    ]);
  };

  if (loading) return <LoadingState message="Loading shipment…" />;
  if (!request) {
    return (
      <Screen>
        <Text style={{ color: TRADE_DESK.muted, textAlign: 'center', padding: 24 }}>Request not found</Text>
      </Screen>
    );
  }

  const transferNo = request.requestNo ?? request.id.slice(0, 8);
  const headerSubtitle = canReceive
    ? 'Tap on an item to enter received quantity'
    : request.status === 'RECEIVED'
      ? 'Stock already received at this branch'
      : request.status === 'REJECTED'
        ? 'This request was rejected by HQ'
        : request.status === 'APPROVED'
          ? 'HQ approved this request. Stock is not on the way yet — owner must dispatch from factory on web. Then status becomes In transit and you can receive here.'
          : 'Waiting on HQ — you can review requested lines';

  return (
    <TradeDeskSafeScreen>
      <Screen scroll style={{ ...tradeDeskScreenStyle(), paddingBottom: insets.bottom + (canReceive ? 100 : 24) }}>
        <ReceiveStockHeader
          transferNo={transferNo}
          status={request.status}
          fromLabel="Central Warehouse"
          title={canReceive ? 'Receive Stock' : 'Stock request'}
          subtitle={headerSubtitle}
          onBack={() => navigation.goBack()}
        />
        <ReceiveStatsBar
          items={lines.length}
          totalQty={stats.shippedQty}
          requestedQty={stats.requestedQty}
          received={stats.received}
          damaged={stats.damaged}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <View
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: TRADE_DESK.card,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: TRADE_DESK.border,
              paddingHorizontal: 12,
            }}
          >
            <MfgIcon name="search" size={18} color={TRADE_DESK.muted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search items…"
              placeholderTextColor={TRADE_DESK.muted}
              style={{ flex: 1, paddingVertical: 10, paddingHorizontal: 8, color: TRADE_DESK.text, fontWeight: '600' }}
            />
          </View>
        </View>

        {filtered.map((line) => (
          <ReceiveLineCard
            key={line.variantId}
            line={line}
            readOnly={!canReceive}
            onPress={() => {
              if (canReceive) setActiveLine(line);
            }}
          />
        ))}

        {canReceive ? (
          <View
            style={{
              marginTop: 8,
              backgroundColor: '#e0f2fe',
              borderRadius: 12,
              padding: 12,
            }}
          >
            <Text style={{ fontSize: 12, color: '#0369a1' }}>
              Tap each item to enter received and damaged quantities. Upload photos when items are damaged.
            </Text>
          </View>
        ) : request.rejectedReason ? (
          <View
            style={{
              marginTop: 8,
              backgroundColor: '#fef2f2',
              borderRadius: 12,
              padding: 12,
            }}
          >
            <Text style={{ fontSize: 12, color: '#b91c1c' }}>Reason: {request.rejectedReason}</Text>
          </View>
        ) : request.notes ? (
          <View
            style={{
              marginTop: 8,
              backgroundColor: TRADE_DESK.card,
              borderRadius: 12,
              padding: 12,
              borderWidth: 1,
              borderColor: TRADE_DESK.border,
            }}
          >
            <Text style={{ fontSize: 12, color: TRADE_DESK.muted }}>{request.notes}</Text>
          </View>
        ) : null}
      </Screen>

      {canReceive ? (
        <View style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 16 }}>
          <Pressable
            onPress={confirm}
            disabled={!allSaved || receiving}
            style={{
              backgroundColor: allSaved ? TRADE_DESK.primary : '#94a3b8',
              borderRadius: 14,
              paddingVertical: 16,
              alignItems: 'center',
            }}
          >
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>
              {receiving ? 'Saving…' : 'Complete receiving'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      <ReceiveItemSheet
        visible={Boolean(activeLine) && canReceive}
        line={activeLine}
        onClose={() => setActiveLine(null)}
        onSave={(patch) => {
          if (!activeLine) return;
          setLines((rows) =>
            rows.map((r) => (r.variantId === activeLine.variantId ? { ...r, ...patch } : r)),
          );
          const idx = lines.findIndex((l) => l.variantId === activeLine.variantId);
          const next = lines[idx + 1];
          setActiveLine(next ?? null);
        }}
      />
    </TradeDeskSafeScreen>
  );
}
