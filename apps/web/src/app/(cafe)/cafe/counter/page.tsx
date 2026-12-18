'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  CheckCircle2,
  CreditCard,
  LayoutGrid,
  Minus,
  Plus,
  Printer,
  Search,
  ShoppingBag,
  Smartphone,
  Ticket,
} from 'lucide-react';
import { toast } from 'sonner';
import { cafeApi, applyCafePrintResult } from '@/lib/api/cafe';
import { formatInr, cn } from '@/lib/utils';
import { ApiError } from '@/lib/api/client';
import {
  PassCreditVerify,
  type CreditTransaction,
  type PassTransaction,
} from '@/components/cafe/pass-credit-verify';

type MobileTab = 'menu' | 'cart';
type CounterStep = 'items' | 'pay';
type PaymentMode = 'CASH' | 'UPI' | 'CARD' | 'PASS' | 'CREDIT';

const PAYMENT_MODES: {
  id: PaymentMode;
  label: string;
  icon: typeof Banknote;
  hint: string;
}[] = [
  { id: 'CASH', label: 'Cash', icon: Banknote, hint: 'Collect cash · print token + bill' },
  { id: 'UPI', label: 'UPI', icon: Smartphone, hint: 'UPI payment · print receipt' },
  { id: 'CARD', label: 'Card', icon: CreditCard, hint: 'Card payment · print receipt' },
  { id: 'PASS', label: 'Meal pass', icon: Ticket, hint: 'Verify mobile + OTP · pass items only' },
  { id: 'CREDIT', label: 'Credit', icon: CreditCard, hint: 'Company account · bill monthly' },
];

type MenuItem = {
  id: string;
  name: string;
  price: number;
  isVeg: boolean;
  categoryId: string;
  imageUrl?: string;
  passEligible?: boolean;
};

type CartLine = { item: MenuItem; qty: number };

function orderTypeForPayment(payment: PaymentMode): 'TOKEN' | 'PASS' | 'CREDIT' {
  if (payment === 'PASS') return 'PASS';
  if (payment === 'CREDIT') return 'CREDIT';
  return 'TOKEN';
}

export default function CafeCounterPage() {
  const qc = useQueryClient();
  const [step, setStep] = useState<CounterStep>('items');
  const [mobileTab, setMobileTab] = useState<MobileTab>('menu');
  const [activeCat, setActiveCat] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [lastToken, setLastToken] = useState<string | null>(null);
  const [payment, setPayment] = useState<PaymentMode>('CASH');
  const [payReference, setPayReference] = useState('');
  const [customerName, setCustomerName] = useState('');

  const [creditMobile, setCreditMobile] = useState('');
  const [creditInfo, setCreditInfo] = useState<{
    id: string;
    name: string;
    mobile: string;
    creditLimit: number;
    creditUsed: number;
  } | null>(null);
  const [passMobile, setPassMobile] = useState('');
  const [passOtp, setPassOtp] = useState('');
  const [passInfo, setPassInfo] = useState<{
    passId: string;
    customerName: string;
    planName: string;
    redeemedToday: boolean;
    rulesSummary?: string[];
  } | null>(null);
  const [passTransactions, setPassTransactions] = useState<PassTransaction[]>([]);
  const [creditTransactions, setCreditTransactions] = useState<CreditTransaction[]>([]);

  const settingsQ = useQuery({ queryKey: ['cafe-settings'], queryFn: cafeApi.settings });
  const menuQ = useQuery({ queryKey: ['cafe-menu'], queryFn: cafeApi.menu });

  const settings = settingsQ.data?.settings as Record<string, boolean | string> | undefined;
  const useTables = Boolean(settings?.useTables);
  const hasKotPrinter = Boolean(String(settings?.kotPrinterUrl ?? '').trim());
  const hasBillPrinter = Boolean(String(settings?.billPrinterUrl ?? '').trim());
  const wifiPrint = hasKotPrinter || hasBillPrinter;

  const categories = (menuQ.data?.categories ?? []) as Array<{
    id: string;
    name: string;
    items: MenuItem[];
  }>;

  const cartQtyMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of cart) m.set(l.item.id, l.qty);
    return m;
  }, [cart]);

  const visibleCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    let cats = activeCat ? categories.filter((c) => c.id === activeCat) : categories;
    if (!q) return cats;
    return cats
      .map((cat) => ({
        ...cat,
        items: (cat.items ?? []).filter((item) => item.name.toLowerCase().includes(q)),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [categories, activeCat, search]);

  const total = useMemo(
    () => cart.reduce((s, l) => s + Number(l.item.price) * l.qty, 0),
    [cart],
  );

  const itemCount = cart.reduce((s, l) => s + l.qty, 0);
  const inSearchMode = search.trim().length > 0;
  const activeCategory = categories.find((c) => c.id === activeCat);
  const showCategoryPicker = !inSearchMode && !activeCat;
  const isPassPay = payment === 'PASS';
  const isCreditPay = payment === 'CREDIT';

  useEffect(() => {
    setPassInfo(null);
    setPassTransactions([]);
    setPassOtp('');
  }, [passMobile]);

  useEffect(() => {
    setCreditInfo(null);
    setCreditTransactions([]);
  }, [creditMobile]);

  useEffect(() => {
    if (
      categories.length > 0 &&
      !activeCat &&
      !inSearchMode &&
      typeof window !== 'undefined' &&
      window.innerWidth >= 1024
    ) {
      setActiveCat(categories[0].id);
    }
  }, [categories, activeCat, inSearchMode]);

  function resetAfterSale(token: string | null) {
    setCart([]);
    setStep('items');
    setPayment('CASH');
    setPayReference('');
    setPassInfo(null);
    setPassOtp('');
    setPassMobile('');
    setPassTransactions([]);
    setCreditInfo(null);
    setCreditMobile('');
    setCreditTransactions([]);
    setCustomerName('');
    setLastToken(token);
    setMobileTab('menu');
  }

  const lookupCredit = useMutation({
    mutationFn: () => cafeApi.lookupCreditCustomer(creditMobile.trim()),
    onSuccess: (res) => {
      if (!res.found || !res.customer) {
        setCreditInfo(null);
        setCreditTransactions([]);
        toast.error('No credit account for this mobile');
        return;
      }
      setCreditInfo(res.customer);
      setCreditTransactions(
        (res.recentTransactions ?? []).map((t) => ({
          ...t,
          billNo: t.billNo ?? undefined,
        })),
      );
      toast.success(`Credit OK · ${res.customer.name}`);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Lookup failed'),
  });

  const lookupPass = useMutation({
    mutationFn: () => cafeApi.lookupPass(passMobile.trim()),
    onSuccess: (res) => {
      if (!res.found || !res.pass) {
        setPassInfo(null);
        setPassTransactions([]);
        toast.error('No active pass for this mobile');
        return;
      }
      if (res.redeemedToday) toast.error('Pass already used today');
      setPassInfo({
        passId: res.pass.id,
        customerName: res.customer?.name ?? '',
        planName: res.planName ?? res.pass.plan?.name ?? 'Pass',
        redeemedToday: !!res.redeemedToday,
        rulesSummary: res.rulesSummary,
      });
      setPassTransactions(res.recentRedemptions ?? []);
      toast.success(`Pass found · ${res.customer?.name}`);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Lookup failed'),
  });

  const generateOtp = useMutation({
    mutationFn: () => cafeApi.generatePassOtp(passInfo!.passId),
    onSuccess: (res) => {
      setPassOtp(res.otp);
      toast.success(`OTP · ${res.otp}`, { duration: 8000 });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'OTP failed'),
  });

  const completeCheckout = useMutation({
    mutationFn: async () => {
      const orderType = orderTypeForPayment(payment);
      const body: Record<string, unknown> = {
        orderType,
        lines: cart.map((l) => ({ menuItemId: l.item.id, quantity: l.qty })),
      };
      if (customerName.trim()) body.customerName = customerName.trim();
      if (payment === 'CREDIT') body.customerId = creditInfo?.id;
      if (payment === 'PASS') {
        body.passId = passInfo?.passId;
        body.passOtp = passOtp;
        body.customerName = passInfo?.customerName;
      }

      const orderRes = await cafeApi.createOrder(body);
      const orderId = orderRes.order?.id;
      if (!orderId) throw new Error('Order could not be created');

      const settleBody: Record<string, unknown> = {
        method: payment,
        amount: Number(orderRes.order?.total ?? total),
      };
      if (payReference.trim() && payment !== 'CREDIT' && payment !== 'PASS') {
        settleBody.reference = payReference.trim();
      }

      const settleRes = await cafeApi.settleOrder(orderId, settleBody);
      return { orderRes, settleRes };
    },
    onSuccess: ({ orderRes, settleRes }) => {
      const token = orderRes.tokenNo ?? orderRes.order?.tokenNo ?? null;
      toast.success(token ? `Done · Token ${token}` : 'Order complete');
      applyCafePrintResult(orderRes, { kotOnly: true });
      applyCafePrintResult(settleRes, { billOnly: true, successMessage: 'Bill printed' });
      resetAfterSale(token);
      qc.invalidateQueries({ queryKey: ['cafe-kots'] });
      qc.invalidateQueries({ queryKey: ['cafe-tokens'] });
      qc.invalidateQueries({ queryKey: ['cafe-dashboard'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Checkout failed'),
  });

  function addItem(item: MenuItem) {
    setCart((prev) => {
      const i = prev.findIndex((l) => l.item.id === item.id);
      if (i >= 0) {
        const next = [...prev];
        next[i] = { ...next[i], qty: next[i].qty + 1 };
        return next;
      }
      return [...prev, { item, qty: 1 }];
    });
  }

  function changeQty(id: string, delta: number) {
    setCart((prev) =>
      prev
        .map((l) => (l.item.id === id ? { ...l, qty: l.qty + delta } : l))
        .filter((l) => l.qty > 0),
    );
  }

  function onPaymentChange(next: PaymentMode) {
    setPayment(next);
    if (next !== 'PASS') {
      setPassInfo(null);
      setPassOtp('');
      setPassMobile('');
      setPassTransactions([]);
    }
    if (next !== 'CREDIT') {
      setCreditInfo(null);
      setCreditMobile('');
      setCreditTransactions([]);
    }
  }

  const creditAvail = creditInfo ? creditInfo.creditLimit - creditInfo.creditUsed : 0;

  const passCartOk =
    !isPassPay ||
    (cart.length > 0 &&
      cart.length <= 3 &&
      cart.every((l) => l.item.passEligible !== false));

  const canPay =
    cart.length > 0 &&
    passCartOk &&
    (!isPassPay || (passInfo && !passInfo.redeemedToday && passOtp.trim().length === 6)) &&
    (!isCreditPay || (!!creditInfo && total <= creditAvail));

  const payPanel = (
    <div className="space-y-3 p-3">
      <button
        type="button"
        onClick={() => setStep('items')}
        className="flex items-center gap-1 text-sm font-semibold text-amber-800"
      >
        <ArrowLeft size={16} /> Back to items
      </button>

      <div className="rounded-2xl bg-amber-50 p-3">
        <p className="text-2xs font-semibold uppercase text-amber-800/70">Token counter · {itemCount} items</p>
        <p className="mt-1 text-2xl font-black text-amber-950">
          {isPassPay ? 'Pass (₹0)' : formatInr(total)}
        </p>
      </div>

      <div>
        <p className="mb-2 text-sm font-bold text-stone-800">How are they paying?</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {PAYMENT_MODES.map((pm) => {
            const Icon = pm.icon;
            return (
              <button
                key={pm.id}
                type="button"
                onClick={() => onPaymentChange(pm.id)}
                className={cn(
                  'flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border-2 px-1 py-2 text-2xs font-bold',
                  payment === pm.id
                    ? 'border-amber-700 bg-amber-50 text-amber-950'
                    : 'border-stone-200 bg-stone-50 text-stone-600',
                )}
              >
                <Icon size={18} />
                {pm.label}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-2xs text-stone-500">
          {PAYMENT_MODES.find((p) => p.id === payment)?.hint}
        </p>
      </div>

      {isPassPay && (
        <PassCreditVerify
          mode="PASS"
          mobile={passMobile}
          onMobileChange={setPassMobile}
          onLookup={() => lookupPass.mutate()}
          lookupPending={lookupPass.isPending}
          passInfo={passInfo}
          passOtp={passOtp}
          onPassOtpChange={setPassOtp}
          onGenerateOtp={() => generateOtp.mutate()}
          generateOtpPending={generateOtp.isPending}
          passTransactions={passTransactions}
          cartTotal={total}
          passCartOk={passCartOk}
        />
      )}

      {isCreditPay && (
        <PassCreditVerify
          mode="CREDIT"
          mobile={creditMobile}
          onMobileChange={setCreditMobile}
          onLookup={() => lookupCredit.mutate()}
          lookupPending={lookupCredit.isPending}
          creditInfo={creditInfo}
          creditTransactions={creditTransactions}
          cartTotal={total}
          passCartOk
        />
      )}

      {(payment === 'UPI' || payment === 'CARD') && (
        <input
          placeholder={payment === 'UPI' ? 'UPI ref (optional)' : 'Card ref (optional)'}
          className="w-full rounded-xl border px-3 py-2.5 text-sm"
          value={payReference}
          onChange={(e) => setPayReference(e.target.value)}
        />
      )}

      {(isPassPay || isCreditPay) && canPay && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
          <CheckCircle2 size={16} />
          Verified · KOT + bill will print
        </div>
      )}

      <button
        type="button"
        disabled={!canPay || completeCheckout.isPending}
        onClick={() => completeCheckout.mutate()}
        className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-amber-700 text-base font-bold text-white disabled:opacity-40"
      >
        <Printer size={20} />
        {completeCheckout.isPending
          ? 'Processing…'
          : isPassPay
            ? 'Redeem pass · Print'
            : isCreditPay
              ? `Credit ${formatInr(total)} · Print`
              : `Pay ${formatInr(total)} · Print`}
      </button>
      <p className="text-center text-3xs text-stone-400">
        KOT → kitchen · Bill → customer {wifiPrint ? '· WiFi' : '· browser print'}
      </p>
      <div className="rounded-xl bg-stone-50 px-3 py-2 text-2xs text-stone-500">
        <p className="font-semibold text-stone-600">Demo</p>
        <p>Pass · <strong className="text-stone-700">9502337776</strong> · OTP <strong>123456</strong></p>
        <p>Credit · <strong className="text-stone-700">9502337777</strong> · limit ₹50,000</p>
      </div>
    </div>
  );

  const stepBar = (
    <div className="flex gap-1 border-b border-amber-100 bg-white px-2 py-2">
      {[
        { id: 'items' as const, label: '1 · Add items' },
        { id: 'pay' as const, label: '2 · Pay & print' },
      ].map((s) => (
        <div
          key={s.id}
          className={cn(
            'flex-1 rounded-lg py-1.5 text-center text-2xs font-bold',
            step === s.id ? 'bg-amber-700 text-white' : 'bg-amber-50 text-amber-900/50',
          )}
        >
          {s.label}
        </div>
      ))}
    </div>
  );

  const cartPanel = (
    <>
      {stepBar}
      {step === 'items' && (
        <>
          <div className="border-b border-amber-50 bg-amber-50/50 px-3 py-2.5">
            <p className="text-2xs font-semibold uppercase text-amber-900/60">Walk-in token counter</p>
            <input
              placeholder="Customer name (optional)"
              className="mt-2 w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
            {useTables && (
              <Link
                href="/cafe/tables"
                className="mt-2 inline-flex text-xs font-semibold text-amber-800 underline"
              >
                Dine-in? Open table floor →
              </Link>
            )}
          </div>
          <div className="flex min-h-0 flex-1 flex-col p-3">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-bold text-stone-800">
                Cart {itemCount > 0 && <span className="text-amber-700">({itemCount})</span>}
              </h2>
              <div className="flex items-center gap-2">
                {itemCount > 0 && <span className="text-lg font-black text-amber-900">{formatInr(total)}</span>}
                {cart.length > 0 && (
                  <button type="button" onClick={() => setCart([])} className="text-xs text-red-600">
                    Clear
                  </button>
                )}
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {cart.length === 0 ? (
                <div className="flex flex-col items-center py-12 text-stone-400">
                  <ShoppingBag size={40} className="mb-2 opacity-40" />
                  <p className="text-sm">Tap menu items</p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {cart.map((l) => (
                    <li key={l.item.id} className="flex items-center gap-3 rounded-2xl bg-amber-50/80 px-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{l.item.name}</p>
                        <p className="text-xs text-stone-500">{formatInr(Number(l.item.price))}</p>
                      </div>
                      <div className="flex items-center rounded-xl bg-white ring-1 ring-stone-200">
                        <button type="button" onClick={() => changeQty(l.item.id, -1)} className="flex h-10 w-10 items-center justify-center">
                          <Minus size={18} />
                        </button>
                        <span className="w-8 text-center text-sm font-bold">{l.qty}</span>
                        <button type="button" onClick={() => addItem(l.item)} className="flex h-10 w-10 items-center justify-center">
                          <Plus size={18} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={() => {
                setStep('pay');
                setMobileTab('cart');
              }}
              className="mt-auto flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-amber-700 text-base font-bold text-white disabled:opacity-40"
            >
              Next · Choose payment
              <ArrowRight size={18} />
            </button>
          </div>
        </>
      )}
      {step === 'pay' && payPanel}
      {lastToken && step === 'items' && (
        <p className="mx-3 mb-3 text-center text-xs text-emerald-700">Last token · <strong>{lastToken}</strong></p>
      )}
    </>
  );

  const cartHeaderPill = () =>
    itemCount > 0 ? (
      <button
        type="button"
        onClick={() => setMobileTab('cart')}
        className="flex shrink-0 items-center gap-2 rounded-xl bg-amber-700 px-3 py-2 text-white"
      >
        <span className="text-xs font-bold">{itemCount}</span>
        <span className="text-sm font-black">{formatInr(total)}</span>
      </button>
    ) : null;

  const itemGrid = (items: MenuItem[]) => (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-3">
      {items.map((item) => {
        const qty = cartQtyMap.get(item.id) ?? 0;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => addItem({ ...item, price: Number(item.price) })}
            className={cn(
              'relative flex flex-col overflow-hidden rounded-2xl border bg-white text-left shadow-sm active:scale-[0.97]',
              qty > 0 ? 'border-amber-500 ring-2 ring-amber-200' : 'border-amber-100',
            )}
          >
            {qty > 0 && (
              <span className="absolute right-2 top-2 z-10 flex h-7 min-w-7 items-center justify-center rounded-full bg-amber-700 text-xs font-bold text-white">
                {qty}
              </span>
            )}
            <div className="relative flex h-20 items-center justify-center bg-linear-to-b from-amber-50 to-white sm:h-24">
              {item.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.imageUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="text-3xl opacity-30">🍽</span>
              )}
              <span className={cn('absolute left-2 top-2 h-2.5 w-2.5 rounded-full ring-2 ring-white', item.isVeg ? 'bg-green-600' : 'bg-red-600')} />
              {item.passEligible !== false && (
                <span className="absolute bottom-1 right-1 rounded bg-amber-100 px-1 text-3xs font-semibold text-amber-800">
                  Pass OK
                </span>
              )}
            </div>
            <div className="flex flex-1 flex-col p-2.5">
              <p className="line-clamp-2 text-sm font-semibold">{item.name}</p>
              <p className="mt-auto pt-1 text-right text-sm font-bold text-amber-800">{formatInr(Number(item.price))}</p>
            </div>
          </button>
        );
      })}
    </div>
  );

  const menuPanel = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="sticky top-0 z-10 border-b border-amber-100 bg-white/95 backdrop-blur-sm">
        <div className="flex items-center gap-2 px-3 py-2">
          {showCategoryPicker ? (
            <p className="flex-1 text-sm font-bold">Pick category</p>
          ) : (
            <button
              type="button"
              onClick={() => { setActiveCat(null); setSearch(''); }}
              className="flex flex-1 items-center gap-1 text-sm font-bold lg:pointer-events-none"
            >
              <ArrowLeft size={18} className="lg:hidden" />
              {inSearchMode ? 'Search' : activeCategory?.name}
            </button>
          )}
          <div className="relative flex-2">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              placeholder="Search…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border bg-stone-50 py-2 pl-9 pr-3 text-sm"
            />
          </div>
          {cartHeaderPill()}
        </div>
      </div>
      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-36 shrink-0 overflow-y-auto border-r bg-white lg:block">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCat(cat.id)}
              className={cn(
                'block w-full border-l-4 px-3 py-3 text-left text-sm font-bold',
                activeCat === cat.id ? 'border-amber-700 bg-amber-50' : 'border-transparent',
              )}
            >
              {cat.name}
            </button>
          ))}
        </aside>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {showCategoryPicker ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCat(cat.id)}
                  className="min-h-28 rounded-2xl border-2 border-amber-100 bg-white p-4 font-bold"
                >
                  {cat.name}
                </button>
              ))}
            </div>
          ) : (
            visibleCategories.map((cat) => <div key={cat.id}>{itemGrid(cat.items ?? [])}</div>)
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-[calc(100dvh-4.5rem)] flex-col lg:min-h-dvh lg:flex-row lg:overflow-hidden lg:rounded-2xl lg:border lg:border-amber-100">
      <div className={cn('flex min-h-0 flex-1 flex-col bg-[#faf8f5]', mobileTab !== 'menu' && 'hidden lg:flex')}>
        <div className="hidden border-b bg-white px-4 py-2 lg:flex lg:justify-between">
          <div>
            <h1 className="text-lg font-bold">Token counter</h1>
            <p className="text-2xs text-stone-500">Walk-in · pay at counter</p>
          </div>
          {cartHeaderPill()}
        </div>
        {menuPanel}
      </div>
      <div className={cn('flex w-full flex-col bg-white lg:w-96 lg:border-l lg:border-amber-100', mobileTab !== 'cart' && 'hidden lg:flex')}>
        {cartPanel}
      </div>
      <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-white lg:hidden">
        <div className="flex">
          <button type="button" onClick={() => setMobileTab('menu')} className={cn('flex flex-1 flex-col items-center py-2 text-xs', mobileTab === 'menu' ? 'text-amber-800' : 'text-stone-500')}>
            <LayoutGrid size={22} /> Menu
          </button>
          <button type="button" onClick={() => setMobileTab('cart')} className={cn('relative flex flex-1 flex-col items-center py-2 text-xs', mobileTab === 'cart' ? 'text-amber-800' : 'text-stone-500')}>
            <ShoppingBag size={22} /> Pay
          </button>
        </div>
      </div>
    </div>
  );
}
