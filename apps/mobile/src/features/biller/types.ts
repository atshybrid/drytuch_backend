// DATA CONTRACT. Map your existing API/state to these props in ONE adapter (see useBillerAdapter.example.ts).
export type PayKey = 'cash' | 'upi' | 'card';
export interface BillerBill {
  id: string;
  no: string;                    // e.g. SB-2026-00008
  date: string;                  // YYYY-MM-DD
  time: string;                  // HH:mm
  pay: Partial<Record<PayKey, number>>; // split payments supported
  total: number;
}
export interface BillerHomeProps {
  user: { name: string };
  branch: { name: string; code: string };
  contextLine?: string;
  todayISO: string;              // YYYY-MM-DD
  counter: {
    isOpen: boolean;
    openingCash: number;
    yesterdayClosed: number;
    openedAt?: string;
    /** Live drawer (cash in hand) when counter is open */
    drawerTotal?: number;
  };
  attendance: { shiftStartMin: number; shiftEndMin: number; checkInMin?: number; checkOutMin?: number };
  bills: BillerBill[];           // last 7 days, any order
  onOpenCounter: (openingCash: number) => Promise<boolean | void>;
  onCloseCounter: () => void;
  /** Native face punch screen — preferred over demo overlay */
  onFaceAttendance?: () => void;
  onFaceCheck?: (kind: 'in' | 'out') => Promise<boolean>;
  onNewBill: () => void;
  onViewAll: () => void;
  onReprint: (bill: BillerBill) => void;
  onShare: (bill: BillerBill) => void;
  onShortcut: (key: ShortcutKey) => void;
}
export type ShortcutKey = 'billing' | 'reports' | 'attendance' | 'expenses' | 'customers' | 'stock';
export const sumPay = (b: BillerBill[], k?: PayKey) => b.reduce((a, x) => a + (k ? x.pay[k] ?? 0 : x.total), 0);
