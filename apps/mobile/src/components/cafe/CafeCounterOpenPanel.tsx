import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Text, TextInput } from 'react-native-paper';
import { cafeApi } from '../../lib/api';
import { todayIst } from '../../lib/cafe-date-ist';
import { unwrapData } from '../../lib/unwrap';
import { resolveCafeBillingStatus } from '../../lib/cafe-counter-status';

type Props = {
  status: string;
  onDone: () => void;
};

export function CafeCounterOpenPanel({ status, onDone }: Props) {
  const billingStatus = resolveCafeBillingStatus(status, status);
  const [opening, setOpening] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function open() {
    const o = Number(opening);
    if (!Number.isFinite(o) || o < 0) {
      setError('Enter opening cash in drawer');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await cafeApi.openCounter({ openingCash: o, businessDate: todayIst() });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open counter');
    } finally {
      setBusy(false);
    }
  }

  if (billingStatus === 'CLOSED_PENDING') {
    return (
      <View style={{ flex: 1, padding: 24, justifyContent: 'center', backgroundColor: '#ffffff' }}>
        <Text variant="headlineSmall" style={{ fontWeight: '800', marginBottom: 8 }}>Settlement pending</Text>
        <Text variant="bodyMedium" style={{ opacity: 0.7 }}>
          Manager must approve the counter close before you can open again or bill.
        </Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, padding: 24, justifyContent: 'center', backgroundColor: '#ffffff' }}>
      <Text variant="headlineSmall" style={{ fontWeight: '800', marginBottom: 4 }}>Open counter</Text>
      <Text variant="bodyMedium" style={{ opacity: 0.65, marginBottom: 20 }}>
        Step 1 — Count cash in drawer, then start billing.
      </Text>
      <TextInput
        label="Opening cash (₹)"
        value={opening}
        onChangeText={setOpening}
        keyboardType="decimal-pad"
        mode="outlined"
        style={{ marginBottom: 12 }}
      />
      {error ? <Text style={{ color: '#dc2626', marginBottom: 8 }}>{error}</Text> : null}
      <Button mode="contained" loading={busy} onPress={() => void open()} icon="door-open">
        Open counter & start sales
      </Button>
    </View>
  );
}
