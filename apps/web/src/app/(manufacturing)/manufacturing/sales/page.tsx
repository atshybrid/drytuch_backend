'use client';

import Link from 'next/link';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ChevronDown,
  Clock,
  FileText,
  IndianRupee,
  Package,
  QrCode,
  Truck,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { fetchAndShowPrintPreview, openPrintPreviewWindow } from '@/lib/mfg-print-preview';
import { cn, formatInr } from '@/lib/utils';
import {
  mfgCan,
  mfgCanApprovePayments,
  mfgCanFinance,
  getMfgPermissions,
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
  MfgTabs,
} from '@/components/manufacturing/manufacturing-ui';
import { MfgSheet } from '@/components/manufacturing/mfg-sheet';
import { SalesMobileList } from '@/features/manufacturing/sales/sales-mobile-list';
import {
  RetailUpiChannelBadge,
  UpiPaymentProofThumb,
} from '@/components/manufacturing/retail-upi-payment-ui';
import { classifyRetailUpiPayment } from '@/features/manufacturing/sales/retail-upi-payment-channel';

type CashDiscountPreview = {
  eligible?: boolean;
  daysSinceBill?: number;
  slabName?: string;
  discountPercent?: number;
  balanceDue?: number;
  netCollect?: number;
  discount?: {
    cashDiscountTotal?: number;
    cashDiscountTaxable?: number;
    cashDiscountTax?: number;
    invoiceGrandTotal?: number;
  };
};

type SettlementPreview = {
  mode?: 'discount' | 'interest' | 'standard';
  daysSinceBill?: number;
  slabName?: string;
  discountPercent?: number;
  discountAmount?: number;
  balanceDue?: number;
  netCollect?: number;
  interestAmount?: number;
  interestDays?: number;
  annualRatePercent?: number;
  totalDue?: number;
  cashDiscount?: CashDiscountPreview;
};

type Bill = {
  id: string;
  billNo: string;
  billDate?: string;
  partnerId?: string | null;
  customerName?: string;
  saleChannel?: string;
  paymentMode: string;
  subtotal?: number;
  taxAmount?: number;
  grandTotal: number;
  balanceDue: number;
  amountPaid: number;
  paidPercent?: number;
  paymentCount?: number;
  status: string;
  dueDate?: string;
  gstInvoiceNo?: string;
  isOverdue?: boolean;
  paymentStatus?: string;
  pendingPaymentAmount?: number;
  cashDiscountPreview?: CashDiscountPreview;
  gatePass?: {
    passNo: string;
    status: string;
    qrToken?: string;
    exitAt?: string | null;
    vehicleNo?: string | null;
    driverName?: string | null;
  } | null;
  ewayBillNo?: string | null;
  ewayBillRequired?: boolean;
};

function billDaysLeft(b: Bill) {
  if (!b.dueDate || b.balanceDue <= 0) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(b.dueDate);
  due.setHours(0, 0, 0, 0);
  return Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function daysLeftLabel(days: number | null, isOverdue?: boolean) {
  if (days == null) return null;
  if (days < 0 || isOverdue) return `${Math.abs(days)}d overdue`;
  if (days === 0) return 'Due today';
  if (days === 1) return '1 day left';
  return `${days}d left`;
}

type PendingPayment = {
  id: string;
  billNo: string;
  customerName?: string;
  amount: number;
  paymentMode?: string;
  transactionRef?: string;
  documentUrl?: string;
  documentName?: string;
  notes?: string;
  billBalanceDue: number;
};

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'open', label: 'Open' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'invoiced', label: 'Invoiced' },
] as const;

function formatDate(d?: string) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function payModeLabel(mode: string) {
  const map: Record<string, string> = {
    CASH: 'Cash',
    CREDIT: 'Credit',
    UPI: 'UPI',
    BANK: 'Bank',
  };
  return map[mode] ?? mode;
}

function customerKey(b: Bill) {
  return b.partnerId || b.customerName?.trim() || 'walk-in';
}

function billPendingApproval(b: Bill) {
  return Number(b.pendingPaymentAmount) > 0;
}

function billCollectable(b: Bill) {
  return (
    b.balanceDue > 0 &&
    b.status !== 'INVOICED' &&
    b.status !== 'CANCELLED' &&
    !billPendingApproval(b)
  );
}

export default function SalesDashboardPage() {
  const searchParams = useSearchParams();
  const highlightBillId = searchParams.get('bill');
  const qc = useQueryClient();
  const perms = getMfgPermissions();
  const canFinance = mfgCanFinance(perms);
  const canCollect = mfgCan('manufacture.sales.collect', perms);
  const canApprove = mfgCanApprovePayments(perms);

  const [filter, setFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [anchorCustomer, setAnchorCustomer] = useState<string | null>(null);
  const [payTargets, setPayTargets] = useState<Bill[]>([]);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('CASH');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [proofName, setProofName] = useState('');
  const [uploading, setUploading] = useState(false);

  const billParams = useMemo(() => {
    if (filter === 'overdue') return { overdue: true };
    if (filter === 'invoiced') return { status: 'INVOICED' };
    return {};
  }, [filter]);

  const dashQ = useQuery({
    queryKey: ['mfg-sales-dash'],
    queryFn: manufacturingApi.salesDashboard,
    enabled: canFinance,
  });
  const settingsQ = useQuery({ queryKey: ['mfg-settings'], queryFn: manufacturingApi.settings });
  const ewayQ = useQuery({
    queryKey: ['mfg-eway-bill'],
    queryFn: () => manufacturingApi.ewayBillStatus(),
  });

  const ewayFeatureOn = Boolean(
    (ewayQ.data as { enabled?: boolean; configured?: boolean } | undefined)?.enabled &&
      (ewayQ.data as { configured?: boolean } | undefined)?.configured,
  );

  const enableEway = useMutation({
    mutationFn: () => manufacturingApi.ewayBillUpdateSettings({ enabled: true, sandbox: true }),
    onSuccess: () => {
      toast.success('E-way bill enabled (PeriOne sandbox)');
      qc.invalidateQueries({ queryKey: ['mfg-eway-bill'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Enable failed'),
  });

  const generateEway = useMutation({
    mutationFn: ({ billId, vehicleNo }: { billId: string; vehicleNo?: string }) =>
      manufacturingApi.ewayBillGenerateForSupplyBill(billId, {
        vehicleNo,
        allowMockOnFailure: true,
      }),
    onSuccess: (data) => {
      const result = data as {
        ewayBillNo?: string;
        previewOnly?: boolean;
        message?: string;
        print?: { html?: string; layout?: string };
      };
      if (result.previewOnly) {
        toast.warning(result.message ?? `Preview e-way: ${result.ewayBillNo}`);
      } else {
        toast.success(`E-way bill: ${result.ewayBillNo}`);
      }
      qc.invalidateQueries({ queryKey: ['mfg-supply-bills'] });
      if (result.print?.html && result.ewayBillNo) {
        const win = openPrintPreviewWindow('E-way bill');
        if (win) {
          fetchAndShowPrintPreview(
            win,
            async () => ({ html: result.print!.html!, layout: result.print!.layout ?? 'A4_PORTRAIT' }),
            result.ewayBillNo!,
          );
        }
      }
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'E-way bill failed'),
  });

  const billsQ = useQuery({
    queryKey: ['mfg-supply-bills', filter],
    queryFn: () => manufacturingApi.supplyBills({ ...billParams, excludeInternal: true }),
  });
  const pendingQ = useQuery({
    queryKey: ['mfg-pending-payments'],
    queryFn: manufacturingApi.pendingPayments,
    enabled: canApprove,
    refetchInterval: canApprove ? 30_000 : false,
  });

  const d = dashQ.data ?? {};
  const bills = useMemo(() => {
    const raw = (billsQ.data?.bills ?? []) as Bill[];
    if (filter !== 'open') return raw;
    return raw.filter(
      (b) =>
        b.balanceDue > 0 &&
        (b.status === 'OPEN' || b.status === 'PARTIALLY_PAID'),
    );
  }, [billsQ.data, filter]);

  useLayoutEffect(() => {
    if (!highlightBillId || billsQ.isLoading) return;
    const row = document.getElementById(`supply-bill-${highlightBillId}`);
    row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [highlightBillId, billsQ.isLoading, bills.length]);

  const pending = (pendingQ.data?.payments ?? []) as PendingPayment[];
  const pendingByBillNo = useMemo(() => {
    const map = new Map<string, PendingPayment>();
    for (const p of pending) {
      if (!map.has(p.billNo)) map.set(p.billNo, p);
    }
    return map;
  }, [pending]);

  const payBill = payTargets[0] ?? null;
  const isBulkPay = payTargets.length > 1;

  const settlementQ = useQuery({
    queryKey: ['mfg-settlement-preview', payBill?.id],
    queryFn: () => manufacturingApi.settlementPreview(payBill!.id) as Promise<SettlementPreview>,
    enabled: Boolean(payBill && !isBulkPay),
  });
  const settlement = settlementQ.data;
  const cashDiscount = settlement?.cashDiscount ?? (settlement?.mode === 'discount' ? settlement : undefined);
  const hasCashDiscount =
    settlement?.mode === 'discount' &&
    settlement.netCollect != null &&
    settlement.netCollect < (payBill?.balanceDue ?? 0);
  const hasLateInterest =
    settlement?.mode === 'interest' &&
    (settlement.interestAmount ?? 0) > 0 &&
    settlement.totalDue != null;

  const openPaySheet = async (bills: Bill[]) => {
    if (!bills.length) return;
    const first = bills[0];
    let totalDue = bills.reduce((s, b) => s + b.balanceDue, 0);
    if (bills.length === 1) {
      try {
        const preview = (await manufacturingApi.settlementPreview(first.id)) as SettlementPreview;
        if (preview.mode === 'discount' && preview.netCollect != null && preview.netCollect < first.balanceDue) {
          totalDue = preview.netCollect;
        } else if (preview.mode === 'interest' && preview.totalDue != null) {
          totalDue = preview.totalDue;
        }
      } catch {
        /* use full balance */
      }
    }
    setPayTargets(bills);
    setPayAmount(String(totalDue));
    setPayMode(
      first.paymentMode === 'CREDIT'
        ? 'BANK'
        : first.paymentMode === 'CASH'
          ? 'CASH'
          : first.paymentMode || 'CASH',
    );
    setPayRef('');
    setPayNotes('');
    setProofUrl('');
    setProofName('');
  };

  const resetPayForm = () => {
    setPayTargets([]);
    setPayAmount('');
    setPayRef('');
    setPayNotes('');
    setProofUrl('');
    setProofName('');
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
    setAnchorCustomer(null);
  };

  const toggleBillSelect = (bill: Bill) => {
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

  const selectAllForCustomer = () => {
    const open = bills.filter(billCollectable);
    if (!open.length) return;
    const key = anchorCustomer ?? customerKey(open[0]);
    const same = open.filter((b) => customerKey(b) === key);
    setAnchorCustomer(key);
    setSelectedIds(new Set(same.map((b) => b.id)));
  };

  const collectableBills = useMemo(() => bills.filter(billCollectable), [bills]);
  const selectableForAnchor = useMemo(() => {
    if (!collectableBills.length) return [];
    const key = anchorCustomer ?? customerKey(collectableBills[0]);
    return collectableBills.filter((b) => customerKey(b) === key);
  }, [collectableBills, anchorCustomer]);
  const allCustomerSelected =
    selectableForAnchor.length > 0 &&
    selectableForAnchor.every((b) => selectedIds.has(b.id));

  const selectedBills = useMemo(
    () => bills.filter((b) => selectedIds.has(b.id)),
    [bills, selectedIds],
  );
  const selectedTotal = selectedBills.reduce((s, b) => s + b.balanceDue, 0);

  const collectPay = useMutation({
    mutationFn: async () => {
      const payload = {
        paymentMode: payMode,
        transactionRef: payRef.trim() || undefined,
        documentUrl: proofUrl || undefined,
        documentName: proofName || undefined,
        notes: payNotes.trim() || 'Collection against supply bill',
      };

      if (isBulkPay) {
        for (const b of payTargets) {
          let amount = b.balanceDue;
          try {
            const preview = (await manufacturingApi.settlementPreview(b.id)) as SettlementPreview;
            if (preview.mode === 'discount' && preview.netCollect != null && preview.netCollect < b.balanceDue) {
              amount = preview.netCollect;
            } else if (preview.mode === 'interest' && preview.totalDue != null) {
              amount = preview.totalDue;
            }
          } catch {
            /* full balance */
          }
          await manufacturingApi.recordBillPayment(b.id, {
            ...payload,
            amount,
            notes: `${payload.notes} · ${b.billNo}`,
          });
        }
        return { bulk: true, count: payTargets.length };
      }

      return manufacturingApi.recordBillPayment(payTargets[0]!.id, {
        ...payload,
        amount: Number(payAmount),
      });
    },
    onSuccess: (data) => {
      const bulk = (data as { bulk?: boolean }).bulk;
      const pendingApproval = (data as { pendingApproval?: boolean }).pendingApproval;
      if (bulk) {
        toast.success(`Collected ${payTargets.length} invoice(s)`);
      } else if (pendingApproval) {
        toast.success(
          'Submitted for accounts approval — receipt & ledger update after owner/accounts approves',
          { duration: 6000 },
        );
      } else {
        toast.success('Payment recorded · receipt posted to ledger');
      }
      resetPayForm();
      clearSelection();
      qc.invalidateQueries({ queryKey: ['mfg-sales-dash'] });
      qc.invalidateQueries({ queryKey: ['mfg-supply-bills'] });
      qc.invalidateQueries({ queryKey: ['mfg-pending-payments'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Payment failed'),
  });

  const approvePay = useMutation({
    mutationFn: (id: string) => manufacturingApi.approvePayment(id),
    onSuccess: () => {
      toast.success('Payment approved & posted to ledger');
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

  const invoiceCfg = (settingsQ.data?.settings as { invoiceConfig?: Record<string, unknown> } | undefined)
    ?.invoiceConfig;
  const allowGstOnCredit = invoiceCfg?.allowGstInvoiceOnCredit === true;
  const printLayouts = {
    supply: String(invoiceCfg?.supplyBillLayout ?? 'A5_LANDSCAPE'),
    gst: String(invoiceCfg?.gstInvoiceLayout ?? 'A4_PORTRAIT'),
    gate: String(invoiceCfg?.gatePassLayout ?? 'A5_PORTRAIT'),
  };

  const issueGst = useMutation({
    mutationFn: (billId: string) =>
      manufacturingApi.convertBillInvoice(billId, { forceOnCredit: true }),
    onSuccess: () => {
      toast.success('GST tax invoice issued on account');
      qc.invalidateQueries({ queryKey: ['mfg-supply-bills'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not issue invoice'),
  });

  const openReceivables = useMemo(() => {
    const raw = (billsQ.data?.bills ?? []) as Bill[];
    return raw
      .filter((b) => b.balanceDue > 0)
      .reduce((s, b) => s + b.balanceDue, 0);
  }, [billsQ.data]);

  const stats = canFinance
    ? [
        { label: "Today's sales", value: formatInr(Number(d.todaySales ?? 0)), sub: `${d.todayBills ?? 0} bills`, icon: IndianRupee },
        { label: 'Open receivables', value: formatInr(openReceivables), sub: 'All open bills', icon: Wallet },
        { label: 'Overdue', value: formatInr(Number(d.overdueAmount ?? 0)), sub: `${d.overdueBills ?? 0} bills`, warn: true, icon: AlertTriangle },
        { label: 'Gate pending', value: d.gatePassesPending ?? 0, sub: `${d.cashToday ?? 0} cash today`, icon: QrCode },
      ]
    : [{ label: 'Bills today', value: d.todayBills ?? bills.length, sub: 'Posted today', icon: Package }];

  const refRequired = payMode === 'UPI' || payMode === 'BANK';
  const payAmtNum = Number(payAmount) || 0;
  const payBalance = isBulkPay
    ? payTargets.reduce((s, b) => s + b.balanceDue, 0)
    : payBill?.balanceDue ?? 0;
  const canSubmitPay =
    payTargets.length > 0 &&
    (isBulkPay || (payAmount && payAmtNum > 0 && payAmtNum <= payBalance)) &&
    (!refRequired || payRef.trim().length >= 4);
  const afterPay = Math.max(0, payBalance - payAmtNum);
  const netCollectAmount = hasCashDiscount
    ? settlement!.netCollect!
    : hasLateInterest
      ? settlement!.totalDue!
      : payBalance;
  const isFullSettlement =
    !isBulkPay &&
    payAmtNum > 0 &&
    (Math.abs(payAmtNum - netCollectAmount) <= 0.02 || payAmtNum >= payBalance - 0.009);
  const isPartialPayment =
    !isBulkPay && payAmtNum > 0 && payAmtNum < netCollectAmount - 0.02 && payAmtNum < payBalance - 0.009;

  const onProofPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { url, fileName } = await manufacturingApi.uploadPaymentProof(file);
      setProofUrl(url);
      setProofName(fileName);
      toast.success('Proof uploaded');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <>
      <div className="lg:hidden">
        <SalesMobileList basePath="/manufacturing" />
      </div>
      <div className="hidden lg:block space-y-4">
      <MfgPageHeader
        eyebrow="Sales"
        title="Sales"
        breadcrumb={[{ label: 'Dashboard', href: '/manufacturing' }, { label: 'Sales' }]}
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/manufacturing/sales/internal">
              <MfgBtn variant="secondary" size="sm">Child company bills</MfgBtn>
            </Link>
            {mfgCan('manufacture.sales.create', perms) ? (
              <Link href="/manufacturing/sales/new">
                <MfgBtn>+ New sale</MfgBtn>
              </Link>
            ) : null}
          </div>
        }
      />

      {canApprove && pending.length > 0 ? (
        <MfgCard padding="sm" className="border-amber-200 bg-amber-50/50 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-amber-950">
              Accounts approval queue ({pending.length})
            </p>
            <span className="text-2xs text-amber-800">Maker-checker · verify UTR &amp; proof before approve</span>
          </div>
          <MfgResponsiveTable className="border-amber-200/80">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-stone-500 border-b border-amber-200/60">
                  <th className="py-2 pr-3">Bill</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3 text-right">Amount</th>
                  <th className="py-2 pr-3">Mode / Ref</th>
                  <th className="py-2 pr-3">Proof</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {pending.map((p) => (
                  <tr key={p.id} className="border-b border-amber-100/80">
                    <td className="py-2 pr-3 font-mono text-xs">{p.billNo}</td>
                    <td className="py-2 pr-3">{p.customerName ?? '—'}</td>
                    <td className="py-2 pr-3 text-right font-semibold tabular-nums">{formatInr(p.amount)}</td>
                    <td className="py-2 pr-3 text-xs space-y-1">
                      <span>{p.paymentMode ?? '—'}</span>
                      <RetailUpiChannelBadge
                        fields={{
                          paymentMode: p.paymentMode,
                          notes: p.notes,
                          transactionRef: p.transactionRef,
                          documentUrl: p.documentUrl,
                          documentName: p.documentName,
                        }}
                      />
                      {p.transactionRef ? (
                        <span className="block font-mono text-stone-600">{p.transactionRef}</span>
                      ) : null}
                    </td>
                    <td className="py-2 pr-3 text-xs align-top">
                      {p.documentUrl ? (
                        <UpiPaymentProofThumb
                          documentUrl={p.documentUrl}
                          documentName={p.documentName}
                        />
                      ) : classifyRetailUpiPayment({
                          paymentMode: p.paymentMode,
                          notes: p.notes,
                          transactionRef: p.transactionRef,
                          documentUrl: p.documentUrl,
                        }) === 'razorpay' ? (
                        <span className="text-2xs text-stone-500">Auto from Razorpay — no screenshot</span>
                      ) : (
                        <span className="text-stone-400">—</span>
                      )}
                    </td>
                    <td className="py-2">
                      <div className="flex gap-1 justify-end">
                        <MfgBtn size="sm" onClick={() => approvePay.mutate(p.id)} disabled={approvePay.isPending}>
                          Approve
                        </MfgBtn>
                        <MfgBtn
                          size="sm"
                          variant="secondary"
                          onClick={() => rejectPay.mutate(p.id)}
                          disabled={rejectPay.isPending}
                        >
                          Reject
                        </MfgBtn>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </MfgResponsiveTable>
        </MfgCard>
      ) : null}

      <div className={`grid gap-3 grid-cols-2 ${canFinance ? 'lg:grid-cols-4' : 'lg:grid-cols-1 max-w-xs'}`}>
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <MfgCard
              key={s.label}
              padding="sm"
              className={cn(
                'relative overflow-hidden',
                s.warn ? 'border-amber-200 bg-gradient-to-br from-amber-50 to-white' : 'bg-gradient-to-br from-white to-stone-50',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-2xs font-medium text-stone-500">{s.label}</p>
                  <p className={`text-xl font-bold tabular-nums mt-0.5 ${s.warn ? 'text-amber-900' : 'text-emerald-900'}`}>
                    {s.value}
                  </p>
                  {s.sub ? <p className="text-2xs text-stone-400 mt-0.5">{s.sub}</p> : null}
                </div>
                <div className={cn('rounded-lg p-2', s.warn ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800')}>
                  <Icon size={18} aria-hidden />
                </div>
              </div>
            </MfgCard>
          );
        })}
      </div>

      <MfgCard padding="sm" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <MfgTabs
            tabs={FILTERS.map((f) => ({ id: f.id, label: f.label }))}
            active={filter}
            onChange={(id) => {
              setFilter(id);
              clearSelection();
            }}
          />
          {canCollect ? (
            <p className="text-2xs text-stone-500">
              Tick open invoices from one customer · bulk collect
            </p>
          ) : null}
        </div>

        <MfgResponsiveTable className="-mx-1">
          <table className="w-full min-w-[880px] text-sm border-collapse">
            <thead className="sticky top-0 z-10 bg-stone-50/95 backdrop-blur-sm">
              <tr className="border-b border-stone-200 text-left text-xs font-semibold uppercase tracking-wide text-stone-500">
                {canCollect ? (
                  <th className="py-2 pr-2 w-9">
                    <input
                      type="checkbox"
                      className="rounded border-stone-300"
                      checked={allCustomerSelected}
                      onChange={() => {
                        if (allCustomerSelected) clearSelection();
                        else selectAllForCustomer();
                      }}
                      aria-label="Select customer invoices"
                    />
                  </th>
                ) : null}
                <th className="py-2 pr-3 w-[100px]">Date</th>
                <th className="py-2 pr-3 w-[130px]">Bill</th>
                <th className="py-2 pr-3">Customer</th>
                {canFinance ? <th className="py-2 pr-3 text-right w-[100px]">Total</th> : null}
                <th className="py-2 pr-3 w-[130px]">Due / Paid</th>
                <th className="py-2 pr-3 w-[100px]">Status</th>
                <th className="py-2 pr-3 w-[110px]">Gate</th>
                <th className="py-2 pr-3 text-right w-[120px]">Actions</th>
              </tr>
            </thead>
            <tbody>
              {billsQ.isError ? (
                <tr>
                  <td colSpan={7 + (canFinance ? 1 : 0) + (canCollect ? 1 : 0)} className="py-8 text-center text-sm">
                    <p className="text-red-700 font-medium">Could not load bills</p>
                    <p className="text-stone-500 text-xs mt-1">
                      {billsQ.error instanceof ApiError ? billsQ.error.message : 'Server error — check database migrations'}
                    </p>
                    <button
                      type="button"
                      className="mt-2 text-emerald-800 underline text-xs"
                      onClick={() => billsQ.refetch()}
                    >
                      Retry
                    </button>
                  </td>
                </tr>
              ) : billsQ.isLoading ? (
                <tr>
                  <td colSpan={7 + (canFinance ? 1 : 0) + (canCollect ? 1 : 0)} className="py-8 text-center text-stone-500 text-sm">
                    Loading bills…
                  </td>
                </tr>
              ) : bills.length === 0 ? (
                <tr>
                  <td colSpan={7 + (canFinance ? 1 : 0) + (canCollect ? 1 : 0)} className="py-8 text-center text-stone-500 text-sm">
                    No bills. <Link href="/manufacturing/sales/new" className="text-emerald-800 underline">New sale</Link>
                  </td>
                </tr>
              ) : (
                bills.map((b) => {
                  const collectable = billCollectable(b);
                  const pendingApproval = billPendingApproval(b);
                  const isSelected = selectedIds.has(b.id);
                  const sameCustomer =
                    !anchorCustomer || customerKey(b) === anchorCustomer;
                  const daysLeft = billDaysLeft(b);
                  const dueLabel = daysLeftLabel(daysLeft, b.isOverdue);
                  return (
                  <tr
                    key={b.id}
                    id={`supply-bill-${b.id}`}
                    className={cn(
                      'border-b border-stone-100 transition-colors',
                      'hover:bg-stone-50/70',
                      b.isOverdue && 'bg-red-50/30 hover:bg-red-50/50',
                      isSelected && 'bg-emerald-50/60 hover:bg-emerald-50/80',
                      highlightBillId === b.id && 'ring-2 ring-emerald-500 ring-inset bg-emerald-50/80',
                      canCollect && collectable && anchorCustomer && !sameCustomer && 'opacity-40',
                    )}
                  >
                    {canCollect ? (
                      <td className="py-2.5 pr-2 align-middle">
                        {collectable ? (
                          <input
                            type="checkbox"
                            className="rounded border-stone-300"
                            checked={isSelected}
                            disabled={!!anchorCustomer && !sameCustomer && !isSelected}
                            onChange={() => toggleBillSelect(b)}
                            aria-label={`Select ${b.billNo}`}
                          />
                        ) : null}
                      </td>
                    ) : null}
                    <td className="py-3 pr-3 text-xs whitespace-nowrap text-stone-600">{formatDate(b.billDate)}</td>
                    <td className="py-3 pr-3">
                      <span className="font-mono text-xs font-bold text-emerald-900">{b.billNo}</span>
                      <span className="mt-0.5 block text-2xs text-stone-400">{payModeLabel(b.paymentMode)}</span>
                      {b.gstInvoiceNo ? (
                        <span className="mt-0.5 block text-2xs font-mono text-violet-800">
                          GST {b.gstInvoiceNo}
                        </span>
                      ) : null}
                      {b.ewayBillNo ? (
                        <span className="mt-0.5 block text-2xs font-mono text-violet-900">
                          EWB {b.ewayBillNo}
                        </span>
                      ) : b.ewayBillRequired ? (
                        <span className="mt-0.5 inline-flex rounded-full bg-amber-100 px-1.5 py-0.5 text-2xs font-bold text-amber-900">
                          E-way required
                        </span>
                      ) : null}
                    </td>
                    <td className="py-3 pr-3 max-w-[180px]">
                      <span className="block truncate font-medium text-stone-800" title={b.customerName ?? ''}>
                        {b.customerName ?? '—'}
                      </span>
                    </td>
                    {canFinance ? (
                      <td className="py-3 pr-3 text-right tabular-nums font-medium">{formatInr(b.grandTotal)}</td>
                    ) : null}
                    <td className="py-3 pr-3">
                      {b.balanceDue > 0 ? (
                        <button
                          type="button"
                          className={cn(
                            'w-full text-left space-y-1 rounded-lg px-1 py-0.5 -mx-1 transition-colors',
                            collectable && canCollect && 'hover:bg-emerald-50 cursor-pointer',
                          )}
                          onClick={() => collectable && canCollect && openPaySheet([b])}
                          disabled={!collectable || !canCollect}
                        >
                          <div className="flex justify-between text-xs tabular-nums">
                            <span className={b.isOverdue ? 'text-red-700 font-bold' : 'font-bold text-stone-900'}>
                              {formatInr(b.balanceDue)}
                            </span>
                            <span className="text-stone-400">{b.paidPercent ?? 0}%</span>
                          </div>
                          <div className="h-2 rounded-full bg-stone-200 overflow-hidden">
                            <div
                              className={cn(
                                'h-full rounded-full transition-all',
                                b.isOverdue ? 'bg-red-500' : 'bg-emerald-600',
                              )}
                              style={{ width: `${Math.min(100, b.paidPercent ?? 0)}%` }}
                            />
                          </div>
                        </button>
                      ) : (
                        <div className="space-y-0.5">
                          <span className="text-xs font-semibold text-emerald-700">Paid</span>
                          <div className="h-2 rounded-full bg-emerald-200 overflow-hidden">
                            <div className="h-full w-full rounded-full bg-emerald-600" />
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-3 align-middle">
                      <MfgStatusChip status={b.paymentStatus ?? b.status} />
                      {Number(b.pendingPaymentAmount) > 0 ? (
                        <span className="mt-1 block text-2xs font-medium text-amber-800">
                          {formatInr(Number(b.pendingPaymentAmount))} awaiting approval
                          {canApprove ? ' — approve below' : ''}
                        </span>
                      ) : null}
                      {dueLabel && b.balanceDue > 0 ? (
                        <span
                          className={cn(
                            'mt-1 block text-2xs font-medium',
                            b.isOverdue || (daysLeft != null && daysLeft < 0)
                              ? 'text-red-600'
                              : daysLeft === 0
                                ? 'text-amber-700'
                                : 'text-stone-500',
                          )}
                        >
                          {dueLabel}
                        </span>
                      ) : b.isOverdue ? (
                        <span className="mt-1 block text-2xs font-medium text-red-600">Overdue</span>
                      ) : null}
                    </td>
                    <td className="py-3 pr-3 align-middle">
                      {b.gatePass ? (
                        <div className="space-y-0.5">
                          <span
                            className={cn(
                              'inline-flex rounded-full px-2 py-0.5 text-2xs font-bold',
                              b.gatePass.status === 'EXIT_APPROVED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-900',
                            )}
                          >
                            {b.gatePass.status === 'EXIT_APPROVED' ? 'Exit OK' : 'At gate'}
                          </span>
                          <span className="block text-2xs font-mono text-stone-500">{b.gatePass.passNo}</span>
                          {b.gatePass.vehicleNo ? (
                            <span className="block text-2xs text-stone-500">{b.gatePass.vehicleNo}</span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-2xs text-stone-400">—</span>
                      )}
                    </td>
                    <td className="py-3 pr-3 align-middle">
                      <div className="flex items-center gap-1 justify-end">
                        {pendingApproval ? (
                          <div
                            className="inline-flex max-w-[180px] flex-col items-end gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-right"
                            title={
                              canApprove
                                ? 'Approve in the queue above'
                                : 'Submitted to accounts — cannot collect again until approved or rejected'
                            }
                          >
                            <span className="inline-flex items-center gap-1 text-2xs font-bold uppercase tracking-wide text-amber-900">
                              <Clock size={12} aria-hidden />
                              Awaiting approval
                            </span>
                            <span className="text-2xs font-semibold tabular-nums text-amber-800">
                              {formatInr(Number(b.pendingPaymentAmount))}
                            </span>
                            {(() => {
                              const pp = pendingByBillNo.get(b.billNo);
                              if (!pp) return null;
                              return (
                                <RetailUpiChannelBadge
                                  size="xs"
                                  short
                                  fields={{
                                    paymentMode: pp.paymentMode,
                                    notes: pp.notes,
                                    transactionRef: pp.transactionRef,
                                    documentUrl: pp.documentUrl,
                                    documentName: pp.documentName,
                                  }}
                                />
                              );
                            })()}
                          </div>
                        ) : collectable && canCollect ? (
                          <button
                            type="button"
                            onClick={() => openPaySheet([b])}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-800 active:scale-[0.98] touch-manipulation transition-all"
                          >
                            <IndianRupee size={13} aria-hidden />
                            Collect
                          </button>
                        ) : null}
                        <BillPrintBtn
                          id={b.id}
                          hasGst={!!b.gstInvoiceNo}
                          layouts={printLayouts}
                          ewayBillNo={b.ewayBillNo}
                          ewayBillRequired={b.ewayBillRequired}
                          ewayFeatureOn={ewayFeatureOn}
                          vehicleNo={b.gatePass?.vehicleNo}
                          onEnableEway={() => enableEway.mutate()}
                          enableEwayPending={enableEway.isPending}
                          onGenerateEway={(vehicleNo) =>
                            generateEway.mutate({ billId: b.id, vehicleNo })
                          }
                          generateEwayPending={generateEway.isPending}
                          onIssueGst={
                            canApprove && !b.gstInvoiceNo && b.balanceDue > 0 && allowGstOnCredit
                              ? () => issueGst.mutate(b.id)
                              : undefined
                          }
                          issueGstPending={issueGst.isPending}
                        />
                      </div>
                    </td>
                  </tr>
                );
                })
              )}
            </tbody>
          </table>
        </MfgResponsiveTable>
      </MfgCard>

      {canCollect && selectedBills.length > 0 ? (
        <div className="fixed bottom-16 left-0 right-0 z-40 border-t border-emerald-200 bg-emerald-50 px-4 py-3 shadow-lg lg:bottom-4 lg:left-60 lg:right-4 lg:rounded-xl lg:border">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
            <div className="text-sm">
              <span className="font-semibold text-emerald-950">{selectedBills.length} invoice(s)</span>
              <span className="text-stone-600"> · {selectedBills[0]?.customerName ?? 'Customer'}</span>
              <span className="ml-2 font-bold tabular-nums text-emerald-900">{formatInr(selectedTotal)}</span>
            </div>
            <div className="flex gap-2">
              <MfgBtn size="sm" variant="secondary" onClick={clearSelection}>Clear</MfgBtn>
              <MfgBtn
                size="sm"
                className="touch-manipulation min-h-10"
                onClick={() => openPaySheet(selectedBills)}
              >
                Collect {formatInr(selectedTotal)}
              </MfgBtn>
            </div>
          </div>
        </div>
      ) : null}

      <MfgSheet
        open={payTargets.length > 0}
        onClose={resetPayForm}
        zIndex={200}
        title={
          isBulkPay
            ? `Collect ${payTargets.length} invoices`
            : canApprove
              ? 'Record payment'
              : 'Submit payment for approval'
        }
        description={
          payBill
            ? isBulkPay
              ? `${payBill.customerName ?? 'Customer'} — ${formatInr(payBalance)} total due`
              : `${payBill.billNo} · ${payBill.customerName ?? 'Customer'} — ${formatInr(payBill.balanceDue)} due`
            : ''
        }
        footer={
          <MfgBtn
            className="w-full touch-manipulation min-h-11"
            onClick={() => collectPay.mutate()}
            disabled={collectPay.isPending || !canSubmitPay || uploading}
          >
            {isBulkPay
              ? `Collect ${payTargets.length} invoices`
              : isFullSettlement
                ? canApprove
                  ? 'Post full settlement'
                  : 'Submit full payment'
                : isPartialPayment
                  ? canApprove
                    ? `Post partial · ${formatInr(afterPay)} left`
                    : 'Submit partial payment'
                  : canApprove
                    ? 'Post payment'
                    : 'Submit for approval'}
          </MfgBtn>
        }
      >
        <div className="space-y-3">
          {isBulkPay ? (
            <div className="rounded-xl border border-stone-200 divide-y divide-stone-100 text-xs max-h-40 overflow-y-auto">
              {payTargets.map((b) => (
                <div key={b.id} className="flex justify-between gap-2 px-3 py-2">
                  <span className="font-mono font-semibold text-emerald-900">{b.billNo}</span>
                  <span className="tabular-nums font-medium">{formatInr(b.balanceDue)}</span>
                </div>
              ))}
            </div>
          ) : null}
          {payBill && !isBulkPay ? (
            <div className="rounded-xl bg-gradient-to-br from-stone-50 to-white border border-stone-200 px-3 py-3 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-stone-500">Bill total</span>
                <span className="font-semibold tabular-nums">{formatInr(payBill.grandTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Already paid</span>
                <span className="tabular-nums">{formatInr(payBill.amountPaid ?? 0)}</span>
              </div>
              <div className="flex justify-between border-t border-stone-200 pt-1.5">
                <span className="text-stone-500">Balance due</span>
                <span className="font-bold tabular-nums text-emerald-900">{formatInr(payBill.balanceDue)}</span>
              </div>
              {hasCashDiscount ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-2 space-y-1 mt-1">
                  <p className="font-semibold text-amber-950">
                    Early payment {settlement?.discountPercent}% · {settlement?.slabName}
                  </p>
                  <p className="text-amber-800">
                    {settlement?.daysSinceBill ?? 0} day(s) from bill date — save{' '}
                    {formatInr(settlement?.discountAmount ?? 0)} (GST adjusted on tax invoice)
                  </p>
                  <div className="flex justify-between font-semibold text-amber-950 pt-1 border-t border-amber-200/80">
                    <span>Net collect</span>
                    <span className="tabular-nums">{formatInr(settlement?.netCollect ?? 0)}</span>
                  </div>
                  <p className="text-2xs text-amber-900/90 pt-1">
                    Discount posts on partner ledger (Cash discount + credit note) and clears this bill when you collect net.
                  </p>
                </div>
              ) : null}
              {hasLateInterest ? (
                <div className="rounded-lg border border-red-200 bg-red-50/80 px-2.5 py-2 space-y-1 mt-1">
                  <p className="font-semibold text-red-950">
                    Late payment interest @ {settlement?.annualRatePercent}% p.a.
                  </p>
                  <p className="text-red-800">
                    {settlement?.daysSinceBill ?? 0} day(s) from bill date · {settlement?.interestDays ?? 0} day(s) charged
                  </p>
                  <div className="flex justify-between text-red-900">
                    <span>Interest</span>
                    <span className="tabular-nums">+{formatInr(settlement?.interestAmount ?? 0)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-red-950 pt-1 border-t border-red-200/80">
                    <span>Total collect</span>
                    <span className="tabular-nums">{formatInr(settlement?.totalDue ?? 0)}</span>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
          <MfgField
            label={isBulkPay ? 'Total collection (₹)' : 'Collection amount (₹)'}
            hint={isBulkPay ? 'Full balance per invoice' : 'Enter amount — full or partial auto-detected'}
          >
            <MfgInput
              type="number"
              min={0}
              max={payBalance}
              step="0.01"
              value={isBulkPay ? String(payBalance) : payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              disabled={isBulkPay}
              className="text-base font-semibold tabular-nums"
            />
          </MfgField>
          {!isBulkPay ? (
            <div className="flex flex-wrap gap-1.5">
              {hasCashDiscount || hasLateInterest ? (
                <button
                  type="button"
                  onClick={() => setPayAmount(String(netCollectAmount))}
                  className={cn(
                    'rounded-lg border px-2.5 py-1 text-xs font-medium touch-manipulation transition-colors',
                    isFullSettlement
                      ? hasLateInterest
                        ? 'border-red-600 bg-red-50 text-red-950'
                        : 'border-amber-600 bg-amber-50 text-amber-950'
                      : hasLateInterest
                        ? 'border-red-200 text-red-900 hover:bg-red-50'
                        : 'border-amber-200 text-amber-900 hover:bg-amber-50',
                  )}
                >
                  {hasLateInterest ? `With interest ${formatInr(netCollectAmount)}` : `With discount ${formatInr(netCollectAmount)}`}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setPayAmount(String(payBalance))}
                className={cn(
                  'rounded-lg border px-2.5 py-1 text-xs font-medium touch-manipulation transition-colors',
                  isFullSettlement && !hasCashDiscount && !hasLateInterest
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                    : 'border-stone-200 text-stone-600 hover:bg-stone-50',
                )}
              >
                {hasCashDiscount ? 'Without discount' : hasLateInterest ? 'Principal only' : 'Full'} {formatInr(payBalance)}
              </button>
              {payBalance > 1 ? (
                <button
                  type="button"
                  onClick={() => setPayAmount(String(Math.round(payBalance / 2)))}
                  className="rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-50 touch-manipulation"
                >
                  Half
                </button>
              ) : null}
            </div>
          ) : null}
          {!isBulkPay && payAmtNum > 0 ? (
            <div
              className={cn(
                'rounded-lg px-3 py-2 text-xs font-medium',
                payAmtNum > payBalance
                  ? 'bg-red-50 text-red-700'
                  : isFullSettlement
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-amber-50 text-amber-900',
              )}
            >
              {payAmtNum > payBalance
                ? 'Amount exceeds balance due'
                : isFullSettlement
                  ? '✓ Full settlement — GST tax invoice will be issued'
                  : `Partial payment — ${formatInr(afterPay)} will remain open`}
            </div>
          ) : null}
          <MfgField label="Payment mode">
            <MfgSelect value={payMode} onChange={(e) => setPayMode(e.target.value)}>
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="BANK">Bank / NEFT / RTGS</option>
            </MfgSelect>
          </MfgField>
          <MfgField
            label={refRequired ? 'UTR / transaction reference (required)' : 'Reference no. (optional)'}
            hint={refRequired ? 'Bank UPI ref or NEFT UTR — mandatory for audit' : undefined}
          >
            <MfgInput
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
              placeholder={refRequired ? 'e.g. 412345678901' : 'Cheque no. if any'}
            />
          </MfgField>
          <MfgField label="Supporting document">
            {proofUrl ? (
              <p className="text-xs text-emerald-800">
                Attached: {proofName}{' '}
                <button type="button" className="underline" onClick={() => { setProofUrl(''); setProofName(''); }}>
                  Remove
                </button>
              </p>
            ) : (
              <label className="inline-flex cursor-pointer items-center rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm hover:bg-stone-50">
                {uploading ? 'Uploading…' : 'Upload screenshot / PDF'}
                <input type="file" accept=".pdf,image/*" className="hidden" onChange={onProofPick} disabled={uploading} />
              </label>
            )}
          </MfgField>
          <MfgField label="Notes">
            <MfgInput value={payNotes} onChange={(e) => setPayNotes(e.target.value)} placeholder="Collection remarks" />
          </MfgField>
        </div>
      </MfgSheet>
      </div>
    </>
  );
}

function BillPrintBtn({
  id,
  hasGst,
  layouts,
  ewayBillNo,
  ewayBillRequired,
  ewayFeatureOn,
  vehicleNo,
  onEnableEway,
  enableEwayPending,
  onGenerateEway,
  generateEwayPending,
  onIssueGst,
  issueGstPending,
}: {
  id: string;
  hasGst: boolean;
  layouts: { supply: string; gst: string; gate: string };
  ewayBillNo?: string | null;
  ewayBillRequired?: boolean;
  ewayFeatureOn?: boolean;
  vehicleNo?: string | null;
  onEnableEway?: () => void;
  enableEwayPending?: boolean;
  onGenerateEway?: (vehicleNo?: string) => void;
  generateEwayPending?: boolean;
  onIssueGst?: () => void;
  issueGstPending?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [showLayouts, setShowLayouts] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });

  useLayoutEffect(() => {
    if (!open || !btnRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    const menuW = 240;
    const left = Math.min(Math.max(8, r.right - menuW), window.innerWidth - menuW - 8);
    setMenuPos({ top: r.bottom + 6, left });
  }, [open]);

  const openPrint = (type: 'supply' | 'gst' | 'gate', layout: string) => {
    setOpen(false);
    setShowLayouts(false);
    const titles = { supply: 'Supply bill', gst: 'GST tax invoice', gate: 'Gate pass' };
    const previewWin = openPrintPreviewWindow(titles[type]);
    if (!previewWin) {
      toast.error('Allow popups in browser to open print preview');
      return;
    }
    const fetchHtml = () =>
      type === 'supply'
        ? manufacturingApi.printSupplyBill(id, layout)
        : type === 'gst'
          ? manufacturingApi.printGstBill(id, layout)
          : manufacturingApi.printGatePassForBill(id, layout);
    fetchAndShowPrintPreview(previewWin, fetchHtml, titles[type]).then((ok) => {
      if (!ok) toast.error('Could not load print preview');
    });
  };

  const LAYOUT_OPTS = [
    { id: 'A4_PORTRAIT', label: 'A4 portrait' },
    { id: 'A4_LANDSCAPE', label: 'A4 landscape' },
    { id: 'A5_PORTRAIT', label: 'A5 portrait' },
    { id: 'A5_LANDSCAPE', label: 'A5 landscape' },
  ];

  const layoutLabel = (key: string) => key.replace('_', ' ').toLowerCase();

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setShowLayouts(false);
        }}
        className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50"
      >
        <FileText size={13} className="shrink-0 text-stone-500" aria-hidden />
        <span>Print</span>
        <ChevronDown size={12} className={`shrink-0 text-stone-400 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open ? (
        <>
          <button
            type="button"
            className="fixed inset-0 z-[100]"
            aria-label="Close print menu"
            onClick={() => {
              setOpen(false);
              setShowLayouts(false);
            }}
          />
          <div
            className="fixed z-[101] w-60 max-h-[min(70vh,420px)] overflow-y-auto rounded-xl border border-stone-200 bg-white py-1 shadow-xl text-xs"
            style={{ top: menuPos.top, left: menuPos.left }}
          >
            <button
              type="button"
              className="block w-full px-3 py-2 text-left hover:bg-stone-50"
              onClick={() => openPrint('supply', layouts.supply)}
            >
              <span className="font-semibold text-stone-800">Supply bill</span>
              <span className="block text-2xs text-stone-400">Delivery note · {layoutLabel(layouts.supply)}</span>
            </button>
            {hasGst ? (
              <button
                type="button"
                className="block w-full px-3 py-2 text-left hover:bg-stone-50"
                onClick={() => openPrint('gst', layouts.gst)}
              >
                <span className="font-semibold text-stone-800">GST tax invoice</span>
                <span className="block text-2xs text-stone-400">Final invoice · {layoutLabel(layouts.gst)}</span>
              </button>
            ) : null}
            <button
              type="button"
              className="block w-full px-3 py-2 text-left hover:bg-stone-50"
              onClick={() => openPrint('gate', layouts.gate)}
            >
              <span className="font-semibold text-stone-800">Gate pass</span>
              <span className="block text-2xs text-stone-400">Exit QR · {layoutLabel(layouts.gate)}</span>
            </button>
            {ewayBillNo ? (
              <button
                type="button"
                className="block w-full px-3 py-2 text-left hover:bg-violet-50"
                onClick={() => {
                  setOpen(false);
                  const win = openPrintPreviewWindow('E-way bill');
                  if (!win) {
                    toast.error('Allow popups to open print preview');
                    return;
                  }
                  fetchAndShowPrintPreview(
                    win,
                    () => manufacturingApi.ewayBillPrintSupplyBill(id),
                    ewayBillNo,
                  ).then((ok) => {
                    if (!ok) toast.error('Could not load e-way print');
                  });
                }}
              >
                <span className="font-semibold text-violet-900 inline-flex items-center gap-1">
                  <Truck size={12} /> E-way bill
                </span>
                <span className="block text-2xs font-mono text-violet-700">{ewayBillNo}</span>
              </button>
            ) : ewayBillRequired ? (
              ewayFeatureOn ? (
                <button
                  type="button"
                  className="block w-full px-3 py-2 text-left hover:bg-violet-50 disabled:opacity-50"
                  disabled={generateEwayPending}
                  onClick={() => {
                    setOpen(false);
                    let v = (vehicleNo ?? '').trim();
                    if (!v) {
                      v = window.prompt('Vehicle number for e-way bill (e.g. KA05AB1234)')?.trim() ?? '';
                    }
                    if (!v) {
                      toast.error('Vehicle number is required');
                      return;
                    }
                    onGenerateEway?.(v);
                  }}
                >
                  <span className="font-semibold text-violet-900 inline-flex items-center gap-1">
                    <Truck size={12} /> Generate e-way bill
                  </span>
                  <span className="block text-2xs text-violet-600">PeriOne · ≥ ₹50k</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="block w-full px-3 py-2 text-left hover:bg-violet-50 disabled:opacity-50"
                  disabled={enableEwayPending}
                  onClick={() => {
                    setOpen(false);
                    onEnableEway?.();
                  }}
                >
                  <span className="font-semibold text-violet-900">Enable e-way bill</span>
                  <span className="block text-2xs text-violet-600">Turn on PeriOne sandbox first</span>
                </button>
              )
            ) : null}
            {onIssueGst ? (
              <>
                <hr className="my-1 border-stone-100" />
                <button
                  type="button"
                  className="block w-full px-3 py-2 text-left hover:bg-stone-50 disabled:opacity-50"
                  disabled={issueGstPending}
                  onClick={() => {
                    setOpen(false);
                    onIssueGst();
                  }}
                >
                  <span className="font-semibold text-stone-800">Issue tax invoice</span>
                  <span className="block text-2xs text-stone-400">On credit (B2B)</span>
                </button>
              </>
            ) : null}
            <hr className="my-1 border-stone-100" />
            <button
              type="button"
              className="flex w-full items-center justify-between px-3 py-1.5 text-left text-stone-600 hover:bg-stone-50"
              onClick={() => setShowLayouts((v) => !v)}
            >
              More formats
              <ChevronDown size={12} className={showLayouts ? 'rotate-180' : ''} />
            </button>
            {showLayouts ? (
              <div className="border-t border-stone-100 pb-1">
                {(['supply', ...(hasGst ? (['gst'] as const) : []), 'gate'] as const).map((doc) => (
                  <div key={doc} className="px-2 py-1">
                    <p className="px-1 py-0.5 text-2xs font-semibold uppercase text-stone-400">{doc.replace('_', ' ')}</p>
                    {LAYOUT_OPTS.map((o) => (
                      <button
                        key={`${doc}-${o.id}`}
                        type="button"
                        className="block w-full rounded-lg px-2 py-1 text-left hover:bg-stone-50"
                        onClick={() => openPrint(doc, o.id)}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </>
      ) : null}
    </>
  );
}
