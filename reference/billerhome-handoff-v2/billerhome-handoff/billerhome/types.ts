// Data contract. Map existing biller/attendance/counter/bills APIs in ONE adapter. Do not rename fields.
export type PayMode = 'Cash' | 'UPI' | 'Card';
export type Bill = { id: string; label: string; amount: number; time: string; mode: PayMode; topItem?: string; items?: { name: string; amount: number }[] };
export type BillerHomeData = {
  user: { name: string; branchLabel: string; photoUrl?: string; faceVerifiedToday: boolean };  // "Loknath Reddy" (title case)
  greeting: 'Good morning' | 'Good afternoon' | 'Good evening';
  attendance: { checkedIn: boolean; time?: string; onTime?: boolean; shiftStart: string; shiftEnd: string }; // "10:00", "20:00"
  counter: { state: 'locked' | 'closed' | 'open' | 'pending' | 'done'; since?: string; closedAt?: string; closeDiff?: number; handover?: Handover; openingCash: number; yesterdayClosed: number };
  // locked = not checked in | closed = checked in, not opened | open = billing | pending = closed by biller, waiting for manager to confirm cash | done = manager confirmed
  sales: { total: number; bills: Bill[] };   // today only; bills newest first
  managers: Manager[];                       // who can receive the cash; first = default (branch manager)
  nowHour: number;                           // 12.4 = 12:24
};
export type Manager = { id: string; name: string; role: string; photoUrl?: string };
export type Handover = { amount: number; manager: Manager; sentAt: string; receivedAt?: string }; // amount = counted cash sent
export const DENOMS = [500, 200, 100, 50, 20, 10] as const;
export type Cash = Record<(typeof DENOMS)[number], number>;
export type Step = 0 | 1 | 2 | 3 | 4; // 0 check in, 1 open, 2 billing, 3 waiting manager, 4 done
