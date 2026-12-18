import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { useBranchTreasuryPostScope } from '../../hooks/use-branch-treasury-scope';
import { unwrapData } from '../../lib/unwrap';
import { PrimaryButton } from '../../components/ui';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';

type Dir = 'IN' | 'OUT';
type Acc = 'CASH' | 'BANK' | 'UPI';

export function BranchRecordVoucherScreen() {
  const navigation = useNavigation();
  const { branch } = useBranch();
  const { retailBranchId, legalEntityId } = useBranchTreasuryPostScope();
  const [direction, setDirection] = useState<Dir>('IN');
  const [account, setAccount] = useState<Acc>('CASH');
  const [amount, setAmount] = useState('');
  const [narration, setNarration] = useState('');
  const [bankAccountId, setBankAccountId] = useState<string | null>(null);
  const [banks, setBanks] = useState<Array<{ id: string; label: string }>>([]);
  const [busy, setBusy] = useState(false);

  const loadBanks = useCallback(async () => {
    if (!retailBranchId) return;
    try {
      const res = await manufacturingApi.listTreasuryBankAccountsForBranch(retailBranchId);
      const data = unwrapData<{ accounts?: Array<{ id: string; label: string }> }>(res.data);
      const list = data.accounts ?? [];
      setBanks(list);
      setBankAccountId(list[0]?.id ?? null);
    } catch {
      setBanks([]);
    }
  }, [retailBranchId]);

  React.useEffect(() => {
    if (account === 'BANK') void loadBanks();
  }, [account, loadBanks]);

  const submit = async () => {
    if (!retailBranchId) {
      Alert.alert('Branch required', 'Open from branch finance desk.');
      return;
    }
    const n = Number(amount.replace(/,/g, ''));
    if (!n || n <= 0) {
      Alert.alert('Amount', 'Enter a valid amount.');
      return;
    }
    if (narration.trim().length < 3) {
      Alert.alert('Narration', 'Describe this receipt or payment (min 3 characters).');
      return;
    }
    setBusy(true);
    try {
      await manufacturingApi.createTreasuryVoucher({
        direction,
        account,
        amount: n,
        narration: narration.trim(),
        retailBranchId,
        legalEntityId,
        bankAccountId: account === 'BANK' ? bankAccountId ?? undefined : undefined,
      });
      Alert.alert('Posted', direction === 'IN' ? 'Receipt recorded.' : 'Payment recorded.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (e: unknown) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not post voucher');
    } finally {
      setBusy(false);
    }
  };

  const Chip = ({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) => (
    <Text
      onPress={onPress}
      style={{
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        marginRight: 8,
        marginBottom: 8,
        fontWeight: '700',
        backgroundColor: active ? TRADE_DESK.primary : TRADE_DESK.card,
        color: active ? '#fff' : TRADE_DESK.text,
        borderWidth: 1,
        borderColor: TRADE_DESK.border,
      }}
    >
      {label}
    </Text>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: TRADE_DESK.bg }} contentContainerStyle={{ padding: spacing.lg }}>
      <Text style={{ color: TRADE_DESK.muted, marginBottom: spacing.md }}>
        {branch?.name} — posts to branch cash book (adjustment). Sales & expenses use their own flows.
      </Text>

      <Text style={labelStyle}>Type</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        <Chip label="Receipt" active={direction === 'IN'} onPress={() => setDirection('IN')} />
        <Chip label="Payment" active={direction === 'OUT'} onPress={() => setDirection('OUT')} />
      </View>

      <Text style={labelStyle}>Account</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {(['CASH', 'BANK', 'UPI'] as Acc[]).map((a) => (
          <Chip key={a} label={a} active={account === a} onPress={() => setAccount(a)} />
        ))}
      </View>

      {account === 'BANK' && banks.length > 0 ? (
        <>
          <Text style={labelStyle}>Bank</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {banks.map((b) => (
              <Chip
                key={b.id}
                label={b.label}
                active={bankAccountId === b.id}
                onPress={() => setBankAccountId(b.id)}
              />
            ))}
          </View>
        </>
      ) : null}

      <Text style={labelStyle}>Amount (₹)</Text>
      <TextInput
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        style={inputStyle}
        placeholder="0.00"
      />

      <Text style={labelStyle}>Narration</Text>
      <TextInput
        value={narration}
        onChangeText={setNarration}
        style={[inputStyle, { minHeight: 80 }]}
        multiline
        placeholder="Reason for this entry"
      />

      <PrimaryButton onPress={submit} disabled={busy} style={{ marginTop: spacing.lg }}>
        {busy ? 'Posting…' : direction === 'IN' ? 'Post receipt' : 'Post payment'}
      </PrimaryButton>
    </ScrollView>
  );
}

const labelStyle = {
  fontSize: 11,
  fontWeight: '700' as const,
  textTransform: 'uppercase' as const,
  color: TRADE_DESK.muted,
  marginTop: spacing.md,
  marginBottom: 6,
};

const inputStyle = {
  borderWidth: 1,
  borderColor: TRADE_DESK.border,
  borderRadius: 12,
  padding: 12,
  backgroundColor: TRADE_DESK.card,
  fontSize: 16,
};
