import { isIcPoPlantDeliveryTransfer } from './manufacturing-warehouse-org.util';

/** Plant gate exit — not for branch desk / biller POS or bill-to-child (child depot gate). */
export function supplyBillRequiresGatePass(
  saleChannel: string | null | undefined,
  retailBranchId?: string | null,
): boolean {
  if (retailBranchId) return false;
  const ch = String(saleChannel ?? '').toUpperCase();
  if (ch === 'RETAIL_BRANCH') return false;
  if (ch === 'INTERNAL') return false;
  if (ch === 'WHOLESALE') return true;
  return false;
}

export function gatePassRowIsPlantRelevant(pass: {
  stockTransferId?: string | null;
  supplyBill?: { saleChannel: string; retailBranchId?: string | null } | null;
  stockTransfer?: { notes?: string | null; toWarehouse?: { warehouseKind?: string } | null } | null;
}): boolean {
  if (pass.stockTransfer && isChildDepotGateTransfer(pass.stockTransfer)) return false;
  if (pass.stockTransferId && pass.supplyBill?.saleChannel?.toUpperCase() === 'INTERNAL') {
    return false;
  }
  if (pass.stockTransferId) return true;
  if (!pass.supplyBill) return false;
  return supplyBillRequiresGatePass(pass.supplyBill.saleChannel, pass.supplyBill.retailBranchId);
}

/** Factory → child depot (IC-PO) or child depot → outlet — scanned at child company gate. */
export function isChildDepotGateTransfer(transfer: {
  notes?: string | null;
  toWarehouse?: { warehouseKind?: string } | null;
  fromWarehouse?: { warehouseKind?: string } | null;
}): boolean {
  if (isIcPoPlantDeliveryTransfer(transfer.notes)) return true;
  const fromDepot = transfer.fromWarehouse?.warehouseKind === 'DEPOT';
  const toDepot = transfer.toWarehouse?.warehouseKind === 'DEPOT';
  return fromDepot || toDepot;
}

export function gatePassRowIsChildDepotRelevant(pass: {
  stockTransferId?: string | null;
  stockTransfer?: {
    notes?: string | null;
    toWarehouse?: { warehouseKind?: string } | null;
    fromWarehouse?: { warehouseKind?: string } | null;
  } | null;
}): boolean {
  if (!pass.stockTransferId || !pass.stockTransfer) return false;
  return isChildDepotGateTransfer(pass.stockTransfer);
}
