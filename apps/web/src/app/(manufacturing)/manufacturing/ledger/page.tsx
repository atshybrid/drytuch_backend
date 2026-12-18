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
  FileText,
  MessageCircle,
  Printer,
  Search,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { downloadCsv, openPrintReport, rowsToCsv } from '@/lib/csv-export';
import { cn, formatInr } from '@/lib/utils';
import {
  getMfgLegalEntityId,
  getMfgPermissions,
  isMfgLegalEntityScopeLocked,
  mfgCan,
  mfgCanManage,
} from '@/lib/mfg-permissions';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
  MfgResponsiveTable,
  MfgSelect,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';
import { MfgSheet } from '@/components/manufacturing/mfg-sheet';
import { WebPagination } from '@/components/web/WebPagination';
import {
  ENTRY_FILTERS,
  type LedgerEntry,
  entryTypeBadgeClass,
  entryTypeLabel,
  formatLedgerDate,
  ledgerSourceText,
} from '@/features/manufacturing/ledger/ledger-shared';
import { openPartnerLedgerStatementPdf } from '@/features/manufacturing/ledger/partner-ledger-export.util';
import { useDebouncedValue } from '@/lib/use-debounced-value';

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

const DEFAULT_PAGE_SIZE = 25;
const BILLS_PAGE_SIZE = 10;

function billCollectable(b: OpenBill) {
  return b.balanceDue > 0 && b.status !== 'INVOICED' && b.status !== 'CANCELLED';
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

function LedgerSourceCell({ entry }: { entry: LedgerEntry }) {
  const src = entry.clearSource;
  if (!src?.title) {
    return <span className="text-xs text-stone-500">{entry.refNo ?? '—'}</span>;
  }

  const billHref = src.billId ? `/manufacturing/sales?bill=${src.billId}` : undefined;

  return (
    <div className="min-w-[140px] max-w-[220px]">
      {billHref ? (
        <Link
          href={billHref}
          className="block text-xs font-semibold text-emerald-900 hover:underline font-mono"
          title={src.billNo ?? src.title}
        >
          {src.title}
        </Link>
      ) : (
        <p className="text-xs font-semibold text-stone-900">{src.title}</p>
      )}
      {src.detail ? (
        <p className="text-2xs text-stone-500 mt-0.5 leading-snug" title={src.detail}>
          {src.detail}
        </p>
      ) : null}
    </div>
  );
}

export default function ManufacturingLedgerPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const partnerParam = searchParams.get('partner') ?? '';
  const qc = useQueryClient();
  const perms = getMfgPermissions();
  const canCollect = mfgCan('manufacture.sales.collect', perms);
  const canManage = mfgCanManage(perms);

  const [partnerId, setPartnerId] = useState(partnerParam);
  const [partnerSearch, setPartnerSearch] = useState('');
  const debouncedPartnerSearch = useDebouncedValue(partnerSearch, 300);
  const [entryFilter, setEntryFilter] = useState<string>('all');
  const [payAmount, setPayAmount] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [collectOpen, setCollectOpen] = useState(false);
  const [collectMode, setCollectMode] = useState('CASH');
  const [collectRef, setCollectRef] = useState('');
  const [interestOpen, setInterestOpen] = useState(false);
  const [interestAmount, setInterestAmount] = useState('');
  const [waiveRemaining, setWaiveRemaining] = useState(false);
  const [interestNotes, setInterestNotes] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const ledgerScopeLocked = isMfgLegalEntityScopeLocked();
  const scopedLedgerEntity = getMfgLegalEntityId();
  const [legalEntityId, setLegalEntityId] = useState(scopedLedgerEntity ?? '');
  const effectiveLedgerEntity = ledgerScopeLocked ? scopedLedgerEntity : legalEntityId || undefined;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [billsPage, setBillsPage] = useState(1);
  const [billsPageSize, setBillsPageSize] = useState(BILLS_PAGE_SIZE);
  const [statementExporting, setStatementExporting] = useState(false);
  const [statementSharing, setStatementSharing] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [walletBillId, setWalletBillId] = useState('');
  const [walletAmount, setWalletAmount] = useState('');

  const partnersQ = useQuery({
    queryKey: ['mfg-partners', 'ledger', debouncedPartnerSearch],
    queryFn: () =>
      manufacturingApi.partners({
        activeOnly: true,
        search: debouncedPartnerSearch.trim() || undefined,
      }),
  });

  const entitiesQ = useQuery({
    queryKey: ['mfg-org-entities'],
    queryFn: manufacturingApi.orgLegalEntities,
  });
  const legalEntities = (entitiesQ.data?.legalEntities ?? []) as Array<{
    id: string;
    legalName: string;
    gstin: string | null;
  }>;

  const ledgerQ = useQuery({
    queryKey: ['mfg-ledger', partnerId, page, pageSize, dateFrom, dateTo, entryFilter, effectiveLedgerEntity],
    queryFn: () =>
      manufacturingApi.partnerLedger(partnerId, {
        page,
        limit: pageSize,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        entryType: entryFilter,
        legalEntityId: effectiveLedgerEntity,
      }),
    enabled: !!partnerId,
  });

  const openBillsQ = useQuery({
    queryKey: ['mfg-supply-bills', 'partner', partnerId],
    queryFn: () => manufacturingApi.supplyBills({ partnerId }),
    enabled: !!partnerId && canCollect,
  });

  const partners = (partnersQ.data?.partners ?? []) as Partner[];
  const selected = partners.find((p) => p.id === partnerId);
  const entries = (ledgerQ.data?.entries ?? []) as LedgerEntry[];
  const pagination = ledgerQ.data?.pagination ?? {
    page: 1,
    limit: pageSize,
    total: entries.length,
    totalPages: 1,
  };
  const pageTotals = ledgerQ.data?.pageTotals ?? { debit: 0, credit: 0, count: entries.length };

  const filteredPartners = partners;

  const filteredTotals = useMemo(() => ({
    purchases: Number(ledgerQ.data?.totalPurchases ?? 0),
    payments: Number(ledgerQ.data?.totalPayments ?? 0),
    sales: Number(ledgerQ.data?.totalSales ?? 0),
    receipts: Number(ledgerQ.data?.totalReceipts ?? 0),
  }), [ledgerQ.data]);

  const openBills = useMemo(() => {
    const raw = (openBillsQ.data?.bills ?? []) as OpenBill[];
    return raw.filter(billCollectable);
  }, [openBillsQ.data]);

  const billsTotalPages = Math.max(1, Math.ceil(openBills.length / billsPageSize));
  const pagedOpenBills = useMemo(() => {
    const start = (billsPage - 1) * billsPageSize;
    return openBills.slice(start, start + billsPageSize);
  }, [openBills, billsPage, billsPageSize]);

  const selectedBills = openBills.filter((b) => selectedIds.has(b.id));
  const selectedTotal = selectedBills.reduce((s, b) => s + b.balanceDue, 0);
  const allOpenSelected = openBills.length > 0 && openBills.every((b) => selectedIds.has(b.id));

  const isReceivable =
    selected?.ledgerSide === 'receivable' || (selected?.isCustomer && !selected?.isSupplier);

  const interestQ = useQuery({
    queryKey: ['mfg-interest-summary', partnerId],
    queryFn: () => manufacturingApi.partnerInterestSummary(partnerId),
    enabled: !!partnerId && isReceivable,
  });

  const interestSummary = interestQ.data as {
    postedInterestDue?: number;
    unpostedEstimate?: number;
    totalInterestDue?: number;
    gstRatePercent?: number;
    gstOnPostedDue?: number;
    totalCollectOnPostedDue?: number;
    slab?: { name?: string; tiers?: Array<{ name: string; fromDays: number; toDays?: number | null; annualRatePercent: number }> };
  } | undefined;

  const postedInterest = Number(interestSummary?.postedInterestDue ?? 0);
  const interestGstPreview = useMemo(() => {
    const amt = Number(interestAmount) || 0;
    const rate = Number(interestSummary?.gstRatePercent ?? 0);
    const gst = rate > 0 ? Math.round(amt * rate) / 100 : 0;
    return { gst, total: amt + gst };
  }, [interestAmount, interestSummary?.gstRatePercent]);

  const settleInterest = useMutation({
    mutationFn: () =>
      manufacturingApi.settlePartnerInterest(partnerId, {
        interestAmount: Number(interestAmount),
        waiveRemaining,
        paymentMode: collectMode,
        transactionRef: collectRef.trim() || undefined,
        notes: interestNotes.trim() || 'Interest settlement',
      }),
    onSuccess: (data) => {
      const pts = (data as { trustPointsAwarded?: number }).trustPointsAwarded ?? 0;
      toast.success(
        pts > 0
          ? `Interest settled · +${pts} trust points awarded`
          : 'Interest settlement recorded',
      );
      setInterestOpen(false);
      setInterestAmount('');
      setWaiveRemaining(false);
      setInterestNotes('');
      qc.invalidateQueries({ queryKey: ['mfg-ledger'] });
      qc.invalidateQueries({ queryKey: ['mfg-interest-summary', partnerId] });
      qc.invalidateQueries({ queryKey: ['mfg-partners'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Settlement failed'),
  });

  const balance = Number(ledgerQ.data?.balance ?? 0);
  const walletCredits = Number(
    (ledgerQ.data as { walletCredits?: number; availableOpenCredit?: number })?.walletCredits ??
      (ledgerQ.data as { availableOpenCredit?: number })?.availableOpenCredit ??
      0,
  );
  const availableSchemeReward = Number(
    (ledgerQ.data as { availableSchemeReward?: number })?.availableSchemeReward ?? 0,
  );

  const stats = useMemo(() => {
    const openDue = openBills.reduce((s, b) => s + b.balanceDue, 0);
    const collectAfterWallet =
      isReceivable && walletCredits > 0 ? Math.max(0, openDue - walletCredits) : openDue;
    return {
      totalPurchases: filteredTotals.purchases,
      totalPayments: filteredTotals.payments,
      totalSales: filteredTotals.sales,
      totalReceipts: filteredTotals.receipts,
      openDue,
      collectAfterWallet,
      entryCount: pagination.total,
    };
  }, [filteredTotals, openBills, pagination.total, isReceivable, walletCredits]);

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
    setDateFrom('');
    setDateTo('');
    setPage(1);
    setBillsPage(1);
  }, [partnerId]);

  useEffect(() => {
    setPage(1);
  }, [entryFilter, dateFrom, dateTo, legalEntityId, pageSize]);

  const applyRewards = useMutation({
    mutationFn: () => manufacturingApi.applyPartnerSchemeRewards(partnerId),
    onSuccess: (data) => {
      const total = Number((data as { totalApplied?: number }).totalApplied ?? 0);
      toast.success(
        total > 0
          ? `Scheme reward ${formatInr(total)} applied to open bills`
          : 'No open reward balance to apply',
      );
      qc.invalidateQueries({ queryKey: ['mfg-ledger'] });
      qc.invalidateQueries({ queryKey: ['mfg-partners'] });
      qc.invalidateQueries({ queryKey: ['mfg-supply-bills'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not apply reward'),
  });

  const walletBill = openBills.find((b) => b.id === walletBillId);
  const walletMaxApply = useMemo(() => {
    if (!walletBill) return walletCredits;
    return Math.min(walletCredits, walletBill.balanceDue);
  }, [walletBill, walletCredits]);

  const openWalletAdjust = (billId: string, presetAmount?: number) => {
    const bill = openBills.find((b) => b.id === billId);
    if (!bill) return;
    const max = Math.min(walletCredits, bill.balanceDue);
    setWalletBillId(billId);
    setWalletAmount(String(presetAmount ?? max));
    setWalletOpen(true);
  };

  const applyWallet = useMutation({
    mutationFn: () => {
      const amt = Number(walletAmount);
      return manufacturingApi.applyPartnerWallet(partnerId, {
        billId: walletBillId,
        amount: amt > 0 ? amt : undefined,
      });
    },
    onSuccess: (data) => {
      const total = Number((data as { totalApplied?: number }).totalApplied ?? 0);
      toast.success(`Wallet ${formatInr(total)} adjusted on invoice`);
      setWalletOpen(false);
      setWalletBillId('');
      setWalletAmount('');
      qc.invalidateQueries({ queryKey: ['mfg-ledger'] });
      qc.invalidateQueries({ queryKey: ['mfg-partners'] });
      qc.invalidateQueries({ queryKey: ['mfg-supply-bills'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Wallet adjust failed'),
  });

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
      qc.invalidateQueries({ queryKey: ['mfg-ledger'] });
      qc.invalidateQueries({ queryKey: ['mfg-partners'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const collectInvoices = useMutation({
    mutationFn: async () => {
      const notes = collectRef.trim() || 'Invoice-wise collection from ledger';
      for (const b of selectedBills) {
        let amount = b.balanceDue;
        try {
          const preview = await manufacturingApi.cashDiscountPreview(b.id);
          const eligible = Boolean((preview as { eligible?: boolean }).eligible);
          const netCollect = Number((preview as { netCollect?: number }).netCollect ?? 0);
          if (eligible && netCollect > 0 && netCollect < amount - 0.01) {
            amount = netCollect;
          }
        } catch {
          // keep full balance when preview unavailable
        }
        await manufacturingApi.recordBillPayment(b.id, {
          amount,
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
      qc.invalidateQueries({ queryKey: ['mfg-ledger'] });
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

  const exportLedgerPdf = async () => {
    if (!selected || !partnerId) return;
    setStatementExporting(true);
    try {
      const data = await manufacturingApi.partnerLedgerStatement(partnerId, {
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        legalEntityId: effectiveLedgerEntity,
      });
      if (!data.html) {
        toast.error('Could not generate statement');
        return;
      }
      if (!data.entryCount) {
        toast.error('No entries in selected date range');
        return;
      }
      const ok = openPartnerLedgerStatementPdf(
        data.html,
        `Ledger — ${selected.displayName}`,
      );
      if (!ok) toast.error('Allow popups to export PDF');
      else toast.success('Statement opened — use Print → Save as PDF');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'PDF export failed');
    } finally {
      setStatementExporting(false);
    }
  };

  const shareLedgerWhatsApp = async () => {
    if (!selected || !partnerId) return;
    setStatementSharing(true);
    try {
      const [statementRes, shareRes] = await Promise.all([
        manufacturingApi.partnerLedgerStatement(partnerId, {
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          legalEntityId: effectiveLedgerEntity,
        }),
        manufacturingApi.sharePartnerLedgerWhatsApp(partnerId, {
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
        }),
      ]);
      if (statementRes.html && statementRes.entryCount) {
        openPartnerLedgerStatementPdf(statementRes.html, `Ledger — ${selected.displayName}`);
      }
      if (shareRes.sent) {
        toast.success(`Ledger summary sent to ${selected.mobile ?? 'partner'} via WhatsApp`);
      } else if (shareRes.whatsappUrl) {
        window.open(shareRes.whatsappUrl, '_blank');
        toast.message(shareRes.hint ?? 'Opened WhatsApp — attach PDF after saving');
      } else {
        toast.error(shareRes.hint ?? 'Could not open WhatsApp');
      }
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'WhatsApp share failed');
    } finally {
      setStatementSharing(false);
    }
  };

  const exportLedgerCsv = async () => {
    if (!selected || !partnerId) return;
    const exportData = await manufacturingApi.partnerLedger(partnerId, {
      page: 1,
      limit: 5000,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      entryType: 'all',
      legalEntityId: effectiveLedgerEntity,
    });
    const exportEntries = (exportData.entries ?? []) as LedgerEntry[];
    if (!exportEntries.length) {
      toast.error('No entries to export');
      return;
    }
    const csv = rowsToCsv(
      ['Date', 'Type', 'Source', 'Reference', 'Debit', 'Credit', 'Balance', 'Notes'],
      exportEntries.map((e) => [
        String(e.entryDate).slice(0, 10),
        entryTypeLabel(e.entryType),
        ledgerSourceText(e),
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
        <td>${ledgerSourceText(e)}</td>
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
        <thead><tr><th>Date</th><th>Type</th><th>Source</th><th>Ref</th><th>Debit</th><th>Credit</th><th>Balance</th><th>Notes</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p class="meta" style="margin-top:16px">${isReceivable ? `Total sales ${formatInr(stats.totalSales)} · Receipts ${formatInr(stats.totalReceipts)}` : `Total purchases ${formatInr(stats.totalPurchases)} · Payments ${formatInr(stats.totalPayments)}`} · ${stats.entryCount} entries</p>`,
    );
    if (!ok) toast.error('Allow popups to print report');
  };

  const kpiCards = selected
    ? [
        {
          label: 'Book balance',
          value: formatInr(balance),
          sub: isReceivable ? 'Ledger receivable (after receipts & discounts)' : 'Amount payable',
          icon: Wallet,
          accent: 'emerald',
        },
        ...(isReceivable && walletCredits > 0
          ? [
              {
                label: 'Credit wallet',
                value: formatInr(walletCredits),
                sub:
                  availableSchemeReward > 0 && walletCredits > availableSchemeReward
                    ? `Scheme ${formatInr(availableSchemeReward)} + other credits`
                    : 'Apply to open bills after payment',
                icon: Wallet,
                accent: 'violet' as const,
              },
              {
                label: 'Net on open bills',
                value: formatInr(stats.collectAfterWallet),
                sub: `Open invoices ${formatInr(stats.openDue)} − wallet`,
                icon: FileSpreadsheet,
                accent: stats.collectAfterWallet > 0 ? ('amber' as const) : ('stone' as const),
              },
            ]
          : []),
        {
          label: isReceivable ? 'Total sales' : 'Total purchases',
          value: formatInr(isReceivable ? stats.totalSales : stats.totalPurchases),
          sub: isReceivable ? 'Supply bills invoiced' : 'GRN QC approved · 0% GST honey',
          icon: ArrowUpRight,
          accent: 'stone',
        },
        {
          label: isReceivable ? 'Total receipts' : 'Total payments',
          value: formatInr(isReceivable ? stats.totalReceipts : stats.totalPayments),
          sub: isReceivable ? 'Collections received' : 'Paid to supplier',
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
              ...(walletCredits <= 0
                ? [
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
                    k.accent === 'violet' && 'border-violet-200 bg-violet-50/50',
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

        {selected && isReceivable && postedInterest > 0 ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-amber-950 space-y-0.5">
              <p className="font-semibold">
                Interest due {formatInr(postedInterest)}
                {Number(interestSummary?.unpostedEstimate ?? 0) > 0
                  ? ` (+${formatInr(Number(interestSummary?.unpostedEstimate))} unposted est.)`
                  : ''}
              </p>
              <p className="text-amber-900/90">
                {interestSummary?.slab?.name ?? 'Interest stage'} · GST @ {interestSummary?.gstRatePercent ?? 0}% on collection
                {interestSummary?.slab?.tiers?.length
                  ? ` · Tiers: ${interestSummary.slab.tiers.map((t) => `${t.fromDays}–${t.toDays ?? '∞'}d @ ${t.annualRatePercent}%`).join(', ')}`
                  : ''}
              </p>
            </div>
            {canManage ? (
              <MfgBtn
                size="sm"
                onClick={() => {
                  setInterestAmount(String(postedInterest));
                  setInterestOpen(true);
                }}
              >
                Settle interest
              </MfgBtn>
            ) : null}
          </div>
        ) : null}

        {selected && isReceivable && walletCredits > 0 && openBills.length > 0 ? (
          <div className="rounded-xl border border-violet-200 bg-violet-50/60 px-3 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-violet-950 space-y-0.5">
              <p className="font-semibold">Credit wallet {formatInr(walletCredits)} available</p>
              <p className="text-violet-900/90">
                Partial adjust to any open bill · ledger shows <strong>Reward used</strong> / credit applied · GST unchanged
              </p>
            </div>
            {canManage ? (
              <div className="flex flex-wrap gap-2">
                <MfgBtn
                  size="sm"
                  variant="secondary"
                  onClick={() => openWalletAdjust(openBills[0]!.id)}
                >
                  Adjust to bill
                </MfgBtn>
                <MfgBtn
                  size="sm"
                  onClick={() => applyRewards.mutate()}
                  disabled={applyRewards.isPending}
                >
                  Auto FIFO (all wallet)
                </MfgBtn>
              </div>
            ) : null}
          </div>
        ) : null}

        {selected && !isReceivable ? (
          <div className="rounded-xl border border-sky-200 bg-sky-50/60 px-3 py-2.5 text-xs text-sky-950 space-y-1">
            <p className="font-semibold">Purchase flow (GST / books)</p>
            <p className="text-sky-900/90 leading-relaxed">
              <strong>PO</strong> = estimate only (no ledger entry). <strong>GRN + QC pass</strong> = actual purchase
              payable — raw honey from farmer at <strong>0% GST</strong> (nil-rated / exempt purchase, no ITC). Balance =
              purchases minus payments. Pay supplier against closing balance.
            </p>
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
          <MfgResponsiveTable>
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
                  {canManage && walletCredits > 0 ? (
                    <th className="py-2.5 px-3 text-right w-[100px]">Wallet</th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {pagedOpenBills.map((b) => {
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
                    <td className="py-2.5 px-3 text-xs text-stone-600">{formatLedgerDate(b.billDate)}</td>
                    <td className="py-2.5 px-3 text-xs text-stone-600">
                      <span className="block">{formatLedgerDate(b.dueDate)}</span>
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
                    {canManage && walletCredits > 0 ? (
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          className="text-xs font-semibold text-violet-800 hover:underline"
                          onClick={() => openWalletAdjust(b.id)}
                        >
                          Adjust
                        </button>
                      </td>
                    ) : null}
                  </tr>
                );
                })}
              </tbody>
            </table>
          </MfgResponsiveTable>
          {openBills.length > billsPageSize ? (
            <WebPagination
              page={billsPage}
              pageSize={billsPageSize}
              total={openBills.length}
              totalPages={billsTotalPages}
              onPageChange={setBillsPage}
              onPageSizeChange={(size) => {
                setBillsPageSize(size);
                setBillsPage(1);
              }}
              pageSizeOptions={[5, 10, 25, 50]}
            />
          ) : null}
        </MfgCard>
      ) : null}

      {partnerId ? (
        <MfgCard padding="sm" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-stone-900">Ledger statement</p>
              <p className="text-xs text-stone-500">
                {selected?.displayName ?? 'Partner'} · newest first · {pagination.total} entries
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              {ENTRY_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setEntryFilter(f.id);
                    setPage(1);
                  }}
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

          <div className="rounded-xl border border-stone-200 bg-stone-50/60 p-3 space-y-3">
            <div>
              <p className="text-xs font-semibold text-stone-800">Export detailed statement</p>
              <p className="text-2xs text-stone-500 mt-0.5">
                All types included — sales, receipts, purchases, payments, scheme rewards &amp; adjustments
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
              <MfgField
                label="Company (GST unit)"
                hint={ledgerScopeLocked ? 'Scoped to your assigned company' : undefined}
              >
                <MfgSelect
                  value={effectiveLedgerEntity ?? ''}
                  disabled={ledgerScopeLocked}
                  onChange={(e) => {
                    setLegalEntityId(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All companies</option>
                  {legalEntities.map((le) => (
                    <option key={le.id} value={le.id}>
                      {le.legalName}
                      {le.gstin ? ` (${le.gstin})` : ''}
                    </option>
                  ))}
                </MfgSelect>
              </MfgField>
              <MfgField label="From date">
                <MfgInput type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
              </MfgField>
              <MfgField label="To date">
                <MfgInput type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
              </MfgField>
              <div className="sm:col-span-2 flex flex-wrap items-end gap-2">
                <MfgBtn
                  size="sm"
                  onClick={() => exportLedgerPdf()}
                  disabled={statementExporting || statementSharing}
                >
                  <FileText size={14} />
                  {statementExporting ? 'Generating…' : 'Export PDF'}
                </MfgBtn>
                <MfgBtn
                  size="sm"
                  variant="secondary"
                  onClick={() => shareLedgerWhatsApp()}
                  disabled={statementExporting || statementSharing}
                >
                  <MessageCircle size={14} />
                  {statementSharing ? 'Opening…' : 'Send WhatsApp'}
                </MfgBtn>
                {(dateFrom || dateTo || legalEntityId) ? (
                  <MfgBtn
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setDateFrom('');
                      setDateTo('');
                      setLegalEntityId('');
                      setPage(1);
                    }}
                  >
                    Clear dates
                  </MfgBtn>
                ) : null}
              </div>
            </div>
          </div>

          {entries.length === 0 ? (
            <p className="text-sm text-stone-500 py-8 text-center">No ledger entries{entryFilter !== 'all' ? ' for this filter' : ''}.</p>
          ) : (
            <MfgResponsiveTable>
              <table className="w-full min-w-[760px] text-sm border-collapse">
                <thead className="sticky top-0 z-10 bg-stone-50/95 backdrop-blur-sm text-xs font-semibold uppercase tracking-wide text-stone-500">
                  <tr>
                    <th className="py-2.5 px-3 text-left w-[110px]">Date</th>
                    <th className="py-2.5 px-3 text-left">Type</th>
                    <th className="py-2.5 px-3 text-left min-w-[180px]">Source</th>
                    <th className="py-2.5 px-3 text-left">Ref</th>
                    <th className="py-2.5 px-3 text-right w-[100px]">Debit</th>
                    <th className="py-2.5 px-3 text-right w-[100px]">Credit</th>
                    <th className="py-2.5 px-3 text-right w-[110px]">Book bal.</th>
                    <th className="py-2.5 px-3 text-left">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((e) => (
                    <tr key={e.id} className="border-t border-stone-100 hover:bg-stone-50/60 transition-colors">
                      <td className="py-2.5 px-3 text-xs whitespace-nowrap text-stone-600">
                        {formatLedgerDate(String(e.entryDate))}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={cn(
                            'inline-block rounded-md px-2 py-0.5 text-2xs font-semibold uppercase',
                            entryTypeBadgeClass(e.entryType),
                          )}
                        >
                          {entryTypeLabel(e.entryType)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <LedgerSourceCell entry={e} />
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-stone-500">
                        {e.refNo ?? '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-stone-800">
                        {e.debit ? formatInr(e.debit) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-emerald-700">
                        {e.credit ? formatInr(e.credit) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold tabular-nums">
                        {e.memoEntry ? (
                          <span className="text-violet-800 text-xs font-semibold" title="Wallet credit — apply to bills">
                            Wallet
                          </span>
                        ) : (
                          formatInr(e.displayBalanceAfter ?? e.balanceAfter)
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-stone-500 max-w-[160px] truncate" title={e.notes ?? ''}>
                        {e.notes ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-stone-200 bg-stone-50 font-semibold text-xs">
                    <td colSpan={4} className="py-2.5 px-3 text-stone-500">
                      Page {pagination.page} · {pageTotals.count} rows
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {formatInr(pageTotals.debit)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-emerald-800">
                      {formatInr(pageTotals.credit)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-emerald-900" title="Latest book balance">
                      {formatInr(balance)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </MfgResponsiveTable>
          )}
          {entries.length > 0 ? (
            <WebPagination
              page={pagination.page}
              pageSize={pagination.limit}
              total={pagination.total}
              totalPages={pagination.totalPages}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          ) : null}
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

      <MfgSheet
        open={interestOpen}
        onClose={() => setInterestOpen(false)}
        zIndex={210}
        title="Settle overdue interest"
        description={`${selected?.displayName ?? 'Customer'} · posted due ${formatInr(postedInterest)}`}
        footer={
          <MfgBtn
            className="w-full touch-manipulation min-h-11"
            disabled={settleInterest.isPending || !interestAmount || Number(interestAmount) <= 0}
            onClick={() => settleInterest.mutate()}
          >
            Collect {formatInr(interestGstPreview.total)}
            {waiveRemaining ? ' · waive balance' : ''}
          </MfgBtn>
        }
      >
        <div className="space-y-3 text-sm">
          <div className="rounded-xl bg-stone-50 border border-stone-200 px-3 py-2.5 space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="text-stone-500">Posted interest due</span>
              <span className="font-semibold tabular-nums">{formatInr(postedInterest)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-500">GST on collection</span>
              <span className="tabular-nums">{formatInr(interestGstPreview.gst)}</span>
            </div>
            <div className="flex justify-between border-t border-stone-200 pt-1.5 font-semibold">
              <span>Total collect</span>
              <span className="tabular-nums text-emerald-900">{formatInr(interestGstPreview.total)}</span>
            </div>
          </div>
          <MfgField label="Interest amount to collect (₹)">
            <MfgInput
              type="number"
              min={0}
              step="0.01"
              value={interestAmount}
              onChange={(e) => setInterestAmount(e.target.value)}
            />
          </MfgField>
          <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
            <input
              type="checkbox"
              className="rounded border-stone-300"
              checked={waiveRemaining}
              onChange={(e) => setWaiveRemaining(e.target.checked)}
            />
            Waive remaining interest (settlement deal · partial trust points)
          </label>
          <MfgField label="Payment mode">
            <MfgSelect value={collectMode} onChange={(e) => setCollectMode(e.target.value)}>
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="BANK">Bank</option>
            </MfgSelect>
          </MfgField>
          <MfgField label="Notes">
            <MfgInput value={interestNotes} onChange={(e) => setInterestNotes(e.target.value)} placeholder="Settlement remarks" />
          </MfgField>
        </div>
      </MfgSheet>

      <MfgSheet
        open={walletOpen}
        onClose={() => {
          setWalletOpen(false);
          setWalletBillId('');
          setWalletAmount('');
        }}
        zIndex={205}
        title="Adjust wallet to invoice"
        description={`${selected?.displayName ?? 'Partner'} · wallet ${formatInr(walletCredits)}`}
        footer={
          <MfgBtn
            className="w-full touch-manipulation min-h-11"
            disabled={
              applyWallet.isPending ||
              !walletBillId ||
              !walletAmount ||
              Number(walletAmount) <= 0 ||
              Number(walletAmount) > walletMaxApply + 0.01
            }
            onClick={() => applyWallet.mutate()}
          >
            Apply {formatInr(Number(walletAmount) || 0)} to bill
          </MfgBtn>
        }
      >
        <div className="space-y-3 text-sm">
          <MfgField label="Open invoice">
            <MfgSelect
              value={walletBillId}
              onChange={(e) => {
                const id = e.target.value;
                setWalletBillId(id);
                const bill = openBills.find((b) => b.id === id);
                if (bill) {
                  setWalletAmount(String(Math.min(walletCredits, bill.balanceDue)));
                }
              }}
            >
              <option value="">Select bill</option>
              {openBills.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.billNo} — due {formatInr(b.balanceDue)}
                </option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField
            label="Amount from wallet (₹)"
            hint={`Max ${formatInr(walletMaxApply)} (min of wallet & bill due)`}
          >
            <MfgInput
              type="number"
              min={0.01}
              max={walletMaxApply}
              step="0.01"
              value={walletAmount}
              onChange={(e) => setWalletAmount(e.target.value)}
            />
          </MfgField>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              className="rounded-lg border border-violet-200 px-2.5 py-1 text-xs font-medium text-violet-900 hover:bg-violet-50"
              onClick={() => setWalletAmount(String(walletMaxApply))}
            >
              Full {formatInr(walletMaxApply)}
            </button>
            {walletMaxApply > 1 ? (
              <button
                type="button"
                className="rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-50"
                onClick={() => setWalletAmount(String(Math.round(walletMaxApply / 2)))}
              >
                Half
              </button>
            ) : null}
          </div>
          {walletBill ? (
            <p className="text-xs text-stone-600 rounded-lg bg-stone-50 border border-stone-200 px-3 py-2">
              After apply: bill balance ≈{' '}
              <strong>{formatInr(Math.max(0, walletBill.balanceDue - (Number(walletAmount) || 0)))}</strong>
              {' · '}book balance reduces by wallet amount · collect remaining in cash/UPI
            </p>
          ) : null}
        </div>
      </MfgSheet>
    </div>
  );
}
