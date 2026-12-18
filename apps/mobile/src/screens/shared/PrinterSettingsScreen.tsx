import React, { useCallback } from 'react';
import { Alert } from 'react-native';
import { ThermalPrinterSettings } from '../../components/thermal-printer-settings';
import { branchMetaFromRecord } from '@gumasta/thermal-print';
import { useBranch } from '../../lib/branch-context';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';

export function PrinterSettingsScreen() {
  const { branch } = useBranch();

  const resolveTestMeta = useCallback(async () => {
    if (!branch) {
      throw new Error('Select a branch first');
    }
    let meta = branchMetaFromRecord({
      name: branch.name,
      code: branch.code,
    });
    try {
      const res = await manufacturingApi.getRetailBranch(branch.id);
      const data = unwrapData<{ branch?: Record<string, unknown> }>(res.data);
      meta = branchMetaFromRecord(data.branch ?? meta);
    } catch {
      // local branch info
    }
    return meta;
  }, [branch]);

  if (!branch) {
    return (
      <ThermalPrinterSettings
        title="Thermal printer"
        subtitle="Select a branch from the branch picker, then configure printer."
        showFgLabelRoll
        resolveTestMeta={async () => {
          Alert.alert('Branch', 'Select a branch first.');
          throw new Error('No branch');
        }}
      />
    );
  }

  return (
    <ThermalPrinterSettings
      title="Thermal printer"
      subtitle="58mm receipt · 50×25 mm MRP labels (Bluetooth ESC/POS)"
      showFgLabelRoll
      resolveTestMeta={resolveTestMeta}
    />
  );
}
