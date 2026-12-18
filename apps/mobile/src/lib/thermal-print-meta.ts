import {
  billFromApiResponse,
  branchMetaFromRecord,
  type ThermalBillReceipt,
  type ThermalPrintMeta,
} from '@gumasta/thermal-print';

export function thermalMetaForBranch(
  branch: Record<string, unknown>,
  opts?: { billerName?: string | null; userFullName?: string | null },
): ThermalPrintMeta {
  const meta = branchMetaFromRecord(branch);
  const biller =
    opts?.billerName?.trim() ||
    opts?.userFullName?.trim() ||
    meta.billerName?.trim() ||
    null;
  return biller ? { ...meta, billerName: biller } : meta;
}

export function thermalBillFromPayload(bill: Record<string, unknown>): ThermalBillReceipt {
  return billFromApiResponse(bill);
}
