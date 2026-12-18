import React, { useCallback, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { HrmScreenHeader } from '../../components/branch-hrm-ui';
import { TRADE_DESK, tradeDeskScreenStyle } from '../../components/branch-trade-dashboard-ui';
import { EmptyState, LoadingState, PrimaryButton, Screen } from '../../components/ui';
import { manufacturingApi } from '../../lib/api';
import { useFieldDesk } from '../../lib/field-context';
import { unwrapData } from '../../lib/unwrap';
import { spacing } from '../../theme/design-tokens';
import type { FieldStackParamList } from '../../navigation/types';

type StockRow = {
  tenantProductVariantId?: string;
  variantId?: string;
  productName?: string;
  name?: string;
  quantityOnHand?: number;
  quantity?: number;
};

type Inbound = {
  id: string;
  transferNo: string;
  status: string;
  fromWarehouse?: { name?: string };
  lineCount?: number;
};

type SourceWh = { id: string; name: string; code: string };

export function FieldVanStockScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<FieldStackParamList>>();
  const { desk } = useFieldDesk();
  const [loading, setLoading] = useState(true);
  const [stock, setStock] = useState<StockRow[]>([]);
  const [inbound, setInbound] = useState<Inbound[]>([]);
  const [sources, setSources] = useState<SourceWh[]>([]);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [sourceStock, setSourceStock] = useState<StockRow[]>([]);
  const [requestQty, setRequestQty] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await manufacturingApi.fieldVanStock();
      const data = unwrapData<{
        stock?: StockRow[];
        inboundTransfers?: Inbound[];
        sourceWarehouses?: SourceWh[];
      }>(res.data);
      setStock(data.stock ?? []);
      setInbound(data.inboundTransfers ?? []);
      const src = data.sourceWarehouses ?? [];
      setSources(src);
      setSourceId((prev) => prev ?? src[0]?.id ?? null);
    } catch {
      setStock([]);
      setInbound([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSourceStock = useCallback(async (whId: string) => {
    try {
      const res = await manufacturingApi.warehouseStock(whId);
      const data = unwrapData<{ items?: StockRow[] }>(res.data);
      setSourceStock(data.items ?? []);
    } catch {
      setSourceStock([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useFocusEffect(
    useCallback(() => {
      if (sourceId) void loadSourceStock(sourceId);
    }, [sourceId, loadSourceStock]),
  );

  const variantId = (r: StockRow) => String(r.tenantProductVariantId ?? r.variantId ?? '');
  const qtyOnHand = (r: StockRow) => Number(r.quantityOnHand ?? r.quantity ?? 0);
  const label = (r: StockRow) => String(r.productName ?? r.name ?? 'Item');

  const receive = async (transferId: string) => {
    setBusy(true);
    try {
      await manufacturingApi.fieldReceiveVanTransfer(transferId);
      Alert.alert('Received', 'Stock added to your van warehouse.');
      await load();
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not receive');
    } finally {
      setBusy(false);
    }
  };

  const submitLoadRequest = async () => {
    const lines = Object.entries(requestQty)
      .filter(([, q]) => q > 0)
      .map(([tenantProductVariantId, quantity]) => ({ tenantProductVariantId, quantity }));
    if (!lines.length) {
      Alert.alert('Add qty', 'Increase quantity for at least one product from godown.');
      return;
    }
    setBusy(true);
    try {
      const res = await manufacturingApi.fieldVanLoadRequest({
        fromWarehouseId: sourceId ?? undefined,
        lines,
      });
      const data = unwrapData<{ message?: string }>(res.data);
      Alert.alert('Requested', data.message ?? 'Warehouse will approve & dispatch.');
      setRequestQty({});
      await load();
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  };

  const bump = (id: string, delta: number, max: number) => {
    setRequestQty((prev) => {
      const next = Math.max(0, Math.min(max, (prev[id] ?? 0) + delta));
      const copy = { ...prev };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
  };

  if (loading && !stock.length) return <LoadingState message="Loading van stock…" />;

  return (
    <Screen scroll style={tradeDeskScreenStyle()}>
      <HrmScreenHeader
        title="Van stock"
        subtitle={desk?.warehouse?.name ?? 'Warehouse'}
        onBack={() => navigation.goBack()}
      />
      <View style={{ padding: spacing.lg, gap: spacing.lg }}>
        <View style={card}>
          <Text style={sectionTitle}>On van now</Text>
          {stock.length === 0 ? (
            <Text style={{ color: TRADE_DESK.muted, fontSize: 13 }}>Empty — receive a transfer or request load.</Text>
          ) : (
            stock.map((row) => (
              <Text key={variantId(row)} style={{ color: TRADE_DESK.text, marginTop: 4 }}>
                {label(row)} · {qtyOnHand(row)}
              </Text>
            ))
          )}
        </View>

        <View style={card}>
          <Text style={sectionTitle}>Inbound (receive)</Text>
          {inbound.length === 0 ? (
            <Text style={{ color: TRADE_DESK.muted, fontSize: 13 }}>Nothing in transit to your van.</Text>
          ) : (
            inbound.map((t) => (
              <View key={t.id} style={{ marginTop: spacing.sm, gap: 6 }}>
                <Text style={{ fontWeight: '700', color: TRADE_DESK.text }}>
                  {t.transferNo} · {t.status}
                </Text>
                <Text style={{ fontSize: 12, color: TRADE_DESK.muted }}>
                  From {t.fromWarehouse?.name ?? 'godown'} · {t.lineCount ?? 0} line(s)
                </Text>
                {t.status === 'DISPATCHED' || t.status === 'IN_TRANSIT' ? (
                  <PrimaryButton
                    label={busy ? '…' : 'Confirm receive'}
                    onPress={() => void receive(t.id)}
                    disabled={busy}
                  />
                ) : (
                  <Text style={{ fontSize: 12, color: TRADE_DESK.muted }}>Waiting for dispatch from warehouse.</Text>
                )}
              </View>
            ))
          )}
        </View>

        <View style={card}>
          <Text style={sectionTitle}>Request load from godown</Text>
          {sources.length > 1 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.sm }}>
              {sources.map((s) => (
                <Pressable
                  key={s.id}
                  onPress={() => setSourceId(s.id)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 16,
                    backgroundColor: sourceId === s.id ? TRADE_DESK.primary : TRADE_DESK.surfaceMuted,
                  }}
                >
                  <Text style={{ fontWeight: '700', color: sourceId === s.id ? '#fff' : TRADE_DESK.text }}>
                    {s.code}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {sourceStock.length === 0 ? (
            <EmptyState message="No godown stock — pick another source or ask warehouse." />
          ) : (
            sourceStock.slice(0, 40).map((row) => {
              const id = variantId(row);
              const max = qtyOnHand(row);
              const q = requestQty[id] ?? 0;
              return (
                <View
                  key={id}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}
                >
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={{ fontWeight: '600', color: TRADE_DESK.text }}>{label(row)}</Text>
                    <Text style={{ fontSize: 12, color: TRADE_DESK.muted }}>Avail {max}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Pressable onPress={() => bump(id, -1, max)}>
                      <Text style={{ fontSize: 22, color: TRADE_DESK.primary }}>−</Text>
                    </Pressable>
                    <Text style={{ minWidth: 20, textAlign: 'center', fontWeight: '700' }}>{q}</Text>
                    <Pressable onPress={() => bump(id, 1, max)}>
                      <Text style={{ fontSize: 22, color: TRADE_DESK.primary }}>+</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
          <PrimaryButton
            label={busy ? 'Submitting…' : 'Submit load request'}
            onPress={() => void submitLoadRequest()}
            disabled={busy}
            style={{ marginTop: spacing.md }}
          />
        </View>
      </View>
    </Screen>
  );
}

const card = {
  backgroundColor: TRADE_DESK.card,
  borderRadius: 14,
  padding: spacing.lg,
  borderWidth: 1,
  borderColor: TRADE_DESK.border,
};

const sectionTitle = {
  fontWeight: '800' as const,
  fontSize: 14,
  color: TRADE_DESK.text,
  marginBottom: 4,
};
