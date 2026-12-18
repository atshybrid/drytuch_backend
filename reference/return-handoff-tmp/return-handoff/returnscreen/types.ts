// Data contract. Map existing stock / return APIs in ONE adapter. Do not rename fields.
export type StockItem = { id: string; sku: string; name: string; onHand: number };           // name "Litchi Honey" (title case), sku "FG-HEX-LITCHI"
export type ReturnStatus = 'pending' | 'approved' | 'received' | 'rejected';                  // pending = waiting admin | approved = waiting depot receive | received = stock moved
export type ReturnRecord = { id: string; no: string; status: ReturnStatus; when: string; lines: { name: string; qty: number }[]; by?: string; rejectReason?: string };
export const REASONS = ['Damaged', 'Expired', 'Excess stock', 'Wrong item', 'Other'] as const;
export type Reason = (typeof REASONS)[number];
export type ReturnData = {
  items: StockItem[];            // outlet on-hand stock that can be returned
  returns: ReturnRecord[];       // my returns, newest first
  approverLabel: string;         // "Child company admin" or "Manufacturing admin" (factory outlet)
};
export type SubmitPayload = { lines: { itemId: string; qty: number }[]; reason: Reason; notes?: string };
