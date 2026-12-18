import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, View } from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Snackbar, Text, TextInput, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../../lib/api';
import { formatInr } from '../../../lib/format';
import { todayIst } from '../../../lib/cafe-date-ist';
import { cafeCanExpenseApprove, cafeCanExpenseManage } from '../../../lib/cafe-permissions';
import { useAuth } from '../../../lib/auth-context';
import { unwrapData } from '../../../lib/unwrap';
import { CafeStackParamList } from '../../../navigation/types';
import { LoadingState } from '../../../components/ui';
import { RefreshControl } from '../../../components/ui/AppScreen';
import {
  CAFE_EXPENSE_CATEGORY_PRESETS,
  expenseCategoryIcon,
  expenseCategoryTint,
} from '../../../lib/cafe-expense-categories';
import {
  CafeFinanceCompactHeader,
  CafeFinanceDivider,
  CafeFinanceFilterChip,
  CafeFinanceListRow,
  CafeFinanceStickyBar,
} from '../../../components/cafe/finance/CafeFinanceUi';
import { fmtFinanceDay } from '../../../lib/cafe-finance-format';

type Filter = 'all' | 'pending' | 'approved' | 'rejected';
type PayMethod = 'CASH' | 'UPI' | 'BANK' | 'OTHER';

export function CafeExpensesScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const route = useRoute<RouteProp<CafeStackParamList, 'CafeExpenses'>>();
  const { user } = useAuth();
  const canManage = cafeCanExpenseManage(user);
  const canApprove = cafeCanExpenseApprove(user);

  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [addOpen, setAddOpen] = useState(Boolean(route.params?.openAdd));
  const [category, setCategory] = useState<string>(CAFE_EXPENSE_CATEGORY_PRESETS[0]);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PayMethod>('CASH');
  const [vendor, setVendor] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cafeApi.listExpenses();
      setRows(unwrapData<{ expenses?: Array<Record<string, unknown>> }>(res.data).expenses ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const summary = useMemo(() => {
    const d = todayIst();
    const monthPrefix = d.slice(0, 7);
    let today = 0;
    let month = 0;
    for (const e of rows) {
      if (String(e.status) === 'REJECTED' || String(e.status) === 'DRAFT') continue;
      const amt = Number(e.amount ?? 0);
      const day = String(e.expenseDate ?? '').slice(0, 10);
      if (day === d) today += amt;
      if (day.startsWith(monthPrefix)) month += amt;
    }
    return { today, month };
  }, [rows]);

  const filtered = useMemo(() => {
    return rows.filter((e) => {
      const st = String(e.status ?? '').toUpperCase();
      if (filter === 'pending') return st === 'SUBMITTED';
      if (filter === 'approved') return st === 'APPROVED';
      if (filter === 'rejected') return st === 'REJECTED';
      return true;
    });
  }, [rows, filter]);

  async function submitExpense() {
    const a = Number(amount);
    if (!a || !category) return;
    setSaving(true);
    try {
      const res = await cafeApi.createExpense({
        category,
        amount: a,
        paymentMethod: method,
        expenseDate: todayIst(),
        vendor: vendor.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      const exp = unwrapData<{ expense?: { id: string } }>(res.data).expense;
      if (exp?.id) await cafeApi.submitExpense(exp.id);
      setAddOpen(false);
      setAmount('');
      setVendor('');
      setNotes('');
      await load();
      setSnack(canApprove ? 'Expense saved' : 'Submitted for approval');
    } finally {
      setSaving(false);
    }
  }

  const submitLabel = canApprove && canManage ? 'Save expense' : 'Submit for approval';

  if (loading && !rows.length) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <CafeFinanceCompactHeader title="Expenses" subtitle="Branch petty cash" />
        <LoadingState />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <CafeFinanceCompactHeader
        title="Expenses"
        subtitle={`Today ${formatInr(summary.today)} · Month ${formatInr(summary.month)}`}
      />
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 10 }}>
        {(['all', 'pending', 'approved', 'rejected'] as Filter[]).map((f) => (
          <CafeFinanceFilterChip
            key={f}
            label={f === 'all' ? 'All' : f.charAt(0).toUpperCase() + f.slice(1)}
            selected={filter === f}
            onPress={() => setFilter(f)}
          />
        ))}
      </View>
      <FlatList
        data={filtered}
        keyExtractor={(r) => String(r.id)}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        contentContainerStyle={{ paddingBottom: insets.bottom + (canManage ? 72 : 16) }}
        ItemSeparatorComponent={() => <CafeFinanceDivider inset={68} />}
        renderItem={({ item }) => (
          <CafeFinanceListRow
            icon={expenseCategoryIcon(String(item.category))}
            iconTint={expenseCategoryTint(String(item.category))}
            title={String(item.category)}
            subtitle={String(item.vendor ?? item.notes ?? '')}
            meta={`${fmtFinanceDay(String(item.expenseDate))} · ${String(item.paymentMethod ?? '')}`}
            amount={formatInr(Number(item.amount ?? 0))}
            amountTone="out"
            status={String(item.status ?? '')}
            onPress={() => navigation.navigate('CafeExpenseDetail', { expenseId: String(item.id) })}
          />
        )}
      />
      {canManage ? (
        <CafeFinanceStickyBar label="+ Add expense" onPress={() => setAddOpen(true)} />
      ) : null}

      <Modal visible={addOpen} transparent animationType="slide" onRequestClose={() => setAddOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.4)' }} onPress={() => setAddOpen(false)} />
          <ScrollView
            style={{
              maxHeight: '88%',
              backgroundColor: '#fff',
              borderTopLeftRadius: 16,
              borderTopRightRadius: 16,
              paddingBottom: insets.bottom + 16,
            }}
            keyboardShouldPersistTaps="handled"
          >
            <View style={{ padding: 20 }}>
              <Text style={{ fontSize: 18, fontWeight: '800' }}>Add expense</Text>
              <Text style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>Petty cash from drawer or office</Text>
            </View>
            <Text style={{ marginHorizontal: 20, fontSize: 12, fontWeight: '700', color: '#64748b' }}>CATEGORY</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingVertical: 8 }}>
              {CAFE_EXPENSE_CATEGORY_PRESETS.map((c) => (
                <CafeFinanceFilterChip key={c} label={c} selected={category === c} onPress={() => setCategory(c)} />
              ))}
            </ScrollView>
            <View style={{ paddingHorizontal: 20, gap: 10 }}>
              <TextInput label="Amount (₹)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" mode="outlined" />
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#64748b' }}>PAYMENT METHOD</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {(['CASH', 'UPI', 'BANK', 'OTHER'] as PayMethod[]).map((m) => (
                  <CafeFinanceFilterChip key={m} label={m} selected={method === m} onPress={() => setMethod(m)} />
                ))}
              </View>
              <TextInput label="Vendor / paid to" value={vendor} onChangeText={setVendor} mode="outlined" />
              <TextInput label="Notes" value={notes} onChangeText={setNotes} mode="outlined" multiline />
              <Text style={{ fontSize: 22, fontWeight: '800', marginTop: 8 }}>{formatInr(Number(amount) || 0)}</Text>
              <Button mode="contained" loading={saving} onPress={() => void submitExpense()} style={{ borderRadius: 10, marginTop: 8 }}>
                {submitLabel}
              </Button>
            </View>
          </ScrollView>
        </View>
      </Modal>
      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={2500}>{snack}</Snackbar>
    </View>
  );
}
