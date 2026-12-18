import { useCallback } from 'react';
import { manufacturingApi } from '../lib/api';
import { useAuth } from '../lib/auth-context';
import { usePrinter } from '../lib/printer-context';
import { thermalBillFromPayload, thermalMetaForBranch } from '../lib/thermal-print-meta';
import { unwrapData } from '../lib/unwrap';

/** Auto-print after bill save — reusable across manufacturing, cafe, salon, etc. */
export function useAutoPrintBill() {
  const { config, printBill } = usePrinter();
  const { user } = useAuth();

  return useCallback(
    async (branchId: string, billPayload: Record<string, unknown> | undefined) => {
      if (!billPayload) return { printed: false as const };
      if (!config.enabled || !config.autoPrintOnBill) {
        return { printed: false as const };
      }
      if (!config.deviceAddress) {
        return {
          printed: false as const,
          error: 'Printer not selected — More → Printer → select MT580P',
        };
      }
      try {
        const res = await manufacturingApi.getRetailBranch(branchId);
        const data = unwrapData<{ branch?: Record<string, unknown> }>(res.data);
        const branch = data.branch;
        if (!branch) return { printed: false as const, error: 'Branch not found' };

        const meta = thermalMetaForBranch(branch, {
          billerName:
            billPayload.billerName != null ? String(billPayload.billerName) : null,
          userFullName: user?.fullName,
        });
        const bill = thermalBillFromPayload(billPayload);
        await printBill(meta, bill);
        return { printed: true as const };
      } catch (e) {
        return {
          printed: false as const,
          error: e instanceof Error ? e.message : 'Print failed',
        };
      }
    },
    [config, printBill, user?.fullName],
  );
}
