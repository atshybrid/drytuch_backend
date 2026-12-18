'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, CheckCheck, Package, Plus, Printer, Search, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { fetchAndShowPrintPreview, openPrintPreviewWindow } from '@/lib/mfg-print-preview';
import { formatInr } from '@/lib/utils';
import {
  MfgBtn,
  MfgCard,
  MfgEmpty,
  MfgInput,
  MfgKpiSkeleton,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgStatusChip,
  MfgTabs,
  MfgResponsiveTable,
} from '@/components/manufacturing/manufacturing-ui';
import { isMfgLegalEntityScopeLocked } from '@/lib/mfg-permissions';

type TransferRow = {
  id: string;
  transferNo: string;
  notes?: string | null;
  status: string;
  documentType: string | null;
  transferDate: string;
  isInterState: boolean;
  grandTotal: number;
  taxableTotal?: number;
  ewayBillRequired?: boolean;
  ewayBillNo?: string | null;
  fromWarehouse: { name: string; code?: string } | null;
  toWarehouse: { name: string; code?: string } | null;
  transitWarehouse?: { name: string; code: string } | null;
  lines: unknown[];
};

const STATUS_TABS = [
  { id: 'all', label: 'All' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'APPROVED', label: 'Approved' },
  { id: 'IN_TRANSIT', label: 'In transit' },
  { id: 'RECEIVED', label: 'Received' },
  { id: 'CANCELLED', label: 'Cancelled' },
];

const DOC_LABEL: Record<string, string> = {
  DELIVERY_CHALLAN: 'Challan',
  STOCK_TRANSFER_INVOICE: 'Tax invoice',
};

export default function StockTransfersPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const statusFromUrl = searchParams.get('status') ?? 'all';
  const [status, setStatus] = useState(statusFromUrl);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [autoDispatch, setAutoDispatch] = useState(false);

  useEffect(() => {
    if (isMfgLegalEntityScopeLocked()) {
      router.replace('/manufacturing/trade/child/stock');
    }
  }, [router]);

  useEffect(() => {
    setStatus(statusFromUrl);
  }, [statusFromUrl]);

  useEffect(() => {
    if (searchParams.get('saved') === '1') {
      router.replace('/manufacturing/stock-transfers?status=DRAFT', { scroll: false });
    }
  }, [searchParams, router]);

  const transfersQ = useQuery({
    queryKey: ['mfg-stock-transfers'],
    queryFn: () => manufacturingApi.stockTransfers(),
  });

  const branchDashQ = useQuery({
    queryKey: ['mfg-branch-dashboard'],
    queryFn: manufacturingApi.retailBranchDashboard,
  });
  const pendingStockRequests = branchDashQ.data?.summary?.pendingStockRequests ?? 0;

  const allTransfers = ((transfersQ.data?.transfers ?? []) as TransferRow[]).filter(
    (t) => !/IC-PO plant delivery/i.test(t.notes ?? ''),
  );

  const stats = useMemo(() => ({
    total: allTransfers.length,
    draft: allTransfers.filter((t) => t.status === 'DRAFT').length,
    inTransit: allTransfers.filter((t) => t.status === 'IN_TRANSIT').length,
    received: allTransfers.filter((t) => t.status === 'RECEIVED').length,
    value: allTransfers.reduce((sum, t) => sum + Number(t.grandTotal ?? 0), 0),
  }), [allTransfers]);

  const transfers = useMemo(() => {
    let rows = allTransfers;
    if (status !== 'all') {
      rows = rows.filter((t) => t.status === status);
    }
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((t) => {
      const hay = [
        t.transferNo,
        t.fromWarehouse?.name,
        t.fromWarehouse?.code,
        t.toWarehouse?.name,
        t.toWarehouse?.code,
        t.transitWarehouse?.name,
        t.documentType ? DOC_LABEL[t.documentType] ?? t.documentType : '',
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [allTransfers, status, search]);

  const onTabChange = (next: string) => {
    setStatus(next);
    const params = new URLSearchParams();
    if (next !== 'all') params.set('status', next);
    const suffix = params.toString() ? `?${params.toString()}` : '';
    router.replace(`/manufacturing/stock-transfers${suffix}`, { scroll: false });
  };

  const openPrint = (t: TransferRow) => {
    const win = openPrintPreviewWindow(`Print — ${t.transferNo}`);
    if (!win) return toast.error('Allow pop-ups to print');
    fetchAndShowPrintPreview(win, () => manufacturingApi.printStockTransfer(t.id), t.transferNo);
  };

  const openTransfer = (id: string) => {
    router.push(`/manufacturing/stock-transfers/${id}`);
  };

  const draftTransfers = useMemo(
    () => allTransfers.filter((t) => t.status === 'DRAFT'),
    [allTransfers],
  );

  const bulkApproveM = useMutation({
    mutationFn: (opts: { ids?: string[]; reorderDraftsOnly?: boolean; autoDispatch?: boolean }) =>
      manufacturingApi.bulkApproveStockTransfers(opts),
    onSuccess: (data) => {
      const count = data.approved?.length ?? 0;
      toast.success(data.message ?? `Approved ${count} transfer(s)`);
      if (data.failed?.length) {
        toast.message(`${data.failed.length} transfer(s) could not be approved`);
      }
      if (data.dispatchFailed?.length) {
        toast.message(`${data.dispatchFailed.length} could not dispatch (e-way bill may be required)`);
      }
      setSelected(new Set());
      qc.invalidateQueries({ queryKey: ['mfg-stock-transfers'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Bulk approve failed'),
  });

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllDrafts = () => {
    const draftIds = transfers.filter((t) => t.status === 'DRAFT').map((t) => t.id);
    if (draftIds.every((id) => selected.has(id))) {
      setSelected(new Set());
    } else {
      setSelected(new Set(draftIds));
    }
  };

  if (transfersQ.isLoading) return <MfgLoadingPanel label="Loading stock transfers…" />;

  return (
    <div className="space-y-5 pb-8">
      <MfgPageHeader
        eyebrow="Inventory"
        title="Stock transfers"
        subtitle="Factory → same-GST retail branches only · not for child company (use Bill to child + gate)"
        action={
          <Link href="/manufacturing/stock-transfers/new">
            <MfgBtn>
              <Plus size={16} className="mr-1.5" />
              New stock transfer
            </MfgBtn>
          </Link>
        }
      />

      {pendingStockRequests > 0 && (
        <MfgCard padding="sm" className="border-emerald-300 bg-emerald-50/60">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold text-emerald-900 flex items-center gap-2">
              <Package size={16} />
              {pendingStockRequests} outlet request(s) open
            </p>
            <Link href="/manufacturing/trade/internal-orders">
              <MfgBtn size="sm" variant="secondary">
                Child orders (plant) <ArrowRight size={14} className="ml-1" />
              </MfgBtn>
            </Link>
          </div>
          <p className="text-xs text-emerald-800/80 mt-1">
            Child brand outlets: child admin approves on trade desk → <strong>Outlet requests</strong>. Cross-GST
            factory fulfilment: <strong>Bill to child company</strong> + gate — not this stock transfer screen.
          </p>
        </MfgCard>
      )}

      {transfersQ.isFetching ? (
        <MfgKpiSkeleton />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MfgCard padding="sm" className="space-y-1">
            <p className="text-2xs font-semibold uppercase tracking-wide text-stone-500">Total transfers</p>
            <p className="text-2xl font-bold text-stone-900 tabular-nums">{stats.total}</p>
            <p className="text-xs text-stone-500">{formatInr(stats.value)} book value</p>
          </MfgCard>
          <MfgCard padding="sm" className="space-y-1">
            <p className="text-2xs font-semibold uppercase tracking-wide text-amber-700">Drafts</p>
            <p className="text-2xl font-bold text-amber-900 tabular-nums">{stats.draft}</p>
            <button
              type="button"
              className="text-xs text-amber-800 hover:underline"
              onClick={() => onTabChange('DRAFT')}
            >
              View drafts
            </button>
          </MfgCard>
          <MfgCard padding="sm" className="space-y-1">
            <p className="text-2xs font-semibold uppercase tracking-wide text-sky-700">In transit</p>
            <p className="text-2xl font-bold text-sky-900 tabular-nums">{stats.inTransit}</p>
            <p className="text-xs text-stone-500 flex items-center gap-1">
              <Truck size={12} /> Dispatch → receive
            </p>
          </MfgCard>
          <MfgCard padding="sm" className="space-y-1">
            <p className="text-2xs font-semibold uppercase tracking-wide text-emerald-700">Received</p>
            <p className="text-2xl font-bold text-emerald-900 tabular-nums">{stats.received}</p>
            <p className="text-xs text-stone-500">Completed transfers</p>
          </MfgCard>
        </div>
      )}

      {status === 'DRAFT' && draftTransfers.length > 0 && (
        <MfgCard padding="sm" className="flex flex-wrap items-center gap-3 border-amber-200 bg-amber-50/50">
          <p className="text-sm font-medium text-amber-900">
            {selected.size ? `${selected.size} selected` : `${draftTransfers.length} draft(s)`}
          </p>
          <MfgBtn
            size="sm"
            variant="secondary"
            onClick={toggleAllDrafts}
          >
            {transfers.filter((t) => t.status === 'DRAFT').every((t) => selected.has(t.id))
              ? 'Clear selection'
              : 'Select all drafts'}
          </MfgBtn>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={autoDispatch}
              onChange={(e) => setAutoDispatch(e.target.checked)}
            />
            Dispatch after approve
          </label>
          <MfgBtn
            size="sm"
            disabled={bulkApproveM.isPending || !selected.size}
            onClick={() => bulkApproveM.mutate({ ids: [...selected], autoDispatch })}
          >
            <CheckCheck size={14} className="mr-1" /> Approve selected
          </MfgBtn>
          <MfgBtn
            size="sm"
            variant="secondary"
            disabled={bulkApproveM.isPending}
            onClick={() => bulkApproveM.mutate({ reorderDraftsOnly: true, autoDispatch })}
          >
            Approve all reorder drafts
          </MfgBtn>
        </MfgCard>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <MfgTabs tabs={STATUS_TABS} active={status} onChange={onTabChange} />
        <div className="relative w-full sm:max-w-xs">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <MfgInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search transfer no, warehouse…"
            className="pl-9 text-sm"
          />
        </div>
      </div>

      {!transfers.length ? (
        <MfgEmpty
          title={allTransfers.length ? 'No matching transfers' : 'No stock transfers yet'}
          description={
            allTransfers.length
              ? 'Try a different filter or search term'
              : 'Create your first inter-warehouse transfer for finished goods'
          }
          action={
            !allTransfers.length ? (
              <Link href="/manufacturing/stock-transfers/new">
                <MfgBtn>
                  <Plus size={16} className="mr-1.5" />
                  New stock transfer
                </MfgBtn>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <MfgResponsiveTable>
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                {status === 'DRAFT' ? <th className="px-4 py-3 w-10" /> : null}
                <th className="px-4 py-3">Transfer #</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Route</th>
                <th className="px-4 py-3">Document</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {transfers.map((t) => (
                <tr
                  key={t.id}
                  className="border-b border-stone-100 hover:bg-emerald-50/30 cursor-pointer"
                  onClick={() => openTransfer(t.id)}
                >
                  {status === 'DRAFT' ? (
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selected.has(t.id)}
                        onChange={() => toggleSelect(t.id)}
                        aria-label={`Select ${t.transferNo}`}
                      />
                    </td>
                  ) : null}
                  <td className="px-4 py-3">
                    <p className="font-mono font-semibold text-emerald-900">{t.transferNo}</p>
                    <p className="text-2xs text-stone-500">{t.lines.length} line(s)</p>
                  </td>
                  <td className="px-4 py-3 text-stone-700 whitespace-nowrap">
                    {String(t.transferDate).slice(0, 10)}
                  </td>
                  <td className="px-4 py-3 text-stone-700">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-medium">{t.fromWarehouse?.name ?? '—'}</span>
                      <ArrowRight size={14} className="text-stone-400 shrink-0" />
                      <span className="font-medium">{t.toWarehouse?.name ?? '—'}</span>
                    </div>
                    {t.transitWarehouse ? (
                      <p className="text-2xs text-stone-500 mt-0.5">via {t.transitWarehouse.name}</p>
                    ) : null}
                    {t.isInterState ? (
                      <p className="text-2xs text-sky-700 mt-0.5">Inter-state</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <p>{t.documentType ? DOC_LABEL[t.documentType] ?? t.documentType : '—'}</p>
                    {t.ewayBillRequired && !t.ewayBillNo && t.status !== 'RECEIVED' && t.status !== 'CANCELLED' ? (
                      <span className="inline-flex items-center gap-0.5 text-2xs text-amber-700 mt-0.5">
                        <AlertTriangle size={10} /> E-way pending
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right font-medium tabular-nums">
                    {formatInr(t.grandTotal)}
                  </td>
                  <td className="px-4 py-3">
                    <MfgStatusChip status={t.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                      <Link href={`/manufacturing/stock-transfers/${t.id}`}>
                        <MfgBtn size="sm" variant="secondary">
                          {t.status === 'DRAFT' ? 'Edit' : 'Open'}
                        </MfgBtn>
                      </Link>
                      <MfgBtn size="sm" variant="ghost" onClick={() => openPrint(t)} aria-label="Print">
                        <Printer size={14} />
                      </MfgBtn>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </MfgResponsiveTable>
      )}
    </div>
  );
}
