import React from 'react';
import { Pressable, View } from 'react-native';
import { ActivityIndicator, Text } from 'react-native-paper';
import { MfgIcon } from '../mfg-icons';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';
import { isSalePrinterReady } from '../../lib/printer-sale-ready';
import { usePrinter } from '../../lib/printer-context';
import { normalizeFgLabelLayout } from '@gumasta/thermal-print';

type Props = {
  onOpenSettings: () => void;
};

export function FgLabelPrinterStatus({ onOpenSettings }: Props) {
  const { config, nativeAvailable, scanning, printing, lastError, refreshDevices } = usePrinter();
  const labelLayout = normalizeFgLabelLayout(config.fgLabelLayout);
  const ready = isSalePrinterReady(nativeAvailable, config);
  const name = config.deviceName?.trim() || config.deviceAddress || 'Not selected';

  return (
    <Pressable
      onPress={onOpenSettings}
      onLongPress={() => void refreshDevices()}
      style={{
        borderRadius: 14,
        borderWidth: 1,
        borderColor: ready ? TRADE_DESK.forestMuted : TRADE_DESK.border,
        backgroundColor: ready ? TRADE_DESK.kpi.sales.bg : TRADE_DESK.surfaceMuted,
        padding: spacing.md,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 10,
          backgroundColor: ready ? TRADE_DESK.forest : TRADE_DESK.muted,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {scanning || printing ? (
          <ActivityIndicator size="small" color="#fff" />
        ) : (
          <MfgIcon name="printer" size={22} color="#fff" />
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '700', fontSize: 14, color: TRADE_DESK.text }}>
          {ready ? 'Printer ready' : 'Printer not set'}
        </Text>
        <Text style={{ fontSize: 12, color: TRADE_DESK.muted, marginTop: 2 }} numberOfLines={2}>
          {ready
            ? `${name} · ${labelLayout.widthMm}×${labelLayout.heightMm} mm label`
            : 'More → Printer — select Bluetooth printer & label roll'}
        </Text>
        {lastError ? (
          <Text style={{ fontSize: 11, color: TRADE_DESK.alert, marginTop: 4 }} numberOfLines={2}>
            {lastError}
          </Text>
        ) : null}
      </View>
      <MfgIcon name="chevron-right" size={20} color={TRADE_DESK.muted} />
    </Pressable>
  );
}
