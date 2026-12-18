'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Banknote,
  CreditCard,
  Minus,
  Plus,
  Printer,
  Search,
  Smartphone,
  UtensilsCrossed,
} from 'lucide-react';
import { toast } from 'sonner';
import { cafeApi, applyCafePrintResult } from '@/lib/api/cafe';
import { ApiError } from '@/lib/api/client';
import { cn, formatInr } from '@/lib/utils';

type PayMethod = 'CASH' | 'UPI' | 'CARD' | 'CREDIT';
type MenuItem = { id: string; name: string; price: number; isVeg: boolean; categoryId: string; imageUrl?: string };
type CartLine = { item: MenuItem; qty: number };

const PAY_METHODS = [
  { id: 'CASH' as const, label: 'Cash', icon: Banknote },
  { id: 'UPI' as const, label: 'UPI', icon: Smartphone },
  { id: 'CARD' as const, label: 'Card', icon: CreditCard },
  { id: 'CREDIT' as const, label: 'Credit', icon: CreditCard },
];

export default function CafeTablesPage() {
  const qc = useQueryClient();
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [activeCat, setActiveCat] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [payMethod, setPayMethod] = useState<PayMethod>('CASH');
  const [payReference, setPayReference] = useState('');
  const [creditMobile, setCreditMobile] = useState('');
  const [creditInfo, setCreditInfo] = useState<{
    id: string;
    name: string;
    creditLimit: number;
    creditUsed: number;
  } | null>(null);

  const settingsQ = useQuery({ queryKey: ['cafe-settings'], queryFn: cafeApi.settings });
  const tablesQ = useQuery({ queryKey: ['cafe-tables'], queryFn: cafeApi.tables });
  const menuQ = useQuery({ queryKey: ['cafe-menu'], queryFn: cafeApi.menu });
  const ordersQ = useQuery({ queryKey: ['cafe-orders-today'], queryFn: cafeApi.orders });

  const useTables = Boolean(settingsQ.data?.settings?.useTables);
  const tables = tablesQ.data?.tables ?? [];
  const categories = (menuQ.data?.categories ?? []) as Array<{ id: string; name: string; items: MenuItem[] }>;
  const selectedTable = tables.find((t) => t.id === selectedTableId);

  const openTableIds = useMemo(() => {
    const orders = (ordersQ.data?.orders ?? []) as Array<{
      tableId?: string | null;
      status?: string;
      bill?: unknown;
    }>;
    const ids = new Set<string>();
    for (const o of orders) {
      if (o.tableId && o.status !== 'BILLED' && !o.bill) ids.add(o.tableId);
    }
    return ids;
  }, [ordersQ.data]);

  const total = cart.reduce((s, l) => s + Number(l.item.price) * l.qty, 0);

  const lookupCredit = useMutation({
    mutationFn: () => cafeApi.lookupCreditCustomer(creditMobile.trim()),
    onSuccess: (res) => {
      if (!res.found || !res.customer) {
        setCreditInfo(null);
        toast.error('No credit account');
        return;
      }
      setCreditInfo(res.customer);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Lookup failed'),
  });

  const completeTable = useMutation({
    mutationFn: async () => {
      if (!selectedTableId) throw new Error('Select a table');
      const orderType = payMethod === 'CREDIT' ? 'CREDIT' : 'TABLE';
      const body: Record<string, unknown> = {
        orderType,
        tableId: selectedTableId,
        lines: cart.map((l) => ({ menuItemId: l.item.id, quantity: l.qty })),
      };
      if (payMethod === 'CREDIT') body.customerId = creditInfo?.id;

      const orderRes = await cafeApi.createOrder(body);
      const orderId = orderRes.order?.id;
      if (!orderId) throw new Error('Order failed');

      const method = payMethod === 'CREDIT' ? 'CREDIT' : payMethod;
      const settleRes = await cafeApi.settleOrder(orderId, {
        method,
        amount: Number(orderRes.order?.total ?? total),
        ...(payReference.trim() && method !== 'CREDIT' ? { reference: payReference.trim() } : {}),
      });
      return { orderRes, settleRes };
    },
    onSuccess: ({ orderRes, settleRes }) => {
      toast.success(`Table ${selectedTable?.tableNo} · bill closed`);
      applyCafePrintResult(orderRes, { kotOnly: true });
      applyCafePrintResult(settleRes, { billOnly: true });
      setCart([]);
      setSelectedTableId(null);
      setCreditInfo(null);
      setCreditMobile('');
      qc.invalidateQueries({ queryKey: ['cafe-orders-today'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  if (!useTables) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-200 bg-white p-8 text-center">
        <UtensilsCrossed className="mx-auto text-amber-700" size={40} />
        <h1 className="mt-4 text-xl font-bold">Table service off</h1>
        <p className="mt-2 text-sm text-stone-500">
          Enable <strong>table billing</strong> in Settings → Operations, then add tables under Menu → Tables.
        </p>
        <Link href="/cafe/settings" className="mt-4 inline-block text-sm font-semibold text-amber-800 underline">
          Open settings
        </Link>
        <Link href="/cafe/counter" className="mt-2 block text-sm text-stone-500">
          ← Token counter
        </Link>
      </div>
    );
  }

  if (!selectedTableId) {
    return (
      <div>
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-amber-950">Table floor</h1>
            <p className="text-sm text-stone-500">Tap a table → add items → pay when guests leave</p>
          </div>
          <Link href="/cafe/counter" className="text-sm font-semibold text-amber-800">
            Token counter →
          </Link>
        </div>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
          {tables.map((t) => {
            const busy = openTableIds.has(t.id);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTableId(t.id)}
                className={cn(
                  'flex min-h-28 flex-col items-center justify-center rounded-2xl border-2 p-4 transition active:scale-95',
                  busy
                    ? 'border-amber-500 bg-amber-50'
                    : 'border-stone-200 bg-white hover:border-amber-300',
                )}
              >
                <span className="text-2xl font-black text-amber-950">{t.tableNo}</span>
                <span className="mt-1 text-2xs text-stone-500">{t.seats} seats</span>
                <span className={cn('mt-2 rounded-full px-2 py-0.5 text-3xs font-bold', busy ? 'bg-amber-700 text-white' : 'bg-emerald-100 text-emerald-800')}>
                  {busy ? 'Occupied' : 'Free'}
                </span>
              </button>
            );
          })}
        </div>
        {tables.length === 0 && (
          <p className="mt-8 text-center text-stone-500">
            No tables yet ·{' '}
            <Link href="/cafe/menu" className="font-semibold text-amber-800 underline">
              Add in Menu → Tables
            </Link>
          </p>
        )}
      </div>
    );
  }

  const catItems = activeCat
    ? categories.find((c) => c.id === activeCat)?.items ?? []
    : categories.flatMap((c) => c.items ?? []);

  return (
    <div className="flex min-h-[calc(100dvh-6rem)] flex-col lg:flex-row lg:gap-4">
      <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-amber-100 bg-white">
        <div className="flex items-center gap-3 border-b px-4 py-3">
          <button type="button" onClick={() => { setSelectedTableId(null); setCart([]); }} className="text-amber-800">
            <ArrowLeft size={20} />
          </button>
          <div>
            <h1 className="text-lg font-bold">Table {selectedTable?.tableNo}</h1>
            <p className="text-2xs text-stone-500">{selectedTable?.seats} seats · dine-in order</p>
          </div>
        </div>
        <div className="flex gap-1 overflow-x-auto border-b px-2 py-2">
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveCat(c.id)}
              className={cn(
                'shrink-0 rounded-full px-3 py-1.5 text-xs font-bold',
                activeCat === c.id ? 'bg-amber-700 text-white' : 'bg-amber-50 text-amber-900',
              )}
            >
              {c.name}
            </button>
          ))}
        </div>
        <div className="grid flex-1 grid-cols-2 gap-2 overflow-y-auto p-3 sm:grid-cols-3">
          {catItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() =>
                setCart((prev) => {
                  const i = prev.findIndex((l) => l.item.id === item.id);
                  if (i >= 0) {
                    const n = [...prev];
                    n[i] = { ...n[i], qty: n[i].qty + 1 };
                    return n;
                  }
                  return [...prev, { item: { ...item, price: Number(item.price) }, qty: 1 }];
                })
              }
              className="rounded-xl border border-amber-100 p-3 text-left"
            >
              <p className="text-sm font-semibold">{item.name}</p>
              <p className="text-sm font-bold text-amber-800">{formatInr(Number(item.price))}</p>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 flex w-full flex-col rounded-2xl border border-amber-100 bg-white lg:mt-0 lg:w-96">
        <div className="border-b p-4">
          <h2 className="font-bold">Table bill</h2>
          <p className="text-2xl font-black text-amber-950">{formatInr(total)}</p>
        </div>
        <ul className="max-h-48 flex-1 overflow-y-auto p-3">
          {cart.map((l) => (
            <li key={l.item.id} className="mb-2 flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2 text-sm">
              <span>{l.item.name}</span>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setCart((p) => p.map((x) => (x.item.id === l.item.id ? { ...x, qty: x.qty - 1 } : x)).filter((x) => x.qty > 0))}>
                  <Minus size={14} />
                </button>
                <span className="font-bold">{l.qty}</span>
                <button type="button" onClick={() => setCart((p) => p.map((x) => (x.item.id === l.item.id ? { ...x, qty: x.qty + 1 } : x)))}>
                  <Plus size={14} />
                </button>
              </div>
            </li>
          ))}
        </ul>
        <div className="space-y-3 border-t p-4">
          <p className="text-xs font-bold text-stone-600">Payment</p>
          <div className="grid grid-cols-4 gap-2">
            {PAY_METHODS.map((pm) => {
              const Icon = pm.icon;
              return (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => setPayMethod(pm.id)}
                  className={cn(
                    'flex flex-col items-center rounded-xl border-2 py-2 text-3xs font-bold',
                    payMethod === pm.id ? 'border-amber-700 bg-amber-50' : 'border-stone-200',
                  )}
                >
                  <Icon size={16} />
                  {pm.label}
                </button>
              );
            })}
          </div>
          {payMethod === 'CREDIT' && (
            <div className="flex gap-2">
              <input
                placeholder="Credit mobile"
                className="flex-1 rounded-lg border px-2 py-2 text-sm"
                value={creditMobile}
                onChange={(e) => setCreditMobile(e.target.value)}
              />
              <button type="button" onClick={() => lookupCredit.mutate()} className="rounded-lg bg-amber-700 px-3 text-white">
                <Search size={16} />
              </button>
            </div>
          )}
          {creditInfo && payMethod === 'CREDIT' && (
            <p className="text-xs text-emerald-800">{creditInfo.name} · credit OK</p>
          )}
          <button
            type="button"
            disabled={cart.length === 0 || completeTable.isPending || (payMethod === 'CREDIT' && !creditInfo)}
            onClick={() => completeTable.mutate()}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-700 py-3.5 font-bold text-white disabled:opacity-40"
          >
            <Printer size={18} />
            Close table · Print KOT & bill
          </button>
        </div>
      </div>
    </div>
  );
}
