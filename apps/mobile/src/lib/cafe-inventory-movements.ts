import { cafeApi } from './api';
import type { MovementSheetKind } from '../components/cafe/inventory/StockMovementSheet';

export async function submitInventoryMovement(
  materialId: string,
  payload: {
    kind: MovementSheetKind;
    quantity: number;
    unitCost?: number;
    notes: string;
    movementDate?: string;
    wastageReason?: string;
    adjustDirection?: 'increase' | 'decrease';
  },
) {
  let movementType: 'PURCHASE' | 'CONSUMPTION' | 'ADJUSTMENT' = 'PURCHASE';
  let noteText = payload.notes.trim();

  if (payload.kind === 'CONSUMPTION') {
    movementType = 'CONSUMPTION';
    noteText = noteText || 'Consumption (mobile)';
  } else if (payload.kind === 'WASTAGE') {
    movementType = 'CONSUMPTION';
    const reason = payload.wastageReason ?? 'Other';
    noteText = noteText ? `Wastage: ${reason} — ${noteText}` : `Wastage: ${reason}`;
  } else if (payload.kind === 'ADJUSTMENT') {
    if (payload.adjustDirection === 'decrease') {
      movementType = 'CONSUMPTION';
      noteText = noteText ? `Adjustment decrease: ${noteText}` : 'Adjustment decrease';
    } else {
      movementType = 'ADJUSTMENT';
      noteText = noteText || 'Stock adjustment (increase)';
    }
  } else {
    movementType = 'PURCHASE';
    noteText = noteText || 'Stock in / purchase';
  }

  await cafeApi.recordStockMovement({
    materialId,
    movementType,
    quantity: payload.quantity,
    unitCost: movementType === 'PURCHASE' && payload.unitCost ? payload.unitCost : undefined,
    notes: noteText,
    movementDate: payload.movementDate,
  });
}
