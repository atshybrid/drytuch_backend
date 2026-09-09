'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  FileSpreadsheet,
  Printer,
  Search,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { downloadCsv, openPrintReport, rowsToCsv } from '@/lib/csv-export';
import { cn, formatInr } from '@/lib/utils';
import { getMfgPermissions, mfgCan } from '@/lib/mfg-permissions';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
  MfgSelect,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';
import { MfgSheet } from '@/components/manufacturing/mfg-sheet';

type Partner = {
  id: string;
  displayName: string;
  code: string;
  partnerKind?: string;
  ledgerSide?: string;
  isCustomer?: boolean;
  isSupplier?: boolean;
  currentOutstanding?: number;
  mobile?: string;
};

type OpenBill = {
  id: string;
  billNo: string;
  billDate?: string;
  dueDate?: string;
  grandTotal: number;
  balanceDue: number;
  amountPaid: number;
  status: string;
  paymentStatus?: string;
  isOverdue?: boolean;
};

type LedgerEntry = {
  id: string;
  entryType: string;
  refNo: string | null;
  debit: number;
  credit: number;
  balanceAfter: number;
  notes: string | null;
  entryDate: string;
};

const ENTRY_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'SALE_RECEIVABLE', label: 'Sales' },
  { id: 'SCHEME_REWARD_EARNED', label: 'Scheme rewards' },
  { id: 'SCHEME_REWARD_USED', label: 'Reward used' },
  { id: 'RECEIPT', label: 'Receipts' },
  { id: 'PAYMENT', label: 'Payments' },
] as const;

const ENTRY_TYPE_LABELS: Record<string, string> = {
  SALE_RECEIVABLE: 'Sales Invoice',
  RECEIPT: 'Receipt',
  PAYMENT: 'Payment',
  ADJUSTMENT: 'Adjustment',
  INTEREST_CHARGE: 'Interest charge',
  INTEREST_WAIVED: 'Interest waived',
  CREDIT_NOTE_ISSUED: 'Credit note',
  CREDIT_NOTE_APPLIED: 'Credit applied',
  SCHEME_REWARD: 'Scheme reward',
  SCHEME_REWARD_EARNED: 'Scheme Reward',
  SCHEME_REWARD_USED: 'Reward Used',
  SCHEME_REWARD_EXPIRED: 'Reward Expired',
  SCHEME_REWARD_CANCELLED: 'Reward Cancelled',
};

function billCollectable(b: OpenBill) {
  return b.balanceDue > 0 && b.status !== 'INVOICED' && b.status !== 'CANCELLED';
}

function formatDate(d?: string) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function billDaysLeft(b: OpenBill) {
  if (!b.dueDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(b.dueDate);
  due.setHours(0, 0, 0, 0);
  return Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function daysLeftLabel(days: number | null, isOverdue?: boolean) {
  if (days == null) return '—';
  if (days < 0 || isOverdue) return `${Math.abs(days)}d overdue`;
  if (days === 0) return 'Due today';
  if (days === 1) return '1 day left';
  return `${days}d left`;
}

function entryTypeLabel(t: string) {
  return ENTRY_TYPE_LABELS[t] ?? t.replace(/_/g, ' ');
}

export default function ManufacturingLedgerPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const partnerParam = searchParams.get('partner') ?? '';
  const qc = useQueryClient();
  const canCollect = mfgCan('manufacture.sales.collect', getMfgPermissions());

  const [partnerId, setPartnerId] = useState(partnerParam);
  const [partnerSearch, setPartnerSearch] = useState('');
  const [entryFilter, setEntryFilter] = useState<string>('all');
  const [payAmount, setPayAmount] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [collectOpen, setCollectOpen] = useState(false);
  const [collectMode, setCollectMode] = useState('CASH');
  const [collectRef, setCollectRef] = useState('');

  const partnersQ = useQuery({
    queryKey: ['mfg-partners', 'all'],
    queryFn: () => manufacturingApi.partners(),
  });

  const ledgerQ = useQuery({
    queryKey: ['mfg-ledger', partnerId],
    queryFn: () => manufacturingApi.partnerLedger(partnerId),
    enabled: !!partnerId,
  });

  const openBillsQ = useQuery({
    queryKey: ['mfg-supply-bills', 'partner', partnerId],
    queryFn: () => manufacturingApi.supplyBills({ partnerId }),
    enabled: !!partnerId && canCollect,
  });

  const partners = (partnersQ.data?.partners ?? []) as Partner[];
  const selected = partners.find((p) => p.id === partnerId);
  const allEntries = (ledgerQ.data?.entries ?? []) as LedgerEntry[];

  const filteredPartners = useMemo(() => {
    const q = partnerSearch.trim().toLowerCase();
    if (!q) return partners;
    return partners.filter(
      (p) =>
        p.displayName.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        (p.mobile ?? '').includes(q),
    );
  }, [partners, partnerSearch]);

  const entries = useMemo(() => {
    if (entryFilter === 'all') return allEntries;
    return allEntries.filter((e) => e.entryType === entryFilter);
  }, [allEntries, entryFilter]);

  const filteredTotals = useMemo(
    () => ({
      debit: entries.reduce((s, e) => s + e.debit, 0),
      credit: entries.reduce((s, e) => s + e.credit, 0),
    }),
    [entries],
  );

  const openBills = useMemo(() => {
    const raw = (openBillsQ.data?.bills ?? []) as OpenBill[];
    return raw.filter(billCollectable);
  }, [openBillsQ.data]);

  const selectedBills = openBills.filter((b) => selectedIds.has(b.id));
  const selectedTotal = selectedBills.reduce((s, b) => s + b.balanceDue, 0);
  const allOpenSelected = openBills.length > 0 && openBills.every((b) => selectedIds.has(b.id));

  const isReceivable =
    selected?.ledgerSide === 'receivable' || (selected?.isCustomer && !selected?.isSupplier);
  const balance = Number(ledgerQ.data?.balance ?? 0);
  const availableSchemeReward = Number(
    (ledgerQ.data as { availableSchemeReward?: number })?.availableSchemeReward ?? 0,
  );

  const stats = useMemo(() => {
    const totalDebit = allEntries.reduce((s, e) => s + e.debit, 0);
    const totalCredit = allEntries.reduce((s, e) => s + e.credit, 0);
    const openDue = openBills.reduce((s, b) => s + b.balanceDue, 0);
    return { totalDebit, totalCredit, openDue, entryCount: allEntries.length };
  }, [allEntries, openBills]);

  const selectPartner = (id: string) => {
    setPartnerId(id);
    const q = id ? `?partner=${encodeURIComponent(id)}` : '';
    router.replace(`/manufacturing/ledger${q}`, { scroll: false });
  };

  useEffect(() => {
    if (partnerParam && partnerParam !== partnerId) setPartnerId(partnerParam);
  }, [partnerParam, partnerId]);

  useEffect(() => {
    setSelectedIds(new Set());
    setCollectOpen(false);
    setEntryFilter('all');
  }, [partnerId]);

  const payment = useMutation({
    mutationFn: () => {
      const body = {
        partnerId,
        amount: Number(payAmount),
        notes: payNotes.trim() || undefined,
      };
      return isReceivable
        ? manufacturingApi.recordPartnerReceipt(body)
        : manufacturingApi.recordPartnerPayment(body);
    },
    onSuccess: () => {
      toast.success(isReceivable ? 'Receipt recorded' : 'Payment recorded');
      setPayAmount('');
      setPayNotes('');
      qc.invalidateQueries({ queryKey: ['mfg-ledger', partnerId] });
      qc.invalidateQueries({ queryKey: ['mfg-partners'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const collectInvoices = useMutation({
    mutationFn: async () => {
      const notes = collectRef.trim() || 'Invoice-wise collection from ledger';
      for (const b of selectedBills) {
        await manufacturingApi.recordBillPayment(b.id, {
          amount: b.balanceDue,
          paymentMode: collectMode,
          transactionRef: collectRef.trim() || undefined,
          notes: `${notes} · ${b.billNo}`,
        });
      }
    },
    onSuccess: () => {
      toast.success(`Collected ${selectedBills.length} invoice(s)`);
      setCollectOpen(false);
      setSelectedIds(new Set());
      setCollectRef('');
      qc.invalidateQueries({ queryKey: ['mfg-ledger', partnerId] });
      qc.invalidateQueries({ queryKey: ['mfg-supply-bills'] });
      qc.invalidateQueries({ queryKey: ['mfg-sales-dash'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Collection failed'),
  });

  const toggleBill = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const exportLedgerCsv = () => {
    if (!selected || !entries.length) return;
    const csv = rowsToCsv(
      ['Date', 'Type', 'Reference', 'Debit', 'Credit', 'Balance', 'Notes'],
      entries.map((e) => [
        String(e.entryDate).slice(0, 10),
        entryTypeLabel(e.entryType),
        e.refNo ?? '',
        e.debit || '',
        e.credit || '',
        e.balanceAfter,
        e.notes ?? '',
      ]),
    );
    downloadCsv(csv, `ledger-${selected.code}-${new Date().toISOString().slice(0, 10)}.csv`);
    toast.success('Ledger exported');
  };

  const exportOpenBillsCsv = () => {
    if (!selected || !openBills.length) return;
    const csv = rowsToCsv(
      ['Bill', 'Date', 'Total', 'Paid', 'Due', 'Status'],
      openBills.map((b) => [
        b.billNo,
        String(b.billDate ?? '').slice(0, 10),
        b.grandTotal,
        b.amountPaid,
        b.balanceDue,
        b.status,
      ]),
    );
    downloadCsv(csv, `open-invoices-${selected.code}.csv`);
    toast.success('Open invoices exported');
  };

  const printLedgerReport = () => {
    if (!selected) return;
    const rows = entries
      .map(
        (e) => `<tr>
        <td>${String(e.entryDate).slice(0, 10)}</td>
        <td>${entryTypeLabel(e.entryType)}</td>
        <td>${e.refNo ?? '—'}</td>
        <td class="num">${e.debit ? formatInr(e.debit) : '—'}</td>
        <td class="num">${e.credit ? formatInr(e.credit) : '—'}</td>
        <td class="num"><strong>${formatInr(e.balanceAfter)}</strong></td>
        <td>${e.notes ?? ''}</td>
      </tr>`,
      )
      .join('');
    const ok = openPrintReport(
      `Ledger — ${selected.displayName}`,
      `<h1>Partner Ledger Statement</h1>
      <p class="meta">${selected.code} · ${selected.displayName} · ${isReceivable ? 'Receivable' : 'Payable'} · Balance ${formatInr(balance)} · Generated ${new Date().toLocaleString('en-IN')}</p>
      <table>
        <thead><tr><th>Date</th><th>Type</th><th>Ref</th><th>Debit</th><th>Credit</th><th>Balance</th><th>Notes</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p class="meta" style="margin-top:16px">Total debit ${formatInr(stats.totalDebit)} · Total credit ${formatInr(stats.totalCredit)} · ${stats.entryCount} entries</p>`,
    );
    if (!ok) toast.error('Allow popups to print report');
  };

  const kpiCards = selected
    ? [
        {
          label: 'Current balance',
          value: formatInr(balance),
          sub: isReceivable ? 'Amount due from partner' : 'Amount payable',
          icon: Wallet,
          accent: 'emerald',
        },
        {
          label: 'Total debit',
          value: formatInr(stats.totalDebit),
          sub: `${stats.entryCount} entries`,
          icon: ArrowUpRight,
          accent: 'stone',
        },
        {
          label: 'Total credit',
          value: formatInr(stats.totalCredit),
          sub: 'Payments & receipts',
          icon: ArrowDownLeft,
          accent: 'stone',
        },
        ...(isReceivable
          ? [
              {
                label: 'Open invoices',
                value: formatInr(stats.openDue),
                sub: `${openBills.length} bill(s) pending`,
                icon: FileSpreadsheet,
                accent: stats.openDue > 0 ? 'amber' : 'stone',
              },
              {
                label: 'Available scheme reward',
                value: formatInr(availableSchemeReward),
                sub: 'Commercial benefit · GST unchanged',
                icon: Wallet,
                accent: availableSchemeReward > 0 ? 'emerald' : 'stone',
              },
            ]
          : []),
      ]
    : [];

  return (
    <div className="space-y-4">
      <MfgPageHeader
        eyebrow="Finance"
        title="Partner ledger"
        subtitle="Statement · invoice-wise collection · export"
        action={
          selected ? (
            <div className="flex flex-wrap gap-2">
              <MfgBtn size="sm" variant="secondary" onClick={exportLedgerCsv} disabled={!entries.length}>
                <Download size={14} /> CSV
              </MfgBtn>
              <MfgBtn size="sm" variant="secondary" onClick={printLedgerReport} disabled={!entries.length}>
                <Printer size={14} /> Print
              </MfgBtn>
            </div>
          ) : undefined
        }
      />

      <MfgCard padding="sm" className="space-y-4">
        <div className="grid gap-3 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="space-y-3">
            <MfgField label="Partner account">
              <div className="grid gap-2 sm:grid-cols-[1fr_200px]">
                <MfgSelect value={partnerId} onChange={(e) => selectPartner(e.target.value)}>
                  <option value="">Select partner…</option>
                  {filteredPartners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.displayName} ({p.ledgerSide === 'receivable' ? 'Receivable' : 'Payable'})
                    </option>
                  ))}
                </MfgSelect>
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                  <MfgInput
                    className="pl-9"
                    placeholder="Filter list…"
                    value={partnerSearch}
                    onChange={(e) => setPartnerSearch(e.target.value)}
                  />
                </div>
              </div>
            </MfgField>
          </div>
          {selected ? (
            <div className="flex flex-wrap items-center gap-2">
              <MfgStatusChip status={isReceivable ? 'receivable' : 'payable'} />
              {selected.partnerKind ? (
                <span className="text-xs text-stone-500 capitalize">{selected.partnerKind.replace(/_/g, ' ')}</span>
              ) : null}
              <Link href={`/manufacturing/partners`} className="text-xs text-stone-500 underline">
                All partners
              </Link>
              {isReceivable ? (
                <Link href="/manufacturing/sales" className="text-xs text-emerald-800 underline font-medium">
                  Sales
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>

        {selected && ledgerQ.data ? (
          <div className="grid gap-2 grid-cols-2 lg:grid-cols-4">
            {kpiCards.map((k) => {
              const Icon = k.icon;
              return (
                <div
                  key={k.label}
                  className={cn(
                    'rounded-xl border p-3',
                    k.accent === 'emerald' && 'border-emerald-200 bg-emerald-50/50',
                    k.accent === 'amber' && 'border-amber-200 bg-amber-50/40',
                    k.accent === 'stone' && 'border-stone-200 bg-stone-50/50',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-2xs font-medium text-stone-500">{k.label}</p>
                      <p className="text-lg font-bold tabular-nums text-stone-900 mt-0.5">{k.value}</p>
                      <p className="text-2xs text-stone-400">{k.sub}</p>
                    </div>
                    <Icon size={18} className="text-stone-400 shrink-0" aria-hidden />
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}

        {partnerId ? (
          <div className="grid gap-3 sm:grid-cols-3 border-t border-stone-100 pt-4">
            <MfgField label={isReceivable ? 'Quick receipt (₹)' : 'Quick payment (₹)'}>
              <MfgInput type="number" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
            </MfgField>
            <MfgField label="Notes / UTR">
              <MfgInput value={payNotes} onChange={(e) => setPayNotes(e.target.value)} placeholder="UPI / NEFT ref" />
            </MfgField>
            <div className="flex items-end">
              <MfgBtn className="w-full min-h-10" disabled={!payAmount || payment.isPending} onClick={() => payment.mutate()}>
                {isReceivable ? 'Record receipt' : 'Record payment'}
              </MfgBtn>
            </div>
          </div>
        ) : null}
      </MfgCard>

      {isReceivable && partnerId && canCollect && openBills.length > 0 ? (
        <MfgCard padding="sm" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-stone-900">Open invoices</p>
              <p className="text-xs text-stone-500">Select bills · collect invoice-wise against ledger</p>
            </div>
            <div className="flex gap-2">
              <MfgBtn size="sm" variant="secondary" onClick={exportOpenBillsCsv}>
                <Download size={13} /> Export
              </MfgBtn>
              {selectedBills.length > 0 ? (
                <MfgBtn size="sm" onClick={() => setCollectOpen(true)}>
                  Collect {selectedBills.length} · {formatInr(selectedTotal)}
                </MfgBtn>
              ) : null}
            </div>
          </div>
          <div className="overflow-x-auto rounded-xl border border-stone-200/80">
            <table className="w-full min-w-[640px] text-sm border-collapse">
              <thead className="bg-stone-50/95 text-xs font-semibold uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="py-2.5 px-3 w-9">
                    <input
                      type="checkbox"
                      className="rounded border-stone-300"
                      checked={allOpenSelected}
                      onChange={() => {
                        if (allOpenSelected) setSelectedIds(new Set());
                        else setSelectedIds(new Set(openBills.map((b) => b.id)));
                      }}
                    />
                  </th>
                  <th className="py-2.5 px-3 text-left">Bill</th>
                  <th className="py-2.5 px-3 text-left">Bill date</th>
                  <th className="py-2.5 px-3 text-left">Due date</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                  <th className="py-2.5 px-3 text-right">Balance</th>
                  <th className="py-2.5 px-3 text-left">Payment</th>
                </tr>
              </thead>
              <tbody>
                {openBills.map((b) => {
                  const days = billDaysLeft(b);
                  return (
                  <tr
                    key={b.id}
                    className={cn(
                      'border-t border-stone-100 hover:bg-stone-50/60',
                      selectedIds.has(b.id) && 'bg-emerald-50/50',
                      b.isOverdue && 'bg-red-50/30',
                    )}
                  >
                    <td className="py-2.5 px-3">
                      <input
                        type="checkbox"
                        className="rounded border-stone-300"
                        checked={selectedIds.has(b.id)}
                        onChange={() => toggleBill(b.id)}
                      />
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs font-bold text-emerald-900">{b.billNo}</td>
                    <td className="py-2.5 px-3 text-xs text-stone-600">{formatDate(b.billDate)}</td>
                    <td className="py-2.5 px-3 text-xs text-stone-600">
                      <span className="block">{formatDate(b.dueDate)}</span>
                      <span
                        className={cn(
                          'text-2xs font-medium',
                          b.isOverdue || (days != null && days < 0)
                            ? 'text-red-600'
                            : days === 0
                              ? 'text-amber-700'
                              : 'text-stone-400',
                        )}
                      >
                        {daysLeftLabel(days, b.isOverdue)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{formatInr(b.grandTotal)}</td>
                    <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-amber-900">
                      {formatInr(b.balanceDue)}
                    </td>
                    <td className="py-2.5 px-3">
                      <MfgStatusChip status={b.paymentStatus ?? b.status} />
                    </td>
                  </tr>
                );
                })}
              </tbody>
            </table>
          </div>
        </MfgCard>
      ) : null}

      {partnerId ? (
        <MfgCard padding="sm" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-stone-900">Ledger statement</p>
              <p className="text-xs text-stone-500">
                {selected?.displayName ?? 'Partner'} · newest first
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              {ENTRY_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setEntryFilter(f.id)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-xs font-medium transition-colors',
                    entryFilter === f.id
                      ? 'bg-emerald-800 text-white'
                      : 'bg-stone-100 text-stone-600 hover:bg-stone-200',
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {entries.length === 0 ? (
            <p className="text-sm text-stone-500 py-8 text-center">No ledger entries{entryFilter !== 'all' ? ' for this filter' : ''}.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-stone-200/80">
              <table className="w-full min-w-[680px] text-sm border-collapse">
                <thead className="sticky top-0 z-10 bg-stone-50/95 backdrop-blur-sm text-xs font-semibold uppercase tracking-wide text-stone-500">
                  <tr>
                    <th className="py-2.5 px-3 text-left w-[110px]">Date</th>
                    <th className="py-2.5 px-3 text-left">Type</th>
                    <th className="py-2.5 px-3 text-left">Reference</th>
                    <th className="py-2.5 px-3 text-right w-[100px]">Debit</th>
                    <th className="py-2.5 px-3 text-right w-[100px]">Credit</th>
                    <th className="py-2.5 px-3 text-right w-[110px]">Balance</th>
                    <th className="py-2.5 px-3 text-left">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((e) => (
                    <tr key={e.id} className="border-t border-stone-100 hover:bg-stone-50/60 transition-colors">
                      <td className="py-2.5 px-3 text-xs whitespace-nowrap text-stone-600">
                        {formatDate(String(e.entryDate))}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={cn(
                            'inline-block rounded-md px-2 py-0.5 text-2xs font-semibold uppercase',
                            e.entryType.includes('RECEIPT') || e.entryType.includes('PAYMENT')
                              ? 'bg-emerald-100 text-emerald-800'
                              : e.entryType.includes('SALE')
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-stone-100 text-stone-700',
                          )}
                        >
                          {entryTypeLabel(e.entryType)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs font-semibold text-emerald-900">
                        {e.refNo ?? '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-stone-800">
                        {e.debit ? formatInr(e.debit) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-emerald-700">
                        {e.credit ? formatInr(e.credit) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold tabular-nums">{formatInr(e.balanceAfter)}</td>
                      <td className="py-2.5 px-3 text-xs text-stone-500 max-w-[160px] truncate" title={e.notes ?? ''}>
                        {e.notes ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-stone-200 bg-stone-50 font-semibold text-xs">
                    <td colSpan={3} className="py-2.5 px-3 text-stone-500">
                      Totals ({entries.length} rows)
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{formatInr(filteredTotals.debit)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-emerald-800">
                      {formatInr(filteredTotals.credit)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-emerald-900">{formatInr(balance)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </MfgCard>
      ) : (
        <MfgCard padding="sm" className="text-center py-12">
          <Wallet size={32} className="mx-auto text-stone-300 mb-3" aria-hidden />
          <p className="text-sm font-medium text-stone-700">Select a partner to view ledger</p>
          <p className="text-xs text-stone-500 mt-1">Or open from Partners → Ledger action</p>
          <Link href="/manufacturing/partners" className="inline-block mt-4 text-sm text-emerald-800 underline">
            Go to Partners
          </Link>
        </MfgCard>
      )}

      <MfgSheet
        open={collectOpen}
        onClose={() => setCollectOpen(false)}
        zIndex={200}
        title={`Collect ${selectedBills.length} invoice(s)`}
        description={`${selected?.displayName ?? 'Customer'} — ${formatInr(selectedTotal)} total`}
        footer={
          <MfgBtn
            className="w-full touch-manipulation min-h-11"
            disabled={collectInvoices.isPending || selectedBills.length === 0}
            onClick={() => collectInvoices.mutate()}
          >
            Collect full balance per invoice
          </MfgBtn>
        }
      >
        <div className="space-y-3">
          <div className="rounded-xl border border-stone-200 divide-y divide-stone-100 text-xs max-h-48 overflow-y-auto">
            {selectedBills.map((b) => (
              <div key={b.id} className="flex justify-between gap-2 px-3 py-2">
                <span className="font-mono font-semibold">{b.billNo}</span>
                <span className="tabular-nums font-medium">{formatInr(b.balanceDue)}</span>
              </div>
            ))}
          </div>
          <MfgField label="Payment mode">
            <MfgSelect value={collectMode} onChange={(e) => setCollectMode(e.target.value)}>
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="BANK">Bank / NEFT</option>
            </MfgSelect>
          </MfgField>
          <MfgField label="UTR / reference (optional for cash)">
            <MfgInput value={collectRef} onChange={(e) => setCollectRef(e.target.value)} placeholder="Transaction ref" />
          </MfgField>
        </div>
      </MfgSheet>
    </div>
  );
}
