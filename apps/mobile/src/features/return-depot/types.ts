export type StockItem = { id: string; sku: string; name: string; onHand: number };
export type ReturnStatus = 'pending' | 'approved' | 'received' | 'rejected';
export type ReturnRecord = {
  id: string;
  no: string;
  status: ReturnStatus;
  when: string;
  lines: { name: string; qty: number }[];
  by?: string;
  rejectReason?: string;
};
export const REASONS = ['Damaged', 'Expired', 'Excess stock', 'Wrong item', 'Other'] as const;
export type Reason = (typeof REASONS)[number];
export type ReturnData = {
  items: StockItem[];
  returns: ReturnRecord[];
  approverLabel: string;
};
export type SubmitPayload = { lines: { itemId: string; qty: number }[]; reason: Reason; notes?: string };
