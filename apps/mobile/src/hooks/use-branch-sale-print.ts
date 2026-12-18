import { useCallback } from 'react';
import { manufacturingApi } from '../lib/api';
import { useAuth } from '../lib/auth-context';
import { usePrinter } from '../lib/printer-context';
import { thermalBillFromPayload, thermalMetaForBranch } from '../lib/thermal-print-meta';
import { unwrapData } from '../lib/unwrap';

const BRANCH_CACHE_MS = 15 * 60 * 1000;
const branchRecordCache = new Map<string, { at: number; branch: Record<string, unknown> }>();

async function retailBranchRecord(branchId: string): Promise<Record<string, unknown>> {
  const hit = branchRecordCache.get(branchId);
  if (hit && Date.now() - hit.at < BRANCH_CACHE_MS) return hit.branch;
  const res = await manufacturingApi.getRetailBranch(branchId);
  const data = unwrapData<{ branch?: Record<string, unknown> }>(res.data);
  const branch = data.branch;
  if (!branch) throw new Error('Branch not found');
  branchRecordCache.set(branchId, { at: Date.now(), branch });
  return branch;
}

/** Warm branch header cache so the first post-sale print skips an API round-trip. */
export function prefetchRetailBranchForPrint(branchId: string): void {
  if (!branchId) return;
  void retailBranchRecord(branchId).catch(() => {});
}

export function useBranchSalePrint() {
  const { printBill } = usePrinter();
  const { user } = useAuth();

  return useCallback(
    async (branchId: string, billPayload: Record<string, unknown>) => {
      const branch = await retailBranchRecord(branchId);
      const meta = thermalMetaForBranch(branch, {
        billerName:
          billPayload.billerName != null ? String(billPayload.billerName) : null,
        userFullName: user?.fullName,
      });
      const bill = thermalBillFromPayload(billPayload);
      await printBill(meta, bill);
    },
    [printBill, user?.fullName],
  );
}
