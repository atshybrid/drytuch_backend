/**
 * store.tsx: POS state (cart, customer, discount, bills) + calculations.
 * Replace ITEMS / CUSTOMERS / seed bills with your API. Totals are always computed here, never stored.
 */
import React, { createContext, useContext, useMemo, useReducer } from 'react';

export type Item = { id: number; n: string; z: string; p: number; q: number; c: string; h: number };
export type Customer = { id: number; n: string; ph: string; due: number; walkin?: boolean };
export type Discount = { on: boolean; type: 'pct' | 'amt'; val: number };
export type PayMode = 'Cash' | 'UPI' | 'Card' | 'Split';
export type Bill = {
  no: string; t: string; c: string; ph?: string; m: PayMode; tot: number; sub: number; disc: number;
  dtype?: 'pct' | 'amt' | ''; dval?: number; lines: [number, number][]; recv?: number; chg?: number; sc?: number; su?: number; fresh?: boolean;
};

export const CATS = ['All', 'Honey', 'Gift', 'Combo', 'Other'];
export const ITEMS: Item[] = [
  { id: 1, n: 'Rose Petal Honey', z: '500 g', p: 480, q: 3, c: 'Honey', h: 340 },
  { id: 2, n: 'Rose Petal Honey', z: '250 g', p: 260, q: 2, c: 'Honey', h: 340 },
  { id: 3, n: 'Wild Forest Honey', z: '500 g', p: 520, q: 24, c: 'Honey', h: 36 },
  { id: 4, n: 'Wild Forest Honey', z: '250 g', p: 280, q: 30, c: 'Honey', h: 36 },
  { id: 5, n: 'Ginger Honey', z: '250 g', p: 240, q: 18, c: 'Honey', h: 48 },
  { id: 6, n: 'Tulsi Honey', z: '250 g', p: 250, q: 14, c: 'Honey', h: 120 },
  { id: 7, n: 'Honeycomb Gift Box', z: '1 box', p: 899, q: 9, c: 'Gift', h: 28 },
  { id: 8, n: 'Festive Hamper', z: '3 jars', p: 1299, q: 5, c: 'Gift', h: 12 },
  { id: 9, n: 'Immunity Combo', z: '2 jars', p: 699, q: 11, c: 'Combo', h: 150 },
  { id: 10, n: 'Starter Combo', z: '3 × 100 g', p: 549, q: 0, c: 'Combo', h: 200 },
  { id: 11, n: 'Honey Sachet Pack', z: '10 pcs', p: 100, q: 40, c: 'Other', h: 60 },
  { id: 12, n: 'Wooden Dipper', z: '1 pc', p: 90, q: 25, c: 'Other', h: 24 },
];
export const WALKIN: Customer = { id: 0, n: 'Walk-in customer', ph: 'No phone', due: 0, walkin: true };
export const CUSTOMERS: Customer[] = [
  WALKIN,
  { id: 1, n: 'Lakshmi Stores', ph: '98480 11223', due: 5200 },
  { id: 2, n: 'Suresh K', ph: '90007 45612', due: 1150 },
  { id: 3, n: 'Meena Rao', ph: '99120 33471', due: 0 },
  { id: 4, n: 'Padma Devi', ph: '94400 28815', due: 0 },
];

type State = {
  items: Item[]; customers: Customer[]; cart: Record<number, number>; cust: Customer; disc: Discount; bills: Bill[]; nextNo: number; todayTotal: number;
};
type Action =
  | { t: 'qty'; id: number; q: number }
  | { t: 'cust'; c: Customer }
  | { t: 'addCust'; c: Customer }
  | { t: 'disc'; d: Partial<Discount> }
  | { t: 'complete'; bill: Bill }
  | { t: 'reset' };

const init: State = { items: ITEMS, customers: CUSTOMERS, cart: {}, cust: WALKIN, disc: { on: false, type: 'pct', val: 0 }, bills: [], nextNo: 1047, todayTotal: 18450 };

function reducer(s: State, a: Action): State {
  switch (a.t) {
    case 'qty': {
      const it = s.items.find((i) => i.id === a.id)!;
      const q = Math.max(0, Math.min(it.q, a.q));
      const cart = { ...s.cart };
      if (q) cart[a.id] = q; else delete cart[a.id];
      return { ...s, cart };
    }
    case 'cust': return { ...s, cust: a.c };
    case 'addCust': return { ...s, customers: [...s.customers, a.c], cust: a.c };
    case 'disc': return { ...s, disc: { ...s.disc, ...a.d } };
    case 'complete': {
      const items = s.items.map((i) => {
        const l = a.bill.lines.find((x) => x[0] === i.id);
        return l ? { ...i, q: Math.max(0, i.q - l[1]) } : i;
      });
      return {
        ...s, items, cart: {}, cust: WALKIN, disc: { on: false, type: 'pct', val: 0 },
        bills: [{ ...a.bill, fresh: true }, ...s.bills.map((b) => ({ ...b, fresh: false }))],
        nextNo: s.nextNo + 1, todayTotal: s.todayTotal + a.bill.tot,
      };
    }
    case 'reset': return { ...s, cart: {}, cust: WALKIN, disc: { on: false, type: 'pct', val: 0 } };
  }
}

export function calc(s: State) {
  const lines = Object.keys(s.cart).map((k) => ({ it: s.items.find((i) => i.id === +k)!, q: s.cart[+k] }));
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
export const PosProvider = ({ children }: { children: React.ReactNode }) => {
  const [s, d] = useReducer(reducer, init);
  const c = useMemo(() => calc(s), [s]);
  return <Ctx.Provider value={{ s, d, c }}>{children}</Ctx.Provider>;
};
export const usePos = () => useContext(Ctx)!;

export const nowLabel = () => {
  const d = new Date(), h = d.getHours() % 12 || 12;
  return `${h}:${('0' + d.getMinutes()).slice(-2)} ${d.getHours() >= 12 ? 'PM' : 'AM'}`;
};
