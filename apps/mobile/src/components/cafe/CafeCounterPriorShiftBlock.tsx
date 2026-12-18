import React from 'react';
import { View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';

type Props = {
  shiftDate: string;
  onSettle: () => void;
  title?: string;
  message?: string;
};

/** Bill tab: open operator session must be closed before a new session. */
export function CafeCounterPriorShiftBlock({ shiftDate, onSettle, title, message }: Props) {
  const theme = useTheme();
  const label = shiftDate || 'this shift';
  const heading = title ?? 'Close open counter first';
  const body =
    message ??
    `Your counter session (${label}) is still open. Count cash in the drawer and submit settlement before opening again.`;
  return (
    <View style={{ flex: 1, padding: 24, justifyContent: 'center', backgroundColor: theme.colors.background }}>
      <Text variant="headlineSmall" style={{ fontWeight: '800', marginBottom: 8 }}>
        {heading}
      </Text>
      <Text variant="bodyMedium" style={{ opacity: 0.75, lineHeight: 22, marginBottom: 20 }}>
        {body}
      </Text>
      <Button mode="contained" icon="cash-register" onPress={onSettle}>
        Settle {label}
      </Button>
    </View>
  );
}
