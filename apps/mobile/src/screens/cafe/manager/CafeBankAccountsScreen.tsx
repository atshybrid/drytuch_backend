import React, { useCallback, useState } from 'react';
import { FlatList, Modal, Pressable, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Button, Snackbar, Switch, Text, TextInput, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { formatInr } from '../../../lib/format';
import { cafeCanCashManage } from '../../../lib/cafe-permissions';
import { useAuth } from '../../../lib/auth-context';
import {
  CafeFinanceCompactHeader,
  CafeFinanceDivider,
  CafeFinanceListRow,
  CafeFinanceStickyBar,
} from '../../../components/cafe/finance/CafeFinanceUi';
import { LoadingState } from '../../../components/ui';
import { RefreshControl } from '../../../components/ui/AppScreen';

type BankAccount = {
  id: string;
  label: string;
  bankName: string;
  accountNoMasked?: string | null;
  upiId?: string | null;
  isDefault: boolean;
  ledgerBalance?: number;
};

export function CafeBankAccountsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const canManage = cafeCanCashManage(user);

  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [open, setOpen] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState<BankAccount | null>(null);
  const [ledgerRows, setLedgerRows] = useState<Array<Record<string, unknown>>>([]);
  const [ledgerBal, setLedgerBal] = useState(0);
  const [label, setLabel] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNo, setAccountNo] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [upiId, setUpiId] = useState('');
  const [isDefault, setIsDefault] = useState(true);
  const [saving, setSaving] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cafeApi.listBankAccounts();
      const data = unwrapData<{ accounts?: BankAccount[] }>(res.data);
      setAccounts(data.accounts ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function openLedger(acc: BankAccount) {
    setLedgerOpen(acc);
    const res = await cafeApi.bankAccountLedger(acc.id);
    const data = unwrapData<{ balance?: number; entries?: Array<Record<string, unknown>> }>(res.data);
    setLedgerBal(Number(data.balance ?? 0));
    setLedgerRows(data.entries ?? []);
  }

  async function create() {
    if (!label.trim() || !bankName.trim()) return;
    setSaving(true);
    try {
      await cafeApi.createBankAccount({
        label: label.trim(),
        bankName: bankName.trim(),
        accountNo: accountNo.trim() || undefined,
        ifsc: ifsc.trim() || undefined,
        upiId: upiId.trim() || undefined,
        isDefault,
      });
      setOpen(false);
      setLabel('');
      setBankName('');
      setAccountNo('');
      setIfsc('');
      setUpiId('');
      await load();
      setSnack('Bank account saved — UPI/card sales will credit this ledger');
    } finally {
      setSaving(false);
    }
  }

  if (loading && !accounts.length) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <CafeFinanceCompactHeader title="Bank accounts" subtitle="One-time setup · UPI linked" />
        <LoadingState />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <CafeFinanceCompactHeader
        title="Bank accounts"
        subtitle="UPI & card sales, deposits, and bank expenses post here"
      />
      {accounts.length === 0 ? (
        <Text style={{ padding: 20, color: theme.colors.onSurfaceVariant, lineHeight: 20 }}>
          Add your cafe bank account once. Link the UPI ID you collect on. Cash deposits to bank and UPI/card bills
          will update this ledger (credits & debits).
        </Text>
      ) : null}
      <FlatList
        data={accounts}
        keyExtractor={(a) => a.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        contentContainerStyle={{ paddingBottom: insets.bottom + (canManage ? 72 : 16) }}
        ItemSeparatorComponent={() => <CafeFinanceDivider inset={16} />}
        renderItem={({ item }) => (
          <CafeFinanceListRow
            icon="bank"
            iconTint="#dbeafe"
            title={item.label}
            subtitle={[item.bankName, item.accountNoMasked, item.upiId ? `UPI ${item.upiId}` : '']
              .filter(Boolean)
              .join(' · ')}
            meta={item.isDefault ? 'Default' : ' '}
            amount={formatInr(Number(item.ledgerBalance ?? 0))}
            onPress={() => void openLedger(item)}
          />
        )}
      />
      {canManage ? <CafeFinanceStickyBar label="+ Add bank account" onPress={() => setOpen(true)} /> : null}

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.4)' }} onPress={() => setOpen(false)} />
          <View
            style={{
              backgroundColor: '#fff',
              borderTopLeftRadius: 16,
              borderTopRightRadius: 16,
              padding: 20,
              paddingBottom: insets.bottom + 16,
            }}
          >
            <Text style={{ fontSize: 18, fontWeight: '800' }}>Bank account</Text>
            <TextInput label="Label" value={label} onChangeText={setLabel} mode="outlined" style={{ marginTop: 12 }} />
            <TextInput label="Bank name" value={bankName} onChangeText={setBankName} mode="outlined" style={{ marginTop: 8 }} />
            <TextInput label="Account no." value={accountNo} onChangeText={setAccountNo} mode="outlined" style={{ marginTop: 8 }} />
            <TextInput label="IFSC" value={ifsc} onChangeText={setIfsc} mode="outlined" style={{ marginTop: 8 }} />
            <TextInput label="UPI ID (VPA)" value={upiId} onChangeText={setUpiId} mode="outlined" style={{ marginTop: 8 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 8 }}>
              <Switch value={isDefault} onValueChange={setIsDefault} />
              <Text>Default for UPI/card & bank payments</Text>
            </View>
            <Button mode="contained" loading={saving} onPress={() => void create()} style={{ marginTop: 16, borderRadius: 10 }}>
              Save account
            </Button>
          </View>
        </View>
      </Modal>

      <Modal visible={!!ledgerOpen} transparent animationType="slide" onRequestClose={() => setLedgerOpen(null)}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.4)' }} onPress={() => setLedgerOpen(null)} />
          <View
            style={{
              maxHeight: '75%',
              backgroundColor: '#fff',
              borderTopLeftRadius: 16,
              borderTopRightRadius: 16,
              padding: 20,
              paddingBottom: insets.bottom + 16,
            }}
          >
            <Text style={{ fontSize: 18, fontWeight: '800' }}>{ledgerOpen?.label}</Text>
            <Text style={{ marginTop: 4, fontWeight: '800', fontSize: 22 }}>{formatInr(ledgerBal)}</Text>
            <Text style={{ marginTop: 12, fontWeight: '700', opacity: 0.6 }}>Recent entries</Text>
            <FlatList
              data={ledgerRows}
              keyExtractor={(r) => String(r.id)}
              style={{ marginTop: 8 }}
              renderItem={({ item }) => {
                const amt = Number(item.amount ?? 0);
                return (
                  <View style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#eee' }}>
                    <Text style={{ fontWeight: '700' }}>{String(item.entryType ?? '')}</Text>
                    <Text style={{ fontSize: 12, opacity: 0.6 }}>{String(item.businessDate ?? '')}</Text>
                    <Text style={{ fontWeight: '800', color: amt >= 0 ? '#15803d' : '#b91c1c', marginTop: 4 }}>
                      {amt >= 0 ? '+' : ''}{formatInr(amt)}
                    </Text>
                  </View>
                );
              }}
            />
            <Button onPress={() => setLedgerOpen(null)} style={{ marginTop: 8 }}>Close</Button>
          </View>
        </View>
      </Modal>

      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)}>{snack}</Snackbar>
    </View>
  );
}
