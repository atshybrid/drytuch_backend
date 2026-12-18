import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useBranchSalePrint } from './use-branch-sale-print';
import { isSalePrinterReady } from '../lib/printer-sale-ready';
import { usePrinter } from '../lib/printer-context';

export function useSalesReportReprint(branchId: string | undefined) {
  const printBranchBill = useBranchSalePrint();
  const { config, nativeAvailable } = usePrinter();
  const printerReady = isSalePrinterReady(nativeAvailable, config);
  const [printing, setPrinting] = useState(false);

  const reprint = useCallback(
    async (billPayload: Record<string, unknown>) => {
      if (!branchId) {
        Alert.alert('Reprint', 'Branch not found for this bill.');
        return;
      }
      if (!printerReady) {
        Alert.alert(
          'Printer not ready',
          'Open More → Printer, pair your thermal printer, then try again.',
        );
        return;
      }
      setPrinting(true);
      try {
        await printBranchBill(branchId, billPayload);
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Could not print';
        if (msg === 'PRINTER_OFFLINE' || msg.includes('Printer')) {
          Alert.alert('Printer not ready', 'Check Bluetooth and printer settings.');
        } else {
          Alert.alert('Print failed', msg);
        }
      } finally {
        setPrinting(false);
      }
    },
    [branchId, printBranchBill, printerReady],
  );

  return { reprint, printing, printerReady };
}
