import React, { useCallback, useMemo, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Portal, Dialog, Text, TextInput, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { formatInr } from '../../../lib/format';
import { CafeStackParamList } from '../../../navigation/types';
import { cafeCanCashApprove } from '../../../lib/cafe-permissions';
import { useAuth } from '../../../lib/auth-context';
import {
  CafeFinanceCompactHeader,
  CafeFinanceStatusBadge,
  CafeReconRow,
} from '../../../components/cafe/finance/CafeFinanceUi';
import { fmtFinanceDate } from '../../../lib/cafe-finance-format';
import { LoadingState } from '../../../components/ui';

export function CafeHandoverDetailScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<CafeStackParamList, 'CafeHandoverDetail'>>();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { user } = useAuth();
  const canApprove = cafeCanCashApprove(user);
  const handoverId = route.params.handoverId;

  const [loading, setLoading] = useState(true);
  const [row, setRow] = useState<Record<string, unknown> | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [receivedCash, setReceivedCash] = useState('');
  const [receiveNotes, setReceiveNotes] = useState('');
  const [acting, setActing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cafeApi.listCashHandovers();
      const list = unwrapData<{ handovers?: Array<Record<string, unknown>> }>(res.data).handovers ?? [];
      const found = list.find((h) => String(h.id) === handoverId) ?? null;
      setRow(found);
      if (found) {
        setReceivedCash((prev) => (prev ? prev : String(found.actualCash ?? '')));
      }
    } finally {
      setLoading(false);
    }
  }, [handoverId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const diff = Number(row?.difference ?? 0);
  const pending = String(row?.status ?? '') === 'SUBMITTED';
  const stage = String(row?.handoverStage ?? '');
  const needsReceive = pending && stage === 'AWAITING_RECEIVE';
  const needsClear = pending && stage === 'AWAITING_CLEAR';
  const legacyPending = pending && !stage;

  const title = useMemo(() => {
    const isCounter =
      row?.settlementType === 'COUNTER_SETTLEMENT' || Boolean(row?.sessionId);
    const d = String(row?.businessDate ?? '').slice(0, 10);
    if (isCounter) return d ? `Counter settlement · ${d}` : 'Counter settlement';
    return d ? `Handover · ${d}` : 'Handover';
  }, [row]);

  async function receive() {
    const amt = Number(receivedCash);
    if (!Number.isFinite(amt) || amt < 0) {
      Alert.alert('Invalid amount', 'Enter cash received from biller.');
      return;
    }
    setActing(true);
    try {
      await cafeApi.receiveCashHandover(handoverId, {
        receivedCash: amt,
        managerNotes: receiveNotes.trim() || undefined,
      });
      await load();
    } catch (e) {
      Alert.alert('Could not record receipt', e instanceof Error ? e.message : 'Try again');
    } finally {
      setActing(false);
    }
  }

  async function approve() {
    Alert.alert(
      'Clear to office cash?',
      'This posts verified cash from uncleared to cleared company cash.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Approve',
          onPress: () => {
            setActing(true);
            void cafeApi
              .approveCashHandover(handoverId)
              .then(() => navigation.goBack())
              .catch((e: unknown) => {
                Alert.alert(
                  'Approve failed',
                  e instanceof Error ? e.message : 'Confirm cash received first.',
                );
              })
              .finally(() => setActing(false));
          },
        },
      ],
    );
  }

  async function reject() {
    if (!rejectReason.trim()) return;
    setActing(true);
    try {
      await cafeApi.rejectCashHandover(handoverId, rejectReason.trim());
      setRejectOpen(false);
      navigation.goBack();
    } finally {
      setActing(false);
    }
  }

  if (loading && !row) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <CafeFinanceCompactHeader title="Handover" />
        <LoadingState />
      </View>
    );
  }

  if (!row) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <CafeFinanceCompactHeader title="Handover" />
        <Text style={{ padding: 24 }}>Record not found.</Text>
      </View>
    );
  }

  const showActions = canApprove && pending;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <CafeFinanceCompactHeader
        title={title}
        right={<CafeFinanceStatusBadge status={String(row.status ?? '')} />}
      />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + (showActions ? 120 : 24) }}>
        {needsReceive ? (
          <View
            style={{
              marginBottom: 12,
              padding: 12,
              borderRadius: 10,
              backgroundColor: '#fff7ed',
              borderWidth: 1,
              borderColor: '#fdba74',
            }}
          >
            <Text style={{ fontWeight: '800', color: '#c2410c' }}>Cash to receive</Text>
            <Text style={{ marginTop: 4, fontSize: 13, color: '#9a3412' }}>
              Biller submitted settlement. Count physical cash before clearing to office cash.
            </Text>
          </View>
        ) : null}
        {needsClear ? (
          <View style={{ marginBottom: 12, padding: 12, borderRadius: 10, backgroundColor: '#ecfdf5' }}>
            <Text style={{ fontWeight: '800', color: '#047857' }}>Received · awaiting clear</Text>
            <Text style={{ marginTop: 4, fontSize: 13 }}>
              Received {formatInr(Number(row.receivedCash ?? 0))} at{' '}
              {fmtFinanceDate(String(row.receivedAt ?? ''))}
            </Text>
          </View>
        ) : null}
        <Text style={{ fontSize: 13, color: theme.colors.onSurfaceVariant, marginBottom: 12 }}>
          Submitted {fmtFinanceDate(String(row.submittedAt ?? ''))}
        </Text>
        <View
          style={{
            padding: 16,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: theme.colors.outlineVariant,
            backgroundColor: theme.colors.surface,
          }}
        >
          <Text style={{ fontSize: 13, fontWeight: '800', marginBottom: 12 }}>Cash reconciliation</Text>
          <CafeReconRow label="Opening cash" value={formatInr(Number(row.openingCash ?? 0))} />
          <CafeReconRow label="Cash sales" value={formatInr(Number(row.cashSales ?? 0))} />
          <CafeReconRow label="Cash expenses" value={`− ${formatInr(Number(row.cashExpenses ?? 0))}`} />
          <CafeReconRow label="Expected cash" value={formatInr(Number(row.expectedCash ?? 0))} />
          <CafeReconRow label="Actual cash (biller)" value={formatInr(Number(row.actualCash ?? 0))} />
          <View style={{ height: 1, backgroundColor: theme.colors.outlineVariant, marginVertical: 8 }} />
          <CafeReconRow
            label="Difference"
            value={formatInr(diff)}
            emphasis
            tone={Math.abs(diff) < 0.01 ? 'ok' : 'warn'}
          />
        </View>
        {needsReceive && canApprove ? (
          <View style={{ marginTop: 16, gap: 8 }}>
            <Text style={{ fontSize: 13, fontWeight: '800' }}>Manager verification</Text>
            <TextInput
              label="Cash received (₹)"
              value={receivedCash}
              onChangeText={setReceivedCash}
              keyboardType="decimal-pad"
              mode="outlined"
            />
            <TextInput
              label="Notes (optional)"
              value={receiveNotes}
              onChangeText={setReceiveNotes}
              mode="outlined"
            />
          </View>
        ) : null}
        {row.explanation ? (
          <View style={{ marginTop: 16 }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: theme.colors.onSurfaceVariant }}>Biller notes</Text>
            <Text style={{ marginTop: 6, fontSize: 14, lineHeight: 20 }}>{String(row.explanation)}</Text>
          </View>
        ) : null}
      </ScrollView>
      {showActions ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            paddingHorizontal: 16,
            paddingTop: 10,
            paddingBottom: insets.bottom + 10,
            borderTopWidth: 1,
            borderTopColor: theme.colors.outlineVariant,
            backgroundColor: theme.colors.background,
            gap: 8,
          }}
        >
          {needsReceive || legacyPending ? (
            <Button mode="contained" loading={acting} onPress={() => void receive()} icon="cash-register">
              Confirm cash received
            </Button>
          ) : null}
          {needsClear || (legacyPending && row.receivedAt) ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button mode="outlined" textColor="#b91c1c" style={{ flex: 1 }} onPress={() => setRejectOpen(true)}>
                Reject
              </Button>
              <Button mode="contained" loading={acting} style={{ flex: 1 }} onPress={() => void approve()}>
                Clear to office cash
              </Button>
            </View>
          ) : null}
          {(needsReceive || legacyPending) && !needsClear ? (
            <Button mode="text" textColor="#b91c1c" onPress={() => setRejectOpen(true)}>Reject</Button>
          ) : null}
        </View>
      ) : null}
      <Portal>
        <Dialog visible={rejectOpen} onDismiss={() => setRejectOpen(false)}>
          <Dialog.Title>Reject handover</Dialog.Title>
          <Dialog.Content>
            <TextInput label="Reason" value={rejectReason} onChangeText={setRejectReason} mode="outlined" multiline />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setRejectOpen(false)}>Cancel</Button>
            <Button loading={acting} onPress={() => void reject()}>Reject</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}
