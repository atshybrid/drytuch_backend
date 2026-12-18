'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  CheckCircle2,
  Minus,
  Plus,
  Printer,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { formatInr } from '@/lib/utils';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { MobileFormStepper } from '@/components/mobile/forms/MobileFormStepper';
import { MobileFormBottomBar } from '@/components/mobile/forms/MobileFormBottomBar';
import { BranchSaleCustomerMobile } from '@/features/manufacturing/branches/branch-sale-customer-mobile';
import type { useBranchSale } from '@/features/manufacturing/branches/use-branch-sale';
import {
  formatOutletLotLabel,
  type OutletLotOption,
} from '@/features/manufacturing/outlet-lot-options';
import { MfgField, MfgInput, MfgSelect } from '@/components/manufacturing/manufacturing-ui';

const STEPS = [
  { id: 'customer', label: 'Customer' },
  { id: 'items', label: 'Cart' },
  { id: 'pay', label: 'Pay' },
];

type SaleState = ReturnType<typeof useBranchSale>;

export function BranchSaleMobile({ sale }: { sale: SaleState }) {
  const [step, setStep] = useState(0);
  const [filter, setFilter] = useState('');
  const [lotPick, setLotPick] = useState<{ variantId: string; lots: OutletLotOption[] } | null>(null);

  const {
    branchId,
    customer,
    setCustomer,
    paymentMode,
    setPaymentMode,
    cart,
    catalog,
    catalogMap,
    cartQty,
    setCartQty,
    setCartRate,
    removeFromCart,
    addOne,
    outletLotsFor,
    setCartLot,
    branchSaleLineKey,
    totals,
    stockQ,
    completeSale,
    saveM,
    upiDynamicQrEnabled,
    razorpayCheckoutEnabled,
    upiTransactionRef,
    setUpiTransactionRef,
    branchName,
    lastReceipt,
    startNewSale,
    reprintLastReceipt,
  } = sale;

  useEffect(() => {
    if (step === 2 && cart.length === 0 && !lastReceipt) {
      setStep(1);
    }
  }, [step, cart.length, lastReceipt]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (c) =>
        c.productName.toLowerCase().includes(q) ||
        c.variantName.toLowerCase().includes(q) ||
        (c.sku?.toLowerCase().includes(q) ?? false),
    );
  }, [catalog, filter]);

  const canNext =
    step === 0
      ? customer.customerName.trim().length > 0
      : step === 1
        ? cart.length > 0
        : totals.grand > 0;

  const goNext = () => {
    if (step < STEPS.length - 1) setStep((s) => s + 1);
  };

  const goBack = () => {
    if (step > 0) setStep((s) => s - 1);
  };

  const handleNewSale = () => {
    startNewSale();
    setStep(0);
    setFilter('');
  };

  if (lastReceipt) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-8 text-center">
        <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100">
          <CheckCircle2 size={40} className="text-emerald-700" />
        </div>
        <p className="text-2xs font-bold uppercase tracking-widest text-emerald-800">Bill saved</p>
        <p className="mt-1 text-3xl font-bold text-stone-900 tabular-nums">{formatInr(lastReceipt.grandTotal)}</p>
        <p className="mt-1 font-mono text-sm text-stone-500">{lastReceipt.billNo}</p>
        <p className="mt-2 text-sm text-stone-600">Receipt ready for 80mm printer</p>

        <div className="mt-8 flex w-full max-w-xs flex-col gap-2.5">
          <button
            type="button"
            onClick={() => {
              const ok = reprintLastReceipt();
              if (!ok) toast.error('Allow pop-ups to print');
            }}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-white py-3.5 text-sm font-semibold text-emerald-900 shadow-sm"
          >
            <Printer size={18} /> Print receipt
          </button>
          <button
            type="button"
            onClick={handleNewSale}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-800 py-4 text-base font-bold text-white shadow-lg"
          >
            <Sparkles size={18} /> New sale
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 pb-36">
      <div className="space-y-3">
        <MobileFormStepper steps={STEPS} current={step} />
      </div>

      {step === 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="text-xl font-bold text-stone-900">Who&apos;s buying?</h2>
            <p className="text-sm text-stone-500">Walk-in or registered customer</p>
          </div>
          <BranchSaleCustomerMobile value={customer} onChange={setCustomer} />
        </section>
      )}

      {step === 1 && (
        <section className="space-y-3">
          <div className="flex items-end justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-stone-900">Add to cart</h2>
              <p className="text-sm text-stone-500">Tap product · adjust on checkout</p>
            </div>
            {totals.units > 0 && (
              <span className="rounded-full bg-emerald-700 px-3 py-1 text-xs font-bold text-white">
                {totals.units} in cart
              </span>
            )}
          </div>

          <div className="relative">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Search products…"
              className="w-full rounded-2xl border-0 bg-white py-3.5 pl-11 pr-4 text-base shadow-sm ring-1 ring-stone-200 focus:ring-2 focus:ring-emerald-600/30 outline-none"
            />
          </div>

          {stockQ.isLoading ? (
            <p className="text-sm text-stone-500 py-12 text-center">Loading stock…</p>
          ) : !catalog.length ? (
            <div className="rounded-2xl bg-amber-50 p-5 text-center text-sm text-amber-900 space-y-3">
              <p>No stock — request from HQ</p>
              <Link
                href={`/manufacturing/branches/${branchId}/stock-request`}
                className="inline-flex rounded-2xl bg-amber-600 px-5 py-2.5 font-semibold text-white"
              >
                Request stock
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {filtered.map((item) => {
                const qty = cartQty(item.variantId);
                const inCart = qty > 0;
                const out = item.quantity <= 0;
                return (
                  <button
                    key={item.variantId}
                    type="button"
                    disabled={out}
                    onClick={() => {
                      if (out) return;
                      const result = addOne(item.variantId);
                      if (result === 'pick_lot') {
                        setLotPick({ variantId: item.variantId, lots: outletLotsFor(item.variantId) });
                      }
                    }}
                    className={cn(
                      'relative flex min-h-[118px] flex-col rounded-2xl p-3.5 text-left transition active:scale-[0.97]',
                      out
                        ? 'bg-stone-100 opacity-50'
                        : inCart
                          ? 'bg-emerald-700 text-white shadow-lg'
                          : 'bg-white shadow-sm ring-1 ring-stone-200',
                    )}
                  >
                    {inCart ? (
                      <span className="absolute right-2.5 top-2.5 flex h-7 min-w-7 items-center justify-center rounded-full bg-white px-1.5 text-sm font-bold text-emerald-800">
                        {qty}
                      </span>
                    ) : null}
                    <span
                      className={cn(
                        'text-sm font-bold leading-snug pr-7 line-clamp-2',
                        inCart ? 'text-white' : 'text-stone-900',
                      )}
                    >
                      {item.productName}
                    </span>
                    <span className={cn('text-xs mt-0.5', inCart ? 'text-emerald-100' : 'text-stone-500')}>
                      {item.variantName}
                    </span>
                    <span className={cn('mt-2 text-sm font-bold', inCart ? 'text-white' : 'text-emerald-800')}>
                      {item.unitCost > 0 ? formatInr(item.unitCost) : 'Set rate at pay'}
                    </span>
                    <span className={cn('text-2xs mt-auto pt-1', inCart ? 'text-emerald-200' : 'text-stone-400')}>
                      {out ? 'Out of stock' : `${item.quantity} left`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {step === 2 && (
        <section className="space-y-4">
          <div className="rounded-3xl bg-gradient-to-br from-emerald-800 to-emerald-950 p-5 text-white shadow-lg">
            <p className="text-xs uppercase tracking-widest text-emerald-200/90">Amount to collect</p>
            <p className="text-4xl font-bold tabular-nums mt-1">{formatInr(totals.grand)}</p>
            <p className="text-sm text-emerald-100 mt-2 truncate">{customer.customerName}</p>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-stone-500 mb-2 flex items-center gap-1.5">
              <ShoppingBag size={14} /> {cart.length} items
            </p>
            <ul className="space-y-2">
              {cart.map((line) => {
                const item = catalogMap.get(line.variantId);
                if (!item) return null;
                const lineKey = branchSaleLineKey(line.variantId, line.productionBatchId);
                const lots = item.outletLots ?? [];
                const lotCap =
                  lots.find((l) => l.productionBatchId === line.productionBatchId)?.quantityRemaining ??
                  item.quantity;
                const rate = line.rate || item.unitCost;
                const lineTotal = line.qty * rate * (1 + item.gstPercent / 100);
                const over = line.qty > lotCap;
                return (
                  <li
                    key={lineKey}
                    className={cn(
                      'rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-100',
                      over && 'ring-rose-300 bg-rose-50/50',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="min-w-0">
                        <p className="font-bold text-stone-900">{item.productName}</p>
                        <p className="text-xs text-stone-500">{item.sku ?? item.variantName}</p>
                        {lots.length > 1 ? (
                          <MfgSelect
                            value={line.productionBatchId ?? ''}
                            onChange={(e) => {
                              const picked = lots.find((l) => l.productionBatchId === e.target.value);
                              if (picked) setCartLot(lineKey, picked);
                            }}
                            className="mt-2 text-xs"
                          >
                            <option value="">FIFO (auto)</option>
                            {lots.map((l) => (
                              <option key={l.productionBatchId} value={l.productionBatchId}>
                                {formatOutletLotLabel(l)}
                              </option>
                            ))}
                          </MfgSelect>
                        ) : line.lotNo || line.expiryDate ? (
                          <p className="text-2xs text-amber-900 font-semibold mt-0.5">
                            Batch {line.lotNo ?? '—'}
                            {line.expiryDate
                              ? ` · Exp ${new Date(String(line.expiryDate).slice(0, 10)).toLocaleDateString('en-IN')}`
                              : ''}
                          </p>
                        ) : null}
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-bold text-emerald-900 tabular-nums">{formatInr(lineTotal)}</p>
                        <button
                          type="button"
                          onClick={() => removeFromCart(lineKey)}
                          className="text-2xs text-rose-600 font-medium mt-0.5"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center rounded-xl bg-stone-100 p-1">
                        <button
                          type="button"
                          onClick={() =>
                            setCartQty(lineKey, line.qty - 1, {
                              variantId: line.variantId,
                              productionBatchId: line.productionBatchId,
                            })
                          }
                          className="flex h-10 w-10 items-center justify-center rounded-lg bg-white shadow-sm"
                        >
                          <Minus size={18} />
                        </button>
                        <span className="w-10 text-center text-lg font-bold tabular-nums">{line.qty}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const lot = lots.find((l) => l.productionBatchId === line.productionBatchId);
                            addOne(line.variantId, lot);
                          }}
                          className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-sm"
                        >
                          <Plus size={18} />
                        </button>
                      </div>
                      <label className="flex-1">
                        <span className="text-2xs text-stone-500">Rate ₹</span>
                        <input
                          type="number"
                          value={line.rate}
                          onChange={(e) => setCartRate(lineKey, Number(e.target.value) || 0)}
                          className="mt-0.5 w-full rounded-xl border-0 bg-stone-50 px-3 py-2.5 text-lg font-bold tabular-nums ring-1 ring-stone-200 outline-none focus:ring-emerald-600"
                        />
                      </label>
                    </div>
                    {over ? <p className="text-xs text-rose-700 mt-2">Max stock: {lotCap}</p> : null}
                  </li>
                );
              })}
            </ul>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-stone-500 mb-2">Payment</p>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-stone-100">
              {(['CASH', 'UPI'] as const).map((mode) => {
                const Icon = mode === 'CASH' ? Banknote : Smartphone;
                const active = paymentMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPaymentMode(mode)}
                    className={cn(
                      'flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold transition',
                      active ? 'bg-white text-emerald-900 shadow-sm' : 'text-stone-500',
                    )}
                  >
                    <Icon size={18} />
                    {mode}
                  </button>
                );
              })}
            </div>
            {paymentMode === 'UPI' && !upiDynamicQrEnabled && !razorpayCheckoutEnabled ? (
              <MfgField label="UPI transaction ID (after customer pays)">
                <MfgInput
                  inputMode="numeric"
                  value={upiTransactionRef}
                  onChange={(e) => setUpiTransactionRef(e.target.value)}
                  placeholder="Last 5 digits minimum"
                  autoComplete="off"
                />
              </MfgField>
            ) : paymentMode === 'UPI' ? (
              <p className="text-xs text-stone-500">
                {razorpayCheckoutEnabled
                  ? 'Tap Complete to show Razorpay UPI QR for the customer to scan.'
                  : 'Tap Complete to show UPI QR (or enter transaction ID if needed).'}
              </p>
            ) : null}
          </div>

          <div className="rounded-2xl bg-stone-50 px-4 py-3 text-sm space-y-1.5">
            <div className="flex justify-between text-stone-600">
              <span>Taxable</span>
              <span className="tabular-nums">{formatInr(totals.taxable)}</span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>GST</span>
              <span className="tabular-nums">{formatInr(totals.tax)}</span>
            </div>
          </div>
        </section>
      )}

      <MobileFormBottomBar className="!bottom-[calc(3.5rem+env(safe-area-inset-bottom,0px))] max-w-3xl mx-auto border-0 bg-transparent shadow-none backdrop-blur-none">
        <div className="rounded-2xl border border-stone-200/80 bg-white/95 p-2 shadow-[0_-8px_30px_rgba(0,0,0,0.08)] backdrop-blur-md">
          <div className="flex gap-2">
            {step > 0 ? (
              <button
                type="button"
                onClick={goBack}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-stone-100 text-stone-700"
                aria-label="Back"
              >
                <ArrowLeft size={20} />
              </button>
            ) : null}
            {step < 2 ? (
              <button
                type="button"
                disabled={!canNext}
                onClick={goNext}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-800 py-3.5 text-base font-bold text-white disabled:opacity-40"
              >
                {step === 1
                  ? totals.grand > 0
                    ? `Checkout ${formatInr(totals.grand)}`
                    : 'Review & set price'
                  : 'Continue'}
                <ArrowRight size={18} />
              </button>
            ) : (
              <button
                type="button"
                disabled={saveM.isPending || totals.grand <= 0}
                onClick={completeSale}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3.5 text-base font-bold text-white disabled:opacity-40"
              >
                <CheckCircle2 size={20} />
                {saveM.isPending ? 'Saving…' : `Complete · ${formatInr(totals.grand)}`}
              </button>
            )}
          </div>
        </div>
      </MobileFormBottomBar>

      {lotPick ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-4 shadow-xl space-y-3">
            <p className="font-bold text-stone-900">Select batch / lot</p>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {lotPick.lots.map((lot) => (
                <button
                  key={lot.productionBatchId}
                  type="button"
                  className="w-full rounded-xl border border-stone-200 px-3 py-3 text-left text-sm"
                  onClick={() => {
                    addOne(lotPick.variantId, lot);
                    setLotPick(null);
                  }}
                >
                  {formatOutletLotLabel(lot)}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="w-full rounded-xl bg-stone-100 py-3 text-sm font-semibold"
              onClick={() => setLotPick(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
