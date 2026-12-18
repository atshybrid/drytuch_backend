import React, { useCallback } from 'react';
import { ThermalPrinterSettings } from '../../components/thermal-printer-settings';
import { fieldMetaFromDesk } from '../../lib/field-print-meta';
import { useFieldDesk } from '../../lib/field-context';

export function FieldPrinterSettingsScreen() {
  const { desk } = useFieldDesk();

  const resolveTestMeta = useCallback(async () => {
    if (!desk) throw new Error('Field profile not loaded');
    return fieldMetaFromDesk(desk);
  }, [desk]);

  return (
    <ThermalPrinterSettings
      title="Field printer"
      subtitle="58mm Bluetooth — invoice after field sale"
      resolveTestMeta={resolveTestMeta}
    />
  );
}
