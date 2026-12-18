/**
 * POS state (cart, customer, discount, session bills). Catalog comes from branch API via hydrate.
 */
import React, { createContext, useContext, useEffect, useMemo, useReducer } from 'react';

export type Item = {
  id: number;
  variantId: string;
  productionBatchId?: string;
  /** Shelf tile only — batch lines stay in cart but hidden from grid */
  catalogHidden?: boolean;
  /** Search / barcode — not shown on tile */
  searchSku?: string;
  n: string;
  z: string;
  p: number;
  q: number;
  c: string;
  h: number;
  imageUrl?: string;
  barcode?: string;
  /** Counter batch / lot label when multiple batches exist */
  batchLabel?: string;
  /** Pack line under title (variant / UOM) — not SKU */
  packLabel?: string;
};
export type Customer = {
  id: number;
  partnerId?: string;
  n: string;
  ph: string;
  due: number;
  walkin?: boolean;
};
export type Discount = { on: boolean; type: 'pct' | 'amt'; val: number };
/** HQ / owner retail discount code (validated via API). */
export type RetailCoupon = { code: string; applied: boolean; pct: number; flat?: number };
export type PayMode = 'Cash' | 'UPI' | 'Card' | 'Split';
export type TenderMode = 'Cash' | 'UPI' | 'Card';
export type SplitTenderLine = { mode: TenderMode; amount: number };
export type Bill = {
  no: string;
  t: string;
  c: string;
  ph?: string;
  m: PayMode;
  tot: number;
  sub: number;
  disc: number;
  dtype?: 'pct' | 'amt' | '';
  dval?: number;
  lines: [number, number][];
  recv?: number;
  chg?: number;
  /** @deprecated use split */
  sc?: number;
  /** @deprecated use split */
  su?: number;
  split?: SplitTenderLine[];
  fresh?: boolean;
  apiPayload?: Record<string, unknown>;
  cashfreeOrderId?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  transactionRef?: string;
  paymentAwaitingApproval?: boolean;
  paymentProofUrl?: string;
  paymentProofName?: string;
};

export const WALKIN: Customer = { id: 0, n: 'Walk-in customer', ph: 'No phone', due: 0, walkin: true };

export function posCustomerMobile10(c: Customer): string {
  return c.ph?.replace(/\D/g, '').slice(-10) ?? '';
}

/** Match registered customers by partner id or mobile — list row ids from API search are unstable. */
export function posCustomersMatch(a: Customer, b: Customer): boolean {
  if (Boolean(a.walkin) !== Boolean(b.walkin)) return false;
  if (a.walkin) return true;
  if (a.partnerId && b.partnerId && a.partnerId === b.partnerId) return true;
  const da = posCustomerMobile10(a);
  const db = posCustomerMobile10(b);
  return da.length === 10 && da === db;
}

export function posRegisteredCustomerReady(c: Customer): boolean {
  if (c.walkin) return false;
  return Boolean(c.partnerId) || posCustomerMobile10(c).length === 10;
}

type State = {
  items: Item[];
  customers: Customer[];
  cart: Record<number, number>;
  cust: Customer;
  disc: Discount;
  coupon: RetailCoupon;
  bills: Bill[];
  nextNo: number;
  todayTotal: number;
};
type Action =
  | { t: 'hydrate'; items: Item[]; customers?: Customer[] }
  | { t: 'qty'; id: number; q: number }
  | { t: 'cust'; c: Customer }
  | { t: 'addCust'; c: Customer }
  | { t: 'disc'; d: Partial<Discount> }
  | { t: 'coupon'; d: Partial<RetailCoupon> }
  | { t: 'complete'; bill: Bill }
  | { t: 'reset' };

const emptyInit: State = {
  items: [],
  customers: [WALKIN],
  cart: {},
  cust: WALKIN,
  disc: { on: false, type: 'pct', val: 0 },
  coupon: { code: '', applied: false, pct: 0, flat: 0 },
  bills: [],
  nextNo: 1,
  todayTotal: 0,
};

function reducer(s: State, a: Action): State {
  switch (a.t) {
    case 'hydrate':
      return {
        ...s,
        items: a.items,
        customers: a.customers ?? [WALKIN, ...s.customers.filter((c) => !c.walkin)],
        cart: {},
        cust: WALKIN,
      };
    case 'qty': {
      const it = s.items.find((i) => i.id === a.id);
      if (!it) return s;
      const q = Math.max(0, Math.min(it.q, a.q));
      const cart = { ...s.cart };
      if (q) cart[a.id] = q;
      else delete cart[a.id];
      const cartEmpty = Object.keys(cart).length === 0;
      return {
        ...s,
        cart,
        ...(cartEmpty
          ? {
              cust: WALKIN,
              disc: { on: false, type: 'pct', val: 0 },
              coupon: { code: '', applied: false, pct: 0, flat: 0 },
            }
          : {}),
      };
    }
    case 'cust':
      return { ...s, cust: a.c };
    case 'addCust': {
      const exists = s.customers.some((x) => posCustomersMatch(x, a.c));
      const customers = exists ? s.customers : [...s.customers, a.c];
      return { ...s, customers, cust: a.c };
    }
    case 'disc':
      if (s.coupon.applied) return s;
      return { ...s, disc: { ...s.disc, ...a.d } };
    case 'coupon': {
      const coupon = { ...s.coupon, ...a.d };
      const next: State = { ...s, coupon };
      if (coupon.applied) {
        if (coupon.flat != null && coupon.flat > 0) {
          next.disc = { on: true, type: 'amt', val: coupon.flat };
        } else if (coupon.pct > 0) {
          next.disc = { on: true, type: 'pct', val: coupon.pct };
        }
      }
      if (a.d.applied === false && !coupon.applied) {
        next.disc = { on: false, type: 'pct', val: 0 };
      }
      return next;
    }
    case 'complete': {
      const items = s.items.map((i) => {
        const l = a.bill.lines.find((x) => x[0] === i.id);
        return l ? { ...i, q: Math.max(0, i.q - l[1]) } : i;
      });
      return {
        ...s,
        items,
        cart: {},
        cust: WALKIN,
        disc: { on: false, type: 'pct', val: 0 },
        coupon: { code: '', applied: false, pct: 0, flat: 0 },
        bills: [{ ...a.bill, fresh: true }, ...s.bills.map((b) => ({ ...b, fresh: false }))],
        nextNo: s.nextNo + 1,
        todayTotal: s.todayTotal + a.bill.tot,
      };
    }
    case 'reset':
      return {
        ...s,
        cart: {},
        cust: WALKIN,
        disc: { on: false, type: 'pct', val: 0 },
        coupon: { code: '', applied: false, pct: 0, flat: 0 },
      };
    default:
      return s;
  }
}

export function calc(s: State) {
  const lines = Object.keys(s.cart)
    .map((k) => ({ it: s.items.find((i) => i.id === +k)!, q: s.cart[+k] }))
    .filter((l) => l.it && l.q > 0);
  const count = lines.reduce((a, l) => a + l.q, 0);
  const sub = lines.reduce((a, l) => a + l.it.p * l.q, 0);
  let disc = 0;
  if (s.disc.on && s.disc.val) {
    disc = s.disc.type === 'pct' ? (sub * Math.min(100, s.disc.val)) / 100 : Math.min(sub, s.disc.val);
  }
  disc = Math.round(disc);
  return { lines, count, sub, disc, total: Math.max(0, sub - disc) };
}

const Ctx = createContext<{ s: State; d: React.Dispatch<Action>; c: ReturnType<typeof calc> } | null>(null);

export function PosProvider({
  children,
  catalogItems,
}: {
  children: React.ReactNode;
  catalogItems: Item[];
}) {
  const [s, d] = useReducer(reducer, emptyInit);
  useEffect(() => {
    d({ t: 'hydrate', items: catalogItems });
  }, [catalogItems]);
  const c = useMemo(() => calc(s), [s]);
  return <Ctx.Provider value={{ s, d, c }}>{children}</Ctx.Provider>;
}

export const usePos = () => {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('usePos outside PosProvider');
  return ctx;
};

export const nowLabel = () => {
  const d = new Date();
  const h = d.getHours() % 12 || 12;
  return `${h}:${('0' + d.getMinutes()).slice(-2)} ${d.getHours() >= 12 ? 'PM' : 'AM'}`;
};
