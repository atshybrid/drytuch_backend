'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Minus, Plus, Receipt, Search, ShoppingCart, Trash2 } from 'lucide-react';
import { formatInr } from '@/lib/utils';
import { cn } from '@/lib/utils';
import { MfgBtn, MfgCard, MfgField, MfgInput, MfgSelect } from '@/components/manufacturing/manufacturing-ui';
import { BranchCustomerPicker } from '@/features/manufacturing/branches/branch-customer-picker';
import type { useBranchSale } from '@/features/manufacturing/branches/use-branch-sale';
import {
  formatOutletLotLabel,
  type OutletLotOption,
} from '@/features/manufacturing/outlet-lot-options';

type SaleState = ReturnType<typeof useBranchSale>;

export function BranchSaleDesktop({ sale }: { sale: SaleState }) {
  const [filter, setFilter] = useState('');
  const [lotPick, setLotPick] = useState<{ variantId: string; lots: OutletLotOption[] } | null>(null);

  const {
    branchId,
    branchName,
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
  } = sale;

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

  return (
    <div className="space-y-5 max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-2xs font-bold uppercase tracking-wide text-emerald-800">Retail counter</p>
          <h2 className="text-xl font-bold text-stone-900">Branch sale · {branchName}</h2>
          <p className="text-sm text-stone-500 mt-0.5">Add products from stock · GST exclusive · 80mm receipt on save</p>
        </div>
        <div className="flex gap-4 text-sm rounded-xl border border-stone-200 bg-white px-4 py-2 shadow-sm">
          <span><strong className="text-emerald-900">{totals.lineCount}</strong> lines</span>
          <span><strong className="text-emerald-900">{totals.units}</strong> units</span>
          <span className="font-bold text-emerald-900">{formatInr(totals.grand)}</span>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left — customer & catalog */}
        <div className="lg:col-span-7 space-y-4">
          <MfgCard className="p-4 space-y-3">
            <p className="font-semibold text-sm text-stone-800">Customer & payment</p>
            <BranchCustomerPicker value={customer} onChange={setCustomer} />
            <div className="grid gap-3 sm:grid-cols-2">
              <MfgField label="Payment mode">
                <MfgSelect
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as 'CASH' | 'UPI')}
                >
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                </MfgSelect>
              </MfgField>
            </div>
            {paymentMode === 'UPI' && !upiDynamicQrEnabled && !razorpayCheckoutEnabled ? (
              <MfgField label="UPI transaction ID">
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
                  ? 'Complete sale shows Razorpay UPI QR for the customer to scan.'
                  : 'Complete sale opens a dynamic UPI QR; you can switch to manual ref from that screen.'}
              </p>
            ) : null}
          </MfgCard>

          <MfgCard className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-sm">Product catalog (in stock)</p>
              <div className="relative w-full sm:w-56">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                <MfgInput
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Search…"
                  className="pl-9"
                />
              </div>
            </div>

            {stockQ.isLoading ? (
              <p className="text-sm text-stone-500">Loading stock…</p>
            ) : !catalog.length ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-900 space-y-2">
                <p>No finished goods in this branch warehouse.</p>
                <Link href={`/manufacturing/branches/${branchId}/stock-request`}>
                  <MfgBtn size="sm" variant="secondary">Request stock from HQ</MfgBtn>
                </Link>
              </div>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {filtered.map((item) => {
                  const qty = cartQty(item.variantId);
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
                        'relative rounded-xl border p-3 text-left transition hover:shadow-sm',
                        out
                          ? 'border-stone-100 bg-stone-50 opacity-50 cursor-not-allowed'
                          : qty > 0
                            ? 'border-emerald-500 bg-emerald-50/80 ring-1 ring-emerald-500/30'
                            : 'border-stone-200 bg-white hover:border-emerald-300',
                      )}
                    >
                      {qty > 0 ? (
                        <span className="absolute right-2 top-2 rounded-full bg-emerald-700 px-2 py-0.5 text-xs font-bold text-white">
                          {qty}
                        </span>
                      ) : null}
                      <p className="font-semibold text-sm text-stone-900 pr-8 line-clamp-2">{item.productName}</p>
                      <p className="text-xs text-stone-500">{item.variantName}</p>
                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span className="font-bold text-emerald-800">{formatInr(item.unitCost)}</span>
                        <span className="text-stone-400">{out ? 'Out' : `Stock ${item.quantity}`}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </MfgCard>
        </div>

        {/* Right — cart & checkout */}
        <div className="lg:col-span-5">
          <MfgCard className="p-4 space-y-4 sticky top-4">
            <div className="flex items-center gap-2">
              <ShoppingCart size={18} className="text-emerald-800" />
              <p className="font-semibold">Bill ({cart.length})</p>
            </div>

            {!cart.length ? (
              <p className="text-sm text-stone-500 py-8 text-center">Click products to add to bill</p>
            ) : (
              <ul className="divide-y divide-stone-100 max-h-[min(50vh,420px)] overflow-y-auto -mx-1">
                {cart.map((line) => {
                  const item = catalogMap.get(line.variantId);
                  if (!item) return null;
                  const lineKey = branchSaleLineKey(line.variantId, line.productionBatchId);
                  const lots = item.outletLots ?? [];
                  const lotCap =
                    lots.find((l) => l.productionBatchId === line.productionBatchId)?.quantityRemaining ??
                    item.quantity;
                  const over = line.qty > lotCap;
                  const lineTotal =
                    line.qty * (line.rate || item.unitCost) * (1 + item.gstPercent / 100);
                  return (
                    <li key={lineKey} className={cn('py-3 px-1 space-y-2', over && 'bg-red-50 rounded-lg')}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium text-sm truncate">{item.productName}</p>
                          <p className="text-2xs text-stone-500">{item.sku ?? item.variantName}</p>
                          {lots.length > 1 ? (
                            <MfgField label="FG batch" className="mt-1.5">
                              <MfgSelect
                                value={line.productionBatchId ?? ''}
                                onChange={(e) => {
                                  const picked = lots.find((l) => l.productionBatchId === e.target.value);
                                  if (picked) setCartLot(lineKey, picked);
                                }}
                                className="text-xs"
                              >
                                <option value="">FIFO (auto)</option>
                                {lots.map((l) => (
                                  <option key={l.productionBatchId} value={l.productionBatchId}>
                                    {formatOutletLotLabel(l)}
                                  </option>
                                ))}
                              </MfgSelect>
                            </MfgField>
                          ) : line.lotNo || line.expiryDate ? (
                            <p className="text-2xs text-amber-900 font-medium mt-0.5">
                              Batch {line.lotNo ?? '—'}
                              {line.expiryDate
                                ? ` · Exp ${new Date(String(line.expiryDate).slice(0, 10)).toLocaleDateString('en-IN')}`
                                : ''}
                            </p>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromCart(lineKey)}
                          className="text-stone-400 hover:text-rose-600 shrink-0"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2 items-end">
                        <div className="flex items-center gap-0.5 col-span-1">
                          <button
                            type="button"
                            onClick={() => setCartQty(lineKey, line.qty - 1, { variantId: line.variantId, productionBatchId: line.productionBatchId })}
                            className="h-8 w-8 rounded-lg border border-stone-200 flex items-center justify-center"
                          >
                            <Minus size={14} />
                          </button>
                          <span className="w-8 text-center text-sm font-bold tabular-nums">{line.qty}</span>
                          <button
                            type="button"
                            onClick={() => {
                              const lot = lots.find((l) => l.productionBatchId === line.productionBatchId);
                              addOne(line.variantId, lot);
                            }}
                            className="h-8 w-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center"
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                        <MfgInput
                          type="number"
                          value={line.rate}
                          onChange={(e) => setCartRate(lineKey, Number(e.target.value) || 0)}
                          placeholder="Rate"
                          className="col-span-1 text-sm"
                        />
                        <p className="text-sm font-semibold text-right tabular-nums col-span-1">
                          {formatInr(lineTotal)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="border-t border-stone-100 pt-3 space-y-1 text-sm">
              <div className="flex justify-between text-stone-600">
                <span>Taxable</span>
                <span>{formatInr(totals.taxable)}</span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>GST</span>
                <span>{formatInr(totals.tax)}</span>
              </div>
              <div className="flex justify-between text-lg font-bold text-emerald-900 pt-2">
                <span>Total</span>
                <span>{formatInr(totals.grand)}</span>
              </div>
            </div>

            <MfgBtn
              className="w-full"
              onClick={completeSale}
              disabled={saveM.isPending || totals.grand <= 0}
            >
              <Receipt size={16} className="mr-1.5" />
              {saveM.isPending ? 'Saving…' : 'Complete sale & print'}
            </MfgBtn>
          </MfgCard>
        </div>
      </div>

      {lotPick ? (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-4">
          <MfgCard className="w-full max-w-md p-4 space-y-3 shadow-xl">
            <p className="font-semibold text-stone-900">Select batch / lot</p>
            <p className="text-sm text-stone-500">
              {catalogMap.get(lotPick.variantId)?.productName ?? 'Product'}
            </p>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {lotPick.lots.map((lot) => (
                <button
                  key={lot.productionBatchId}
                  type="button"
                  className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-left text-sm hover:border-emerald-400 hover:bg-emerald-50/80"
                  onClick={() => {
                    addOne(lotPick.variantId, lot);
                    setLotPick(null);
                  }}
                >
                  {formatOutletLotLabel(lot)}
                </button>
              ))}
            </div>
            <MfgBtn variant="secondary" className="w-full" onClick={() => setLotPick(null)}>
              Cancel
            </MfgBtn>
          </MfgCard>
        </div>
      ) : null}
    </div>
  );
}
