import React, { useCallback } from 'react';
import { ThermalPrinterSettings } from '../../components/thermal-printer-settings';
import { cafeMetaFromSettings } from '../../lib/cafe-print';
import { cafeApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';

export function CafePrinterSettingsScreen() {
  const resolveTestMeta = useCallback(async () => {
    try {
      const res = await cafeApi.settings();
      const data = unwrapData<{ settings?: Record<string, unknown> }>(res.data);
      return cafeMetaFromSettings(data.settings ?? {});
    } catch {
      return cafeMetaFromSettings({ cafeName: 'Cafe counter' });
    }
  }, []);

  return (
    <ThermalPrinterSettings
      title="Counter & kitchen printers"
      subtitle="Pair 2 same-model Bluetooth printers: one for bill/token, one for KOT. MT580P / Nivama 58mm."
      resolveTestMeta={resolveTestMeta}
      cafeDualPrinters
    />
  );
}
