import React, { useState } from 'react';
import { Alert, Text, TextInput, View } from 'react-native';
import { HrmScreenHeader } from '../../components/branch-hrm-ui';
import { tradeDeskScreenStyle, TRADE_DESK } from '../../components/branch-trade-dashboard-ui';
import { PrimaryButton, Screen } from '../../components/ui';
import { manufacturingApi } from '../../lib/api';
import { useFieldDesk } from '../../lib/field-context';
import { todayIso } from '../../lib/format';
import { spacing } from '../../theme/design-tokens';

export function FieldCashHandoverScreen() {
  const { refresh } = useFieldDesk();
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const n = Number(amount.replace(/,/g, ''));
    if (!Number.isFinite(n) || n <= 0) {
      Alert.alert('Amount', 'Enter a valid cash amount.');
      return;
    }
    setBusy(true);
    try {
      await manufacturingApi.fieldSubmitCashHandover({
        businessDate: todayIso(),
        amountInr: n,
        notes: notes.trim() || undefined,
      });
      Alert.alert('Submitted', 'Accounts will verify, then owner will sign off.');
      await refresh();
      setAmount('');
      setNotes('');
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not submit');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll style={tradeDeskScreenStyle()}>
      <HrmScreenHeader title="Cash handover" subtitle="Every deposit needs accounts + owner approval" />
      <View style={{ padding: spacing.lg, gap: spacing.md }}>
        <Text style={{ color: TRADE_DESK.muted, lineHeight: 20 }}>
          Physical cash collected in the field is deposited to your company (or child unit) cash account after
          accountant and owner approval.
        </Text>
        <Text style={{ fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted }}>Amount (₹)</Text>
        <TextInput
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder="0"
          style={{
            borderWidth: 1,
            borderColor: TRADE_DESK.border,
            borderRadius: 10,
            padding: 12,
            fontSize: 18,
            color: TRADE_DESK.text,
          }}
        />
        <Text style={{ fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted }}>Notes (optional)</Text>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          multiline
          placeholder="Bills / receipt refs"
          style={{
            borderWidth: 1,
            borderColor: TRADE_DESK.border,
            borderRadius: 10,
            padding: 12,
            minHeight: 80,
            color: TRADE_DESK.text,
          }}
        />
        <PrimaryButton label={busy ? 'Submitting…' : 'Submit for approval'} onPress={() => void submit()} disabled={busy} />
      </View>
    </Screen>
  );
}
