import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { formatInr } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import { LoadingState } from '../../components/ui';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';
import { SaleStepChrome } from '../../components/manufacturing/manager-sale-flow-ui';
import { BranchStackParamList } from '../../navigation/types';

type LineRow = {
  id: string;
  productName: string;
  quantity: number;
  lineTotal: number;
  returnQty: string;
};

export function BranchSaleReturnScreen() {
  const { branch } = useBranch();
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const route = useRoute<RouteProp<BranchStackParamList, 'BranchSaleReturn'>>();
  const billId = route.params.billId;
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [billNo, setBillNo] = useState('');
  const [lines, setLines] = useState<LineRow[]>([]);
  const [reason, setReason] = useState('');
  const [refundMode, setRefundMode] = useState<'CASH' | 'UPI'>('CASH');

  const load = useCallback(async () => {
    if (!billId) return;
    setLoading(true);
    try {
      const res = await manufacturingApi.getSupplyBill(billId);
      const data = unwrapData<{ bill?: Record<string, unknown> }>(res.data);
      const bill = data.bill;
      if (!bill) throw new Error('Bill not found');
      setBillNo(String(bill.billNo ?? ''));
      const rawLines = (bill.lines as Array<Record<string, unknown>>) ?? [];
      setLines(
        rawLines.map((l) => ({
          id: String(l.id),
          productName: String(l.productName ?? 'Item'),
          quantity: Number(l.quantity ?? 0),
          lineTotal: Number(l.lineTotal ?? 0),
          returnQty: '',
        })),
      );
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not load bill');
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  }, [billId, navigation]);

  useEffect(() => {
    void load();
  }, [load]);

  const refundEstimate = useMemo(() => {
    let total = 0;
    for (const l of lines) {
      const q = Number(l.returnQty);
      if (q > 0 && l.quantity > 0) total += (l.lineTotal * q) / l.quantity;
    }
    return Math.round(total * 100) / 100;
  }, [lines]);

  const submit = async () => {
    const payloadLines = lines
      .map((l) => ({ supplyBillLineId: l.id, quantityReturned: Number(l.returnQty) }))
      .filter((l) => l.quantityReturned > 0);
    if (!payloadLines.length) {
      Alert.alert('Return', 'Enter quantity to return for at least one item.');
      return;
    }
    setSaving(true);
    try {
      const res = await manufacturingApi.createRetailSaleReturn(billId, {
        returnType: 'RETURN',
        reason: reason.trim() || undefined,
        notes: `Requested refund: ${refundMode}`,
        lines: payloadLines,
      });
      const data = unwrapData<{ return?: Record<string, unknown> }>(res.data);
      const ret = data.return;
      Alert.alert(
        'Return submitted',
        ret?.returnNo
          ? `${String(ret.returnNo)} — sent to accounts for ${refundMode} refund approval. Stock updates after approval.`
          : 'Sent to accounts for refund approval.',
        [{ text: 'OK', onPress: () => navigation.goBack() }],
      );
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not create return');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState message="Loading bill…" />;

  return (
    <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <SaleStepChrome step="payment" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}>
        <Text style={{ fontSize: 13, fontWeight: '700', color: TRADE_DESK.muted }}>Sale return</Text>
        <Text style={{ fontSize: 22, fontWeight: '800', color: TRADE_DESK.text, marginTop: 4 }}>
          {billNo}
        </Text>
        <Text style={{ fontSize: 12, color: TRADE_DESK.muted, marginTop: 6, marginBottom: spacing.lg }}>
          {branch?.name} — accounts / owner approves refund; cash refunds reduce today's drawer after approval.
        </Text>

        <Text style={{ fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted, marginBottom: 8 }}>
          Refund mode (requested)
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: spacing.md }}>
          {(['CASH', 'UPI'] as const).map((m) => {
            const on = refundMode === m;
            return (
              <Pressable
                key={m}
                onPress={() => setRefundMode(m)}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderRadius: 12,
                  alignItems: 'center',
                  backgroundColor: on ? TRADE_DESK.forest : TRADE_DESK.surface,
                  borderWidth: 1,
                  borderColor: on ? TRADE_DESK.forest : TRADE_DESK.border,
                }}
              >
                <Text style={{ fontWeight: '800', color: on ? '#fff' : TRADE_DESK.text }}>{m}</Text>
              </Pressable>
            );
          })}
        </View>

        {lines.map((l) => (
          <View
            key={l.id}
            style={{
              backgroundColor: TRADE_DESK.surface,
              borderRadius: 14,
              padding: spacing.md,
              marginBottom: spacing.sm,
              borderWidth: 1,
              borderColor: TRADE_DESK.border,
            }}
          >
            <Text style={{ fontWeight: '800', color: TRADE_DESK.text }}>{l.productName}</Text>
            <Text style={{ fontSize: 12, color: TRADE_DESK.muted, marginTop: 4 }}>
              Sold {l.quantity} · {formatInr(l.lineTotal)}
            </Text>
            <Text style={{ fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted, marginTop: 10 }}>
              Return qty
            </Text>
            <TextInput
              value={l.returnQty}
              onChangeText={(t) =>
                setLines((rows) =>
                  rows.map((r) => (r.id === l.id ? { ...r, returnQty: t.replace(/[^\d.]/g, '') } : r)),
                )
              }
              keyboardType="decimal-pad"
              placeholder="0"
              style={{
                marginTop: 6,
                borderWidth: 1,
                borderColor: TRADE_DESK.border,
                borderRadius: 10,
                padding: 12,
                fontWeight: '700',
                color: TRADE_DESK.text,
              }}
            />
          </View>
        ))}

        <Text style={{ fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted, marginTop: spacing.md }}>
          Reason (optional)
        </Text>
        <TextInput
          value={reason}
          onChangeText={setReason}
          placeholder="Damaged / wrong item / customer request"
          multiline
          style={{
            marginTop: 6,
            borderWidth: 1,
            borderColor: TRADE_DESK.border,
            borderRadius: 10,
            padding: 12,
            minHeight: 72,
            color: TRADE_DESK.text,
          }}
        />

        <Text style={{ marginTop: spacing.lg, fontSize: 16, fontWeight: '800', color: TRADE_DESK.forest }}>
          Est. refund {formatInr(refundEstimate)}
        </Text>
      </ScrollView>

      <View style={{ padding: spacing.lg, borderTopWidth: 1, borderTopColor: TRADE_DESK.border }}>
        <Pressable
          onPress={() => void submit()}
          disabled={saving}
          style={{
            backgroundColor: TRADE_DESK.forest,
            borderRadius: 14,
            paddingVertical: 16,
            alignItems: 'center',
            opacity: saving ? 0.6 : 1,
          }}
        >
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>
            {saving ? 'Submitting…' : 'Submit return request'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
