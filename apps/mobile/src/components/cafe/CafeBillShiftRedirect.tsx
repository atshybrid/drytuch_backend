import React from 'react';
import { View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { counterStatusMeta } from '../../lib/cafe-counter-status';

/** Biller has a Shift tab — Bill screen must not duplicate open/close shift UI. */
export function CafeBillShiftRedirect({
  status,
  onOpenShiftTab,
}: {
  status: string;
  onOpenShiftTab: () => void;
}) {
  const theme = useTheme();
  const meta = counterStatusMeta(status);
  return (
    <View style={{ flex: 1, padding: 24, justifyContent: 'center', backgroundColor: theme.colors.background }}>
      <Text style={{ fontSize: 20, fontWeight: '900', marginBottom: 8 }}>{meta.label}</Text>
      <Text style={{ fontSize: 14, color: theme.colors.onSurfaceVariant, lineHeight: 20, marginBottom: 20 }}>
        {meta.hint} Use the <Text style={{ fontWeight: '800' }}>Shift</Text> tab to open or close your counter. Billing
        stays on this tab once your shift is open.
      </Text>
      <Button mode="contained" icon="cash-register" onPress={onOpenShiftTab}>
        Go to Shift
      </Button>
    </View>
  );
}
