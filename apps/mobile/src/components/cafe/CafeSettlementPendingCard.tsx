import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Text } from 'react-native-paper';
import { cafeApi } from '../../lib/api';
import { formatInr } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';

type Props = {
  shiftBusinessDate?: string;
  expectedInDrawer?: number;
  onNudged?: () => void;
};

/** Desk card after biller submits settlement — billing/shift open stay blocked until approval. */
export function CafeSettlementPendingCard({
  shiftBusinessDate,
  expectedInDrawer,
  onNudged,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function alertApprovers() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await cafeApi.nudgeSettlementApproval();
      const data = unwrapData<{ shiftDate?: string; nudgedAt?: string }>(res.data);
      const d = data.shiftDate ?? shiftBusinessDate ?? 'shift';
      setMsg(`Manager and admin notified for ${d}.`);
      onNudged?.();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not send alert');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      mode="elevated"
      style={{ marginBottom: 12, borderRadius: 14, backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fdba74' }}
    >
      <Card.Content>
        <Text variant="titleMedium" style={{ fontWeight: '900', color: '#c2410c' }}>
          Settlement waiting for approval
        </Text>
        <Text variant="bodySmall" style={{ marginTop: 6, opacity: 0.85, color: '#9a3412' }}>
          {shiftBusinessDate
            ? `${shiftBusinessDate} shift is submitted.`
            : 'Your shift close is submitted.'}{' '}
          Billing and opening a new shift stay off until a manager or admin approves.
          {expectedInDrawer != null && expectedInDrawer > 0
            ? ` Counted drawer: ${formatInr(expectedInDrawer)}.`
            : ''}
        </Text>
        <Button
          mode="contained"
          icon="bell-ring"
          loading={busy}
          disabled={busy}
          style={{ marginTop: 14, borderRadius: 10 }}
          onPress={() => void alertApprovers()}
        >
          Alert manager for approval
        </Button>
        {msg ? (
          <Text variant="bodySmall" style={{ marginTop: 10, fontWeight: '600', color: '#15803d' }}>
            {msg}
          </Text>
        ) : null}
      </Card.Content>
    </Card>
  );
}
