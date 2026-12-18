import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Modal, Pressable, RefreshControl, TextInput, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Text } from 'react-native-paper';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { useAuth } from '../../lib/auth-context';
import { getUserPermissions, mfgCan, mfgIsBranchManager } from '../../lib/branch-permissions';
import { formatInr } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import { LoadingState } from '../../components/ui';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';
import { SaleStepChrome } from '../../components/manufacturing/manager-sale-flow-ui';

type ReturnRow = {
  id: string;
  returnNo: string;
  status: string;
  refundTotal: number;
  billNo?: string;
  customerName?: string;
  createdAt: string;
  requestedRefundMode?: string | null;
  notes?: string | null;
};

export function BranchSaleReturnsScreen() {
  const { branch } = useBranch();
  const { user } = useAuth();
  const navigation = useNavigation();
  const permissions = getUserPermissions(user);
  const isManager = mfgIsBranchManager(permissions);
  const canApproveRefund =
    mfgCan('manufacture.manage', permissions) ||
    mfgCan('manufacture.ledger', permissions) ||
    isManager;
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<ReturnRow[]>([]);
  const [rejectRow, setRejectRow] = useState<ReturnRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const load = useCallback(async () => {
    if (!branch?.id) return;
    setLoading(true);
    try {
      const res = await manufacturingApi.listRetailSaleReturns(branch.id, 'PENDING_REFUND');
      const data = unwrapData<{ returns?: Array<Record<string, unknown>> }>(res.data);
      setRows(
        (data.returns ?? []).map((r) => ({
          id: String(r.id),
          returnNo: String(r.returnNo ?? ''),
          status: String(r.status ?? ''),
          refundTotal: Number(r.refundTotal ?? 0),
          billNo: r.billNo != null ? String(r.billNo) : undefined,
          customerName: r.customerName != null ? String(r.customerName) : undefined,
          createdAt: String(r.createdAt ?? ''),
          requestedRefundMode:
            r.requestedRefundMode != null
              ? String(r.requestedRefundMode)
              : /Requested refund:\s*(CASH|UPI|BANK)/i.exec(String(r.notes ?? ''))?.[1] ?? null,
          notes: r.notes != null ? String(r.notes) : null,
        })),
      );
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [branch?.id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const approve = (row: ReturnRow) => {
    if (!canApproveRefund) {
      Alert.alert('Accounts approval', 'Only branch manager or accounts can approve refunds.');
      return;
    }
    const suggested = row.requestedRefundMode?.toUpperCase() === 'UPI' ? 'UPI' : 'CASH';
    Alert.alert('Approve refund', `${row.returnNo} · ${formatInr(row.refundTotal)}`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: `Cash${suggested === 'CASH' ? ' ✓' : ''}`,
        onPress: () => void doApprove(row.id, 'CASH'),
      },
      {
        text: `UPI${suggested === 'UPI' ? ' ✓' : ''}`,
        onPress: () => void doApprove(row.id, 'UPI'),
      },
    ]);
  };

  const doApprove = async (returnId: string, mode: string) => {
    try {
      await manufacturingApi.approveRetailSaleReturn(returnId, { refundMode: mode });
      Alert.alert('Refunded', 'Stock restored and cash book updated.');
      void load();
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not approve');
    }
  };

  const submitReject = async () => {
    if (!rejectRow) return;
    const reason = rejectReason.trim();
    if (reason.length < 3) {
      Alert.alert('Reason required', 'Enter at least 3 characters.');
      return;
    }
    try {
      await manufacturingApi.rejectRetailSaleReturn(rejectRow.id, reason);
      setRejectRow(null);
      setRejectReason('');
      void load();
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not reject');
    }
  };

  if (!branch) return <LoadingState message="No branch" />;
  if (loading && !rows.length) return <LoadingState message="Loading returns…" />;

  return (
    <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <SaleStepChrome step="payment" onBack={() => navigation.goBack()} />
      <FlatList
        data={rows}
        keyExtractor={(r) => r.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl }}
        ListHeaderComponent={
          <Text style={{ fontWeight: '800', fontSize: 15, color: TRADE_DESK.text, marginBottom: spacing.md }}>
            Pending refunds ({rows.length})
          </Text>
        }
        ListEmptyComponent={
          <Text style={{ textAlign: 'center', color: TRADE_DESK.muted, marginTop: spacing.xl }}>
            No pending sale returns.
          </Text>
        }
        renderItem={({ item }) => (
          <View
            style={{
              backgroundColor: TRADE_DESK.surface,
              borderRadius: 14,
              padding: spacing.md,
              marginBottom: spacing.sm,
              borderWidth: 1,
              borderColor: TRADE_DESK.border,
            }}
          >
            <Text style={{ fontWeight: '800', color: TRADE_DESK.text }}>{item.returnNo}</Text>
            <Text style={{ color: TRADE_DESK.muted, marginTop: 4, fontSize: 13 }}>
              Bill {item.billNo ?? '—'} · {item.customerName ?? 'Walk-in'}
            </Text>
            <Text style={{ fontWeight: '800', color: TRADE_DESK.forest, marginTop: 8, fontSize: 18 }}>
              {formatInr(item.refundTotal)}
            </Text>
            {item.requestedRefundMode ? (
              <Text style={{ fontSize: 12, color: TRADE_DESK.muted, marginTop: 4 }}>
                Requested: {item.requestedRefundMode} refund
              </Text>
            ) : null}
            {canApproveRefund ? (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <Pressable
                  onPress={() => approve(item)}
                  style={{
                    flex: 1,
                    backgroundColor: TRADE_DESK.forest,
                    borderRadius: 10,
                    paddingVertical: 12,
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ color: '#fff', fontWeight: '800' }}>Approve refund</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setRejectRow(item);
                    setRejectReason('');
                  }}
                  style={{
                    paddingHorizontal: 16,
                    borderRadius: 10,
                    paddingVertical: 12,
                    borderWidth: 1,
                    borderColor: TRADE_DESK.alert,
                  }}
                >
                  <Text style={{ color: TRADE_DESK.alert, fontWeight: '800' }}>Reject</Text>
                </Pressable>
              </View>
            ) : (
              <Text style={{ marginTop: 8, fontSize: 12, color: TRADE_DESK.muted }}>
                Waiting for accounts / manager approval on web or app.
              </Text>
            )}
          </View>
        )}
      />
      <Modal visible={rejectRow != null} transparent animationType="fade">
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.45)',
            justifyContent: 'center',
            padding: spacing.lg,
          }}
        >
          <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: spacing.lg }}>
            <Text style={{ fontWeight: '800', fontSize: 16 }}>Reject {rejectRow?.returnNo}</Text>
            <TextInput
              value={rejectReason}
              onChangeText={setRejectReason}
              placeholder="Reason for rejection"
              multiline
              style={{
                marginTop: 12,
                borderWidth: 1,
                borderColor: TRADE_DESK.border,
                borderRadius: 10,
                padding: 12,
                minHeight: 80,
              }}
            />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
              <Pressable
                onPress={() => setRejectRow(null)}
                style={{ flex: 1, padding: 12, alignItems: 'center' }}
              >
                <Text style={{ fontWeight: '700' }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => void submitReject()}
                style={{
                  flex: 1,
                  backgroundColor: TRADE_DESK.alert,
                  borderRadius: 10,
                  padding: 12,
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: '#fff', fontWeight: '800' }}>Reject</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
