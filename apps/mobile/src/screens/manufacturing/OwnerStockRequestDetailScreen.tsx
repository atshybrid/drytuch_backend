import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { ManagerBottomSheet, ManagerDashboardScroll } from '../../components/manufacturing/branch-manager-dashboard';
import { LoadingState } from '../../components/ui';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';
import type { BranchStackParamList } from '../../navigation/types';
import type { StockRequest } from './stock/stock-types';
import {
  buildApproveStockRequestBody,
  formatFactoryLotLabel,
  initLineState,
  type FactoryLotOption,
  type LotAllocRow,
  type OwnerStockRequestLine,
  sumLotRows,
} from './stock/owner-stock-request-approve.util';

type Route = RouteProp<BranchStackParamList, 'OwnerStockRequestDetail'>;

function mapRequestLine(l: Record<string, unknown>): OwnerStockRequestLine {
  const lots = Array.isArray(l.factoryLots)
    ? (l.factoryLots as Array<Record<string, unknown>>).map((x) => ({
        productionBatchId: String(x.productionBatchId),
        batchNo: String(x.batchNo ?? ''),
        lotNo: x.lotNo != null ? String(x.lotNo) : null,
        expiryDate: x.expiryDate != null ? String(x.expiryDate) : null,
        quantityRemaining: Number(x.quantityRemaining ?? 0),
      }))
    : [];
  return {
    variantId: String(l.variantId),
    productName: l.productName != null ? String(l.productName) : undefined,
    variantName: l.variantName != null ? String(l.variantName) : undefined,
    quantity: Number(l.quantity ?? 0),
    availableStock: l.availableStock != null ? Number(l.availableStock) : undefined,
    factoryWarehouseName: l.factoryWarehouseName != null ? String(l.factoryWarehouseName) : undefined,
    suggestedUnitCost: l.suggestedUnitCost != null ? Number(l.suggestedUnitCost) : undefined,
    factoryLots: lots,
  };
}

export function OwnerStockRequestDetailScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const route = useRoute<Route>();
  const requestId = route.params.requestId;

  const [loading, setLoading] = useState(true);
  const [request, setRequest] = useState<StockRequest | null>(null);
  const [lines, setLines] = useState<OwnerStockRequestLine[]>([]);
  const [lotRows, setLotRows] = useState<Record<string, LotAllocRow[]>>({});
  const [unitCost, setUnitCost] = useState<Record<string, string>>({});
  const [skipped, setSkipped] = useState<Set<string>>(() => new Set());
  const [submitting, setSubmitting] = useState(false);
  const [lotPicker, setLotPicker] = useState<{
    variantId: string;
    rowKey: string;
    lots: FactoryLotOption[];
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await manufacturingApi.listRetailBranchStockRequests({ status: 'PENDING' });
      const data = unwrapData<{ requests?: Array<Record<string, unknown>> }>(res.data);
      const row = (data.requests ?? []).find((r) => String(r.id) === requestId);
      if (!row) {
        setRequest(null);
        setLines([]);
        return;
      }
      const mappedLines = ((row.lines as Array<Record<string, unknown>>) ?? []).map(mapRequestLine);
      const req: StockRequest = {
        id: String(row.id),
        requestNo: row.requestNo != null ? String(row.requestNo) : undefined,
        status: String(row.status ?? 'PENDING'),
        notes: row.notes != null ? String(row.notes) : null,
        createdAt: row.createdAt != null ? String(row.createdAt) : undefined,
        retailBranch: {
          name: row.branchName != null ? String(row.branchName) : String((row.retailBranch as { name?: string })?.name ?? ''),
          code: row.branchCode != null ? String(row.branchCode) : String((row.retailBranch as { code?: string })?.code ?? ''),
        },
      };
      setRequest(req);
      setLines(mappedLines);
      const init = initLineState(mappedLines);
      setLotRows(init.lotRows);
      setUnitCost(init.unitCost);
      setSkipped(new Set());
    } catch {
      setRequest(null);
      setLines([]);
    } finally {
      setLoading(false);
    }
  }, [requestId]);

  useEffect(() => {
    void load();
  }, [load]);

  const branchLabel = useMemo(() => {
    const b = request?.retailBranch;
    if (!b?.name) return 'Branch';
    return b.code ? `${b.name} · ${b.code}` : b.name;
  }, [request]);

  const updateLotQty = (variantId: string, rowKey: string, qty: number, lotMax: number) => {
    const q = Math.min(Math.max(qty, 0), lotMax);
    setLotRows((prev) => ({
      ...prev,
      [variantId]: (prev[variantId] ?? []).map((r) => (r.key === rowKey ? { ...r, quantity: q } : r)),
    }));
  };

  const addLotRow = (variantId: string, lots: FactoryLotOption[]) => {
    const rows = lotRows[variantId] ?? [];
    const used = new Set(rows.map((r) => r.productionBatchId));
    const nextLot = lots.find((x) => !used.has(x.productionBatchId)) ?? lots[0];
    if (!nextLot) return;
    setLotRows((prev) => ({
      ...prev,
      [variantId]: [
        ...(prev[variantId] ?? []),
        { key: `${nextLot.productionBatchId}-${Date.now()}`, productionBatchId: nextLot.productionBatchId, quantity: 0 },
      ],
    }));
  };

  const removeLotRow = (variantId: string, rowKey: string) => {
    setLotRows((prev) => ({
      ...prev,
      [variantId]: (prev[variantId] ?? []).filter((r) => r.key !== rowKey),
    }));
  };

  const approve = () => {
    const { body, error } = buildApproveStockRequestBody({ lines, lotRows, unitCost, skippedVariantIds: skipped });
    if (error || !body) {
      Alert.alert('Cannot approve', error ?? 'Check lines and quantities.');
      return;
    }
    Alert.alert('Approve & dispatch?', 'Stock will leave plant / depot and transfer to the branch.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Complete',
        onPress: () => {
          setSubmitting(true);
          void manufacturingApi
            .approveBranchStockRequest(requestId, body)
            .then(() => {
              Alert.alert('Done', 'Request approved and dispatched.');
              navigation.goBack();
            })
            .catch((e) => Alert.alert('Failed', e instanceof Error ? e.message : 'Could not approve'))
            .finally(() => setSubmitting(false));
        },
      },
    ]);
  };

  const reject = () => {
    Alert.alert('Reject request?', 'Branch will see this on their stock screen.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reject',
        style: 'destructive',
        onPress: () => {
          setSubmitting(true);
          void manufacturingApi
            .rejectBranchStockRequest(requestId, 'Rejected by owner')
            .then(() => navigation.goBack())
            .catch((e) => Alert.alert('Failed', e instanceof Error ? e.message : 'Could not reject'))
            .finally(() => setSubmitting(false));
        },
      },
    ]);
  };

  if (loading) {
    return <LoadingState message="Loading request…" />;
  }

  if (!request) {
    return (
      <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg, padding: spacing.xl }}>
        <Text style={{ textAlign: 'center', color: TRADE_DESK.muted, fontWeight: '600' }}>
          Request not found or already processed.
        </Text>
        <Pressable onPress={() => navigation.goBack()} style={{ marginTop: spacing.lg, alignItems: 'center' }}>
          <Text style={{ color: TRADE_DESK.forest, fontWeight: '800' }}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <ManagerDashboardScroll topInset={0}>
        <View style={{ margin: spacing.lg, backgroundColor: TRADE_DESK.forest, borderRadius: 16, padding: spacing.lg }}>
          <Text style={{ fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.75)' }}>{request.requestNo ?? 'Stock request'}</Text>
          <Text style={{ fontSize: 18, fontWeight: '800', color: '#fff', marginTop: 4 }}>{branchLabel}</Text>
          <Text style={{ fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.85)', marginTop: 6 }}>
            Pick batch · qty · rate — then complete dispatch
          </Text>
        </View>

        {lines.map((l) => {
          if (skipped.has(l.variantId)) return null;
          const lots = l.factoryLots ?? [];
          const rows = lotRows[l.variantId] ?? [];
          const avail = Number(l.availableStock ?? 0);
          const dispatchTotal = sumLotRows(rows);
          return (
            <View
              key={l.variantId}
              style={{
                marginHorizontal: spacing.lg,
                marginBottom: spacing.md,
                backgroundColor: TRADE_DESK.surface,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: TRADE_DESK.border,
                padding: spacing.md,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '800', color: TRADE_DESK.text }}>{l.productName ?? 'Product'}</Text>
                  {l.variantName ? (
                    <Text style={{ fontSize: 12, color: TRADE_DESK.muted, marginTop: 2 }}>{l.variantName}</Text>
                  ) : null}
                  <Text style={{ fontSize: 12, color: TRADE_DESK.muted, marginTop: 6 }}>
                    Asked {l.quantity} · Plant stock {avail}
                    {l.factoryWarehouseName && avail > 0 ? ` (${l.factoryWarehouseName})` : ''}
                  </Text>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: TRADE_DESK.text, marginTop: 2 }}>
                    Dispatching {dispatchTotal}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setSkipped((s) => new Set(s).add(l.variantId))}
                  hitSlop={8}
                  style={{ padding: 4 }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: TRADE_DESK.alert }}>Skip</Text>
                </Pressable>
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.md, gap: spacing.sm }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted }}>Rate ₹</Text>
                <TextInput
                  value={unitCost[l.variantId] ?? ''}
                  onChangeText={(v) => setUnitCost((prev) => ({ ...prev, [l.variantId]: v }))}
                  placeholder="Auto"
                  keyboardType="decimal-pad"
                  style={{
                    flex: 1,
                    borderWidth: 1,
                    borderColor: TRADE_DESK.border,
                    borderRadius: 10,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    fontWeight: '700',
                    color: TRADE_DESK.text,
                  }}
                />
              </View>

              {lots.length ? (
                <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: TRADE_DESK.muted, textTransform: 'uppercase' }}>
                    Batch / lot
                  </Text>
                  {rows.map((row) => {
                    const lot =
                      lots.find((x) => x.productionBatchId === row.productionBatchId) ?? lots[0];
                    const lotMax = lot?.quantityRemaining ?? avail;
                    const label = lot ? formatFactoryLotLabel(lot) : 'Select batch';
                    return (
                      <View
                        key={row.key}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: spacing.xs,
                          borderWidth: 1,
                          borderColor: TRADE_DESK.border,
                          borderRadius: 10,
                          padding: spacing.sm,
                        }}
                      >
                        <Pressable
                          style={{ flex: 1 }}
                          onPress={() => setLotPicker({ variantId: l.variantId, rowKey: row.key, lots })}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '600', color: TRADE_DESK.text }} numberOfLines={2}>
                            {row.productionBatchId ? label : 'Tap to select batch'}
                          </Text>
                        </Pressable>
                        <TextInput
                          value={String(row.quantity)}
                          onChangeText={(t) => updateLotQty(l.variantId, row.key, Number(t) || 0, lotMax)}
                          keyboardType="number-pad"
                          style={{
                            width: 56,
                            borderWidth: 1,
                            borderColor: TRADE_DESK.border,
                            borderRadius: 8,
                            padding: 6,
                            textAlign: 'center',
                            fontWeight: '800',
                          }}
                        />
                        {rows.length > 1 ? (
                          <Pressable onPress={() => removeLotRow(l.variantId, row.key)}>
                            <Text style={{ color: TRADE_DESK.muted, fontWeight: '800' }}>×</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    );
                  })}
                  <Pressable onPress={() => addLotRow(l.variantId, lots)}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: TRADE_DESK.forest }}>+ Add another batch</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={{ marginTop: spacing.md }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted, marginBottom: 6 }}>Dispatch qty</Text>
                  <TextInput
                    value={String(rows[0]?.quantity ?? l.quantity)}
                    onChangeText={(t) => {
                      const q = Math.min(Math.max(Number(t) || 0, 0), avail);
                      setLotRows((prev) => ({
                        ...prev,
                        [l.variantId]: [{ key: '0', productionBatchId: '', quantity: q }],
                      }));
                    }}
                    keyboardType="number-pad"
                    style={{
                      width: 100,
                      borderWidth: 1,
                      borderColor: TRADE_DESK.border,
                      borderRadius: 10,
                      padding: 10,
                      fontWeight: '800',
                    }}
                  />
                  <Text style={{ fontSize: 11, color: TRADE_DESK.muted, marginTop: 6 }}>
                    No numbered lots in plant — total stock only (same as web).
                  </Text>
                </View>
              )}
            </View>
          );
        })}

        {skipped.size > 0 ? (
          <Pressable
            onPress={() => setSkipped(new Set())}
            style={{ marginHorizontal: spacing.lg, marginBottom: spacing.md }}
          >
            <Text style={{ fontWeight: '700', color: TRADE_DESK.forest }}>Restore skipped items</Text>
          </Pressable>
        ) : null}

        <View style={{ flexDirection: 'row', gap: spacing.sm, marginHorizontal: spacing.lg, marginBottom: spacing.xxl }}>
          <Pressable
            onPress={approve}
            disabled={submitting}
            style={{
              flex: 1,
              backgroundColor: TRADE_DESK.forest,
              paddingVertical: 14,
              borderRadius: 12,
              alignItems: 'center',
              opacity: submitting ? 0.6 : 1,
            }}
          >
            <Text style={{ color: '#fff', fontWeight: '800' }}>Complete dispatch</Text>
          </Pressable>
          <Pressable
            onPress={reject}
            disabled={submitting}
            style={{
              flex: 1,
              backgroundColor: TRADE_DESK.surface,
              borderWidth: 1,
              borderColor: TRADE_DESK.border,
              paddingVertical: 14,
              borderRadius: 12,
              alignItems: 'center',
            }}
          >
            <Text style={{ color: TRADE_DESK.alert, fontWeight: '800' }}>Reject</Text>
          </Pressable>
        </View>
      </ManagerDashboardScroll>

      <ManagerBottomSheet
        visible={lotPicker != null}
        onClose={() => setLotPicker(null)}
        title="Select batch"
      >
        {lotPicker?.lots.map((lot) => (
          <Pressable
            key={lot.productionBatchId}
            onPress={() => {
              const { variantId, rowKey } = lotPicker;
              setLotRows((prev) => ({
                ...prev,
                [variantId]: (prev[variantId] ?? []).map((r) =>
                  r.key === rowKey ? { ...r, productionBatchId: lot.productionBatchId } : r,
                ),
              }));
              setLotPicker(null);
            }}
            style={{
              paddingVertical: 14,
              borderBottomWidth: 1,
              borderBottomColor: TRADE_DESK.border,
            }}
          >
            <Text style={{ fontWeight: '600', color: TRADE_DESK.text }}>{formatFactoryLotLabel(lot)}</Text>
          </Pressable>
        ))}
      </ManagerBottomSheet>
    </View>
  );
}
