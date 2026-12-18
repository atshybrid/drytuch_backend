'use client';

import Link from 'next/link';
import { useLayoutEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, IndianRupee, Package, Plus, QrCode, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { MobileDataList } from '@/components/mobile/MobileDataList';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import {
  mfgCan,
  mfgCanApprovePayments,
  mfgCanFinance,
} from '@/lib/mfg-permissions';
import { cn, formatInr } from '@/lib/utils';
import { SalesBillPrintSheet } from './sales-bill-print-sheet';
import { SalesCollectSheet, useSalesCollect } from './sales-collect-sheet';
import { SupplyBillCard } from './supply-bill-card';
import {
  SALES_FILTERS,
  billCollectable,
  billDaysLeft,
  customerKey,
  daysLeftLabel,
  formatSalesDate,
  payModeLabel,
  type SupplyBill,
} from './sales-bill-utils';
import {
  useInvoiceSettings,
  usePendingPayments,
  useSalesDashboard,
  useSupplyBills,
} from './queries/use-sales-dashboard';
import {
  RetailUpiChannelBadge,
  UpiPaymentProofThumb,
} from '@/components/manufacturing/retail-upi-payment-ui';
import type { PendingPayment } from './sales-bill-utils';

type Props = {
  basePath?: string;
};

export function SalesMobileList({ basePath = '/manufacturing' }: Props) {
  const searchParams = useSearchParams();
  const highlightBillId = searchParams.get('bill');
  const qc = useQueryClient();
  const canFinance = mfgCanFinance();
  const canCollect = mfgCan('manufacture.sales.collect');
  const canApprove = mfgCanApprovePayments();
  const canCreate = mfgCan('manufacture.sales.create');

  const [filter, setFilter] = useState('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [anchorCustomer, setAnchorCustomer] = useState<string | null>(null);

  const dashQ = useSalesDashboard();
  const { bills, isLoading, isError, refetch, openReceivables } = useSupplyBills(filter);
  const pendingQ = usePendingPayments();
  const { allowGstOnCredit, printLayouts } = useInvoiceSettings();
  const collect = useSalesCollect();

  const d = dashQ.data ?? {};
  const pending = (pendingQ.data ?? []) as PendingPayment[];

  useLayoutEffect(() => {
    if (!highlightBillId || isLoading) return;
    const el = document.getElementById(`supply-bill-${highlightBillId}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [highlightBillId, isLoading, bills.length]);

  const stats = canFinance
    ? [
        { label: "Today's sales", value: formatInr(Number(d.todaySales ?? 0)), sub: `${d.todayBills ?? 0} bills`, icon: IndianRupee },
        { label: 'Receivables', value: formatInr(openReceivables), sub: 'Open bills', icon: Wallet },
        { label: 'Overdue', value: formatInr(Number(d.overdueAmount ?? 0)), sub: `${d.overdueBills ?? 0} bills`, warn: true, icon: AlertTriangle },
        { label: 'Gate', value: String(d.gatePassesPending ?? 0), sub: `${d.cashToday ?? 0} cash today`, icon: QrCode },
      ]
    : [{ label: 'Bills today', value: String(d.todayBills ?? bills.length), sub: 'Posted today', icon: Package }];

  const clearSelection = () => {
    setSelectedIds(new Set());
    setAnchorCustomer(null);
  };

  const toggleBillSelect = (bill: SupplyBill) => {
    if (!billCollectable(bill)) return;
    const key = customerKey(bill);
    if (selectedIds.has(bill.id)) {
      const next = new Set(selectedIds);
      next.delete(bill.id);
      setSelectedIds(next);
      if (next.size === 0) setAnchorCustomer(null);
      return;
    }
    if (anchorCustomer && anchorCustomer !== key) {
      toast.error('Select invoices from one customer only');
      return;
    }
    setAnchorCustomer(key);
    setSelectedIds((prev) => new Set([...prev, bill.id]));
  };

  const selectedBills = useMemo(
    () => bills.filter((b) => selectedIds.has(b.id)),
    [bills, selectedIds],
  );
  const selectedTotal = selectedBills.reduce((s, b) => s + b.balanceDue, 0);

  const issueGst = useMutation({
    mutationFn: (billId: string) =>
      manufacturingApi.convertBillInvoice(billId, { forceOnCredit: true }),
    onSuccess: () => {
      toast.success('GST tax invoice issued');
      qc.invalidateQueries({ queryKey: ['mfg-supply-bills'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not issue invoice'),
  });

  const approvePay = useMutation({
    mutationFn: (id: string) => manufacturingApi.approvePayment(id),
    onSuccess: () => {
      toast.success('Payment approved');
      qc.invalidateQueries({ queryKey: ['mfg-sales-dash'] });
      qc.invalidateQueries({ queryKey: ['mfg-supply-bills'] });
      qc.invalidateQueries({ queryKey: ['mfg-pending-payments'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Approval failed'),
  });

  const rejectPay = useMutation({
    mutationFn: (id: string) => manufacturingApi.rejectPayment(id, 'Rejected by accounts'),
    onSuccess: () => {
      toast.success('Payment rejected');
      qc.invalidateQueries({ queryKey: ['mfg-pending-payments'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Reject failed'),
  });

  return (
    <div className="space-y-4 pb-28">
      {canCreate ? (
        <Link
          href={`${basePath}/sales/new`}
          className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-800 text-sm font-bold text-white shadow-sm active:scale-[0.99]"
        >
          <Plus size={18} /> New sale
        </Link>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div
              key={s.label}
              className={cn(
                'rounded-2xl border px-3 py-3 shadow-sm',
                s.warn ? 'border-amber-200 bg-gradient-to-br from-amber-50 to-white' : 'border-stone-200 bg-white',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-2xs font-medium text-stone-500">{s.label}</p>
                  <p className={cn('text-lg font-bold tabular-nums mt-0.5', s.warn ? 'text-amber-900' : 'text-emerald-900')}>
                    {s.value}
                  </p>
                  {s.sub ? <p className="text-2xs text-stone-400 mt-0.5">{s.sub}</p> : null}
                </div>
                <div className={cn('rounded-lg p-2 shrink-0', s.warn ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800')}>
                  <Icon size={16} aria-hidden />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {canApprove && pending.length > 0 ? (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3 space-y-2">
          <p className="text-sm font-semibold text-amber-950">Approval queue ({pending.length})</p>
          {pending.map((p) => (
            <div key={p.id} className="rounded-xl border border-amber-100 bg-white p-3 text-sm">
              <div className="flex justify-between gap-2">
                <span className="font-mono text-xs font-bold text-emerald-900">{p.billNo}</span>
                <span className="font-bold tabular-nums">{formatInr(p.amount)}</span>
              </div>
              <p className="text-xs text-stone-600 mt-0.5">{p.customerName ?? '—'}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <RetailUpiChannelBadge
                  fields={{
                    paymentMode: p.paymentMode,
                    notes: p.notes,
                    transactionRef: p.transactionRef,
                    documentUrl: p.documentUrl,
                    documentName: p.documentName,
                  }}
                />
              </div>
              {p.transactionRef ? (
                <p className="text-2xs font-mono text-stone-500 mt-0.5">{p.transactionRef}</p>
              ) : null}
              {p.documentUrl ? (
                <div className="mt-2">
                  <UpiPaymentProofThumb
                    documentUrl={p.documentUrl}
                    documentName={p.documentName}
                    thumbClassName="h-24 w-full max-w-[200px]"
                  />
                </div>
              ) : null}
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => approvePay.mutate(p.id)}
                  disabled={approvePay.isPending}
                  className="min-h-9 flex-1 rounded-lg bg-emerald-800 text-xs font-semibold text-white"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => rejectPay.mutate(p.id)}
                  disabled={rejectPay.isPending}
                  className="min-h-9 flex-1 rounded-lg border border-stone-200 text-xs font-semibold text-stone-700"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </section>
      ) : null}

      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-none">
        {SALES_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => {
              setFilter(f.id);
              clearSelection();
            }}
            className={cn(
              'shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-colors',
              filter === f.id
                ? 'bg-emerald-800 text-white'
                : 'bg-white border border-stone-200 text-stone-600',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <MobileDataList
        loading={isLoading}
        error={isError ? 'Could not load supply bills' : null}
        onRetry={() => refetch()}
        emptyTitle="No supply bills"
        emptyDescription={filter === 'all' ? 'Create a new sale to get started.' : 'Nothing in this filter.'}
      >
        <div className="space-y-3">
          {bills.map((b) => {
            const daysLeft = billDaysLeft(b);
            const dueLabel = daysLeftLabel(daysLeft, b.isOverdue);
            const collectable = billCollectable(b);
            const isSelected = selectedIds.has(b.id);
            const sameCustomer = !anchorCustomer || customerKey(b) === anchorCustomer;
            const pendingForBill = pending.find((p) => p.billNo === b.billNo);

            return (
              <SupplyBillCard
                key={b.id}
                bill={b}
                pendingPayment={pendingForBill ?? null}
                canCollect={canCollect}
                canFinance={canFinance}
                highlight={b.id === highlightBillId}
                selected={isSelected}
                dimmed={!!anchorCustomer && !sameCustomer && !isSelected}
                collectable={collectable}
                pendingApproval={Number(b.pendingPaymentAmount) > 0}
                daysLeft={daysLeft}
                dueLabel={dueLabel}
                payModeLabel={payModeLabel(b.paymentMode)}
                formatDate={formatSalesDate}
                onToggleSelect={() => toggleBillSelect(b)}
                onCollect={() => collect.openForBills([b])}
                onDueClick={() => collect.openForBills([b])}
                printSlot={
                  <SalesBillPrintSheet
                    billId={b.id}
                    hasGst={!!b.gstInvoiceNo}
                    layouts={printLayouts}
                    onIssueGst={
                      canApprove && !b.gstInvoiceNo && b.balanceDue > 0 && allowGstOnCredit
                        ? () => issueGst.mutate(b.id)
                        : undefined
                    }
                    issueGstPending={issueGst.isPending}
                  />
                }
              />
            );
          })}
        </div>
      </MobileDataList>

      {canCollect && selectedBills.length > 0 ? (
        <div className="fixed bottom-[4.25rem] left-0 right-0 z-30 border-t border-emerald-200 bg-emerald-50 px-4 py-3 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm min-w-0">
              <span className="font-semibold text-emerald-950">{selectedBills.length} selected</span>
              <span className="ml-2 font-bold tabular-nums text-emerald-900">{formatInr(selectedTotal)}</span>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={clearSelection}
                className="min-h-10 rounded-xl border border-stone-200 px-3 text-xs font-semibold"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => collect.openForBills(selectedBills)}
                className="min-h-10 rounded-xl bg-emerald-800 px-3 text-xs font-bold text-white"
              >
                Collect
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <SalesCollectSheet
        form={collect.form}
        onChange={collect.patch}
        onClose={collect.reset}
        onSubmit={() => collect.collectPay.mutate()}
        submitting={collect.collectPay.isPending}
        onProofPick={collect.onProofPick}
      />
    </div>
  );
}
