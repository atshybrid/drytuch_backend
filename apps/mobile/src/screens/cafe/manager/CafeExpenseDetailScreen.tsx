import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Icon, Portal, Dialog, Text, TextInput, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { formatInr } from '../../../lib/format';
import { CafeStackParamList } from '../../../navigation/types';
import { cafeCanExpenseApprove } from '../../../lib/cafe-permissions';
import { useAuth } from '../../../lib/auth-context';
import {
  CafeFinanceCompactHeader,
  CafeFinanceStatusBadge,
  CafeReconRow,
} from '../../../components/cafe/finance/CafeFinanceUi';
import { expenseCategoryIcon, expenseCategoryTint } from '../../../lib/cafe-expense-categories';
import { fmtFinanceDate, financeStatusLabel } from '../../../lib/cafe-finance-format';
import { LoadingState } from '../../../components/ui';

export function CafeExpenseDetailScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<CafeStackParamList, 'CafeExpenseDetail'>>();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { user } = useAuth();
  const canApprove = cafeCanExpenseApprove(user);
  const expenseId = route.params.expenseId;

  const [loading, setLoading] = useState(true);
  const [row, setRow] = useState<Record<string, unknown> | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [acting, setActing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cafeApi.listExpenses();
      const list = unwrapData<{ expenses?: Array<Record<string, unknown>> }>(res.data).expenses ?? [];
      setRow(list.find((e) => String(e.id) === expenseId) ?? null);
    } finally {
      setLoading(false);
    }
  }, [expenseId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const pending = String(row?.status ?? '') === 'SUBMITTED';
  const category = String(row?.category ?? 'Expense');

  async function approve() {
    Alert.alert('Approve expense?', 'This will post to branch cash if paid in cash.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Approve',
        onPress: () => {
          setActing(true);
          void cafeApi.approveExpense(expenseId).then(() => navigation.goBack()).finally(() => setActing(false));
        },
      },
    ]);
  }

  async function reject() {
    if (!rejectReason.trim()) return;
    setActing(true);
    try {
      await cafeApi.rejectExpense(expenseId, rejectReason.trim());
      setRejectOpen(false);
      navigation.goBack();
    } finally {
      setActing(false);
    }
  }

  if (loading && !row) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <CafeFinanceCompactHeader title="Expense" />
        <LoadingState />
      </View>
    );
  }

  if (!row) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <CafeFinanceCompactHeader title="Expense" />
        <Text style={{ padding: 24 }}>Expense not found.</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <CafeFinanceCompactHeader
        title={category}
        subtitle={formatInr(Number(row.amount ?? 0))}
        right={<CafeFinanceStatusBadge status={String(row.status ?? '')} />}
      />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + (pending && canApprove ? 88 : 24) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 10,
              backgroundColor: expenseCategoryTint(category),
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon source={expenseCategoryIcon(category)} size={22} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '800' }}>{category}</Text>
            <Text style={{ fontSize: 13, color: theme.colors.onSurfaceVariant }}>{String(row.vendor ?? '—')}</Text>
          </View>
        </View>
        <View style={{ padding: 16, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.outlineVariant }}>
          <CafeReconRow label="Amount" value={formatInr(Number(row.amount ?? 0))} emphasis />
          <CafeReconRow label="Payment" value={String(row.paymentMethod ?? '—')} />
          <CafeReconRow label="Date" value={fmtFinanceDate(String(row.expenseDate ?? ''))} />
          <CafeReconRow label="Status" value={financeStatusLabel(String(row.status ?? ''))} />
        </View>
        {row.notes ? (
          <View style={{ marginTop: 16 }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: theme.colors.onSurfaceVariant }}>Notes</Text>
            <Text style={{ marginTop: 6, lineHeight: 20 }}>{String(row.notes)}</Text>
          </View>
        ) : null}
        {row.submittedAt ? (
          <View style={{ marginTop: 16 }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: theme.colors.onSurfaceVariant }}>Submitted</Text>
            <Text style={{ marginTop: 4 }}>{fmtFinanceDate(String(row.submittedAt))}</Text>
          </View>
        ) : null}
        {row.reviewedAt ? (
          <View style={{ marginTop: 12 }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: theme.colors.onSurfaceVariant }}>
              {String(row.status) === 'REJECTED' ? 'Rejected' : 'Approved'}
            </Text>
            <Text style={{ marginTop: 4 }}>{fmtFinanceDate(String(row.reviewedAt))}</Text>
          </View>
        ) : null}
        {row.rejectionReason ? (
          <View style={{ marginTop: 12, padding: 12, borderRadius: 10, backgroundColor: '#fef2f2' }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: '#b91c1c' }}>Rejection reason</Text>
            <Text style={{ marginTop: 4, color: '#7f1d1d' }}>{String(row.rejectionReason)}</Text>
          </View>
        ) : null}
      </ScrollView>
      {pending && canApprove ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            flexDirection: 'row',
            gap: 10,
            paddingHorizontal: 16,
            paddingTop: 10,
            paddingBottom: insets.bottom + 10,
            borderTopWidth: 1,
            borderTopColor: theme.colors.outlineVariant,
            backgroundColor: theme.colors.background,
          }}
        >
          <Button mode="outlined" textColor="#b91c1c" style={{ flex: 1, borderRadius: 10 }} onPress={() => setRejectOpen(true)}>
            Reject
          </Button>
          <Button mode="contained" loading={acting} style={{ flex: 1, borderRadius: 10 }} onPress={() => void approve()}>
            Approve
          </Button>
        </View>
      ) : null}
      <Portal>
        <Dialog visible={rejectOpen} onDismiss={() => setRejectOpen(false)}>
          <Dialog.Title>Reject expense</Dialog.Title>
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
