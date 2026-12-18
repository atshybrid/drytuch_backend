import React from 'react';
import { Card, Button, Text } from 'react-native-paper';

type Props = {
  pendingTotal: number;
  handoverCount?: number;
  onOpenApprovals: () => void;
};

export function CafeManagerApprovalsCard({
  pendingTotal,
  handoverCount = 0,
  onOpenApprovals,
}: Props) {
  if (pendingTotal <= 0) return null;

  const detail =
    handoverCount > 0
      ? `${handoverCount} counter settlement${handoverCount > 1 ? 's' : ''} waiting`
      : `${pendingTotal} item${pendingTotal > 1 ? 's' : ''} waiting`;

  return (
    <Card
      mode="elevated"
      style={{ marginBottom: 12, borderRadius: 14, backgroundColor: '#fff7ed', borderColor: '#fdba74', borderWidth: 1 }}
    >
      <Card.Content>
        <Text variant="titleSmall" style={{ fontWeight: '800', color: '#c2410c' }}>
          Approval needed
        </Text>
        <Text variant="bodyMedium" style={{ marginTop: 4, opacity: 0.85 }}>
          {detail}
        </Text>
        <Button
          mode="contained"
          icon="cash-check"
          style={{ marginTop: 12, borderRadius: 10 }}
          onPress={onOpenApprovals}
        >
          Review & approve
        </Button>
      </Card.Content>
    </Card>
  );
}
