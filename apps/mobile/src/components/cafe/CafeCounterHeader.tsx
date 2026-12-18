import React from 'react';
import { View } from 'react-native';
import { Chip, IconButton } from 'react-native-paper';

type Props = {
  status: string;
  onOpen: () => void;
  onClose: () => void;
  /** Counter biller — status chip only; no open/close drawer. */
  canOperateCash?: boolean;
};

import {
  canOpenCafeCounter,
  counterStatusMeta,
  resolveCafeBillingStatus,
} from '../../lib/cafe-counter-status';

export function CafeCounterHeader({ status, onOpen, onClose, canOperateCash = true }: Props) {
  const billing = resolveCafeBillingStatus(status, status);
  const open = billing === 'OPEN';
  const meta = counterStatusMeta(billing);
  const canOpen = canOpenCafeCounter(billing);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 4, gap: 4 }}>
      <Chip
        compact
        style={{ backgroundColor: meta.bg, maxHeight: 32 }}
        textStyle={{ fontSize: 11, color: meta.color, fontWeight: '700' }}
      >
        {meta.short}
      </Chip>
      {canOperateCash && open ? (
        <IconButton icon="door-closed" size={20} onPress={onClose} accessibilityLabel="Close counter" />
      ) : canOperateCash && canOpen ? (
        <IconButton icon="door-open" size={20} onPress={onOpen} accessibilityLabel="Open counter" />
      ) : null}
    </View>
  );
}
