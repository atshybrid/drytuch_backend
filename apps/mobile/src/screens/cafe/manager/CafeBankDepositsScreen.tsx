import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Button, Snackbar, Text, TextInput, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../../lib/api';
import { formatInr } from '../../../lib/format';
import { todayIst } from '../../../lib/cafe-date-ist';
import { cafeCanBankTreasury, cafeCanCashApprove, cafeCanCashManage } from '../../../lib/cafe-permissions';
import { useAuth } from '../../../lib/auth-context';
import { unwrapData } from '../../../lib/unwrap';
import {
  CafeFinanceCompactHeader,
  CafeFinanceDivider,
  CafeFinanceFilterChip,
  CafeFinanceListRow,
  CafeFinanceStickyBar,
} from '../../../components/cafe/finance/CafeFinanceUi';
import { fmtFinanceDay } from '../../../lib/cafe-finance-format';
import { LoadingState } from '../../../components/ui';
import { RefreshControl } from '../../../components/ui/AppScreen';

type Filter = 'all' | 'pending' | 'verified' | 'rejected';

export function CafeBankDepositsScreen() {
  const { user } = useAuth();
  const navigation = useNavigation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const canBank = cafeCanBankTreasury(user);
  const canManage = cafeCanCashManage(user);
  const canApprove = cafeCanCashApprove(user);

  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [accounts, setAccounts] = useState<Array<{ id: string; label: string; bankName: string; isDefault: boolean }>>([]);
  const [bankAccountId, setBankAccountId] = useState('');
  const [ref, setRef] = useState('');
  const [saving, setSaving] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!canBank) return;
    setLoading(true);
    try {
      const [depRes, accRes] = await Promise.all([
        cafeApi.listBankDeposits(),
        cafeApi.listBankAccounts(),
      ]);
      setRows(unwrapData<{ deposits?: Array<Record<string, unknown>> }>(depRes.data).deposits ?? []);
      const acc = unwrapData<{ accounts?: Array<{ id: string; label: string; bankName: string; isDefault: boolean }> }>(
        accRes.data,
      ).accounts ?? [];
      setAccounts(acc);
      if (!bankAccountId && acc.length) {
        setBankAccountId(acc.find((a) => a.isDefault)?.id ?? acc[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [canBank, bankAccountId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const summary = useMemo(() => {
    const d = todayIst();
    let today = 0;
    let pending = 0;
    for (const row of rows) {
      const amt = Number(row.amount ?? 0);
      if (String(row.depositDate ?? '').slice(0, 10) === d && row.status === 'VERIFIED') today += amt;
      if (row.status === 'SUBMITTED') pending += amt;
    }
    return { today, pending };
  }, [rows]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      const st = String(r.status ?? '').toUpperCase();
      if (filter === 'pending') return st === 'SUBMITTED';
      if (filter === 'verified') return st === 'VERIFIED' || st === 'APPROVED';
      if (filter === 'rejected') return st === 'REJECTED';
      return true;
    });
  }, [rows, filter]);

  if (!canBank) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background, padding: 24 }}>
        <CafeFinanceCompactHeader title="Bank deposits" />
        <Text style={{ marginTop: 16, color: theme.colors.onSurfaceVariant }}>Bank deposits are owner-only.</Text>
        <Button mode="contained" style={{ marginTop: 16, borderRadius: 10 }} onPress={() => navigation.goBack()}>Go back</Button>
      </View>
    );
  }

  async function create() {
    const a = Number(amount);
    if (!bankAccountId || !a) return;
    setSaving(true);
    try {
      await cafeApi.createBankDeposit({
        amount: a,
        bankAccountId,
        depositDate: todayIst(),
        referenceNo: ref.trim() || undefined,
        idempotencyKey: `dep-${Date.now()}`,
      });
      setOpen(false);
      setAmount('');
      setRef('');
      await load();
      setSnack('Deposit submitted');
    } finally {
      setSaving(false);
    }
  }

  if (loading && !rows.length) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <CafeFinanceCompactHeader title="Bank deposits" subtitle="Cash moved to bank" />
        <LoadingState />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <CafeFinanceCompactHeader
        title="Bank deposits"
        subtitle={`Today ${formatInr(summary.today)} · Pending ${formatInr(summary.pending)}`}
      />
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 10 }}>
        {(['all', 'pending', 'verified', 'rejected'] as Filter[]).map((f) => (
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
        ItemSeparatorComponent={() => <CafeFinanceDivider inset={16} />}
        renderItem={({ item }) => (
          <CafeFinanceListRow
            icon="bank"
            iconTint="#dbeafe"
            title={String(item.bankName)}
            subtitle={String(item.referenceNo ?? '—')}
            meta={fmtFinanceDay(String(item.depositDate))}
            amount={formatInr(Number(item.amount ?? 0))}
            status={String(item.status ?? '')}
            onPress={() => {
              if (!canApprove) return;
              const id = String(item.id);
              if (item.status === 'SUBMITTED') void cafeApi.approveBankDeposit(id).then(load);
              else if (item.status === 'APPROVED') void cafeApi.verifyBankDeposit(id).then(load);
            }}
          />
        )}
      />
      {canManage ? <CafeFinanceStickyBar label="+ New bank deposit" onPress={() => setOpen(true)} /> : null}

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.4)' }} onPress={() => setOpen(false)} />
          <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 20, paddingBottom: insets.bottom + 16 }}>
            <Text style={{ fontSize: 18, fontWeight: '800' }}>New bank deposit</Text>
            {accounts.length === 0 ? (
              <Text style={{ marginTop: 12, color: theme.colors.error }}>
                Add a bank account under Finance → Bank accounts first.
              </Text>
            ) : (
              <View style={{ marginTop: 12, gap: 6 }}>
                {accounts.map((acc) => (
                  <Pressable
                    key={acc.id}
                    onPress={() => setBankAccountId(acc.id)}
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      borderWidth: 2,
                      borderColor: bankAccountId === acc.id ? '#78350f' : theme.colors.outlineVariant,
                    }}
                  >
                    <Text style={{ fontWeight: '800' }}>{acc.label}</Text>
                    <Text style={{ fontSize: 12, opacity: 0.65 }}>{acc.bankName}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            <TextInput label="Amount (₹)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" mode="outlined" style={{ marginTop: 8 }} />
            <TextInput label="Reference / UTR" value={ref} onChangeText={setRef} mode="outlined" style={{ marginTop: 8 }} />
            <Button mode="contained" loading={saving} onPress={() => void create()} style={{ marginTop: 16, borderRadius: 10 }}>
              Submit deposit
            </Button>
          </View>
        </View>
      </Modal>
      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={2500}>{snack}</Snackbar>
    </View>
  );
}
