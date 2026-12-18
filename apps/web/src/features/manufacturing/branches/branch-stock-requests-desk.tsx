'use client';

import { effectiveBranchStockDispatchedQty } from './branch-stock-request-qty';
import {
  BranchStockFulfillmentTable,
  BranchStockRequestQtyStrip,
  CHILD_BSR_STATUS_TABS,
  ChildOutletRequestGuide,
  ChildFactoryOrderPanel,
} from './branch-stock-child-request-ui';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Plus,
  Printer,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  formatOutletLotLabel,
  type OutletLotOption,
} from '@/features/manufacturing/outlet-lot-options';
import { cleanFgProductDisplayName } from '@/features/manufacturing/sale-product-label';
import { fetchAndShowPrintPreview, openPrintPreviewWindow } from '@/lib/mfg-print-preview';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import {
  MfgBtn,
  MfgCard,
  MfgLoadingPanel,
  MfgField,
  MfgInput,
  MfgPageHeader,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';
import {
  getMfgLegalEntityId,
  isMfgLegalEntityScopeLocked,
} from '@/lib/mfg-permissions';
import { useTradeDepotDesk } from '@/features/manufacturing/trade-depot/use-trade-depot-desk';
import { MfgIntercompanyFlowStrip } from '@/features/manufacturing/intercompany/mfg-intercompany-flow-ui';

type RequestLine = {
  variantId: string;
  productName?: string;
  variantName?: string;
  quantity: number;
  availableStock?: number;
  factoryWarehouseName?: string;
  suggestedUnitCost?: number;
  factoryLots?: OutletLotOption[];
};

type LotAllocRow = {
  key: string;
  productionBatchId: string;
  quantity: number;
};

type RequestLogistics = {
  showLogistics: boolean;
  fleetVehicleId: string;
  vehicleNo: string;
  driverName: string;
  driverMobile: string;
};

function defaultLotRows(asked: number, lots: OutletLotOption[], maxTotal: number): LotAllocRow[] {
  let remaining = Math.min(Math.max(asked, 0), Math.max(maxTotal, 0));
  if (!lots.length) {
    return [{ key: '0', productionBatchId: '', quantity: remaining }];
  }
  const rows: LotAllocRow[] = [];
  for (const lot of lots) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, lot.quantityRemaining);
    if (take <= 0) continue;
    rows.push({
      key: `${lot.productionBatchId}-${rows.length}`,
      productionBatchId: lot.productionBatchId,
      quantity: take,
    });
    remaining -= take;
  }
  if (!rows.length) {
    rows.push({
      key: lots[0].productionBatchId,
      productionBatchId: lots[0].productionBatchId,
      quantity: 0,
    });
  }
  return rows;
}

function requestLineTitle(productName?: string | null, variantName?: string | null) {
  const base = cleanFgProductDisplayName(productName ?? 'Product', undefined);
  const v = variantName?.trim();
  return v ? `${base} · ${v}` : base;
}

function sumLotRows(rows: LotAllocRow[]) {
  return rows.reduce((s, r) => s + Math.max(Number(r.quantity) || 0, 0), 0);
}

type LinkedInterCompanyPo = {
  id: string;
  poNo: string;
  status: string;
  buyerLegalEntityId?: string | null;
  warehouseId?: string;
};

type DamageClaim = {
  requestId: string;
  requestNo: string;
  branchId: string;
  branchCode?: string;
  branchName?: string;
  receivedAt?: string | null;
  damageSettlement: {
    status?: string;
    totalCharge?: number;
    items?: Array<{ productName?: string; variantName?: string; damageQty?: number }>;
  };
};

export type BranchStockRequestsDeskVariant = 'factory-hq' | 'child-depot';

export function BranchStockRequestsDesk({ variant }: { variant: BranchStockRequestsDeskVariant }) {
  const isChildDepot = variant === 'child-depot';
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const [pageMode, setPageMode] = useState<'requests' | 'damages'>('requests');
  const [status, setStatus] = useState(() => searchParams.get('status')?.toUpperCase() ?? 'PENDING');
  const [damageStatus, setDamageStatus] = useState('PENDING');
  const [damageChargeDraft, setDamageChargeDraft] = useState<
    Record<string, { amount: string; employeeId: string }>
  >({});
  const [lotRows, setLotRows] = useState<Record<string, Record<string, LotAllocRow[]>>>({});
  const [dispatchUnitCost, setDispatchUnitCost] = useState<Record<string, Record<string, number>>>({});
  const [skippedLines, setSkippedLines] = useState<Record<string, Set<string>>>({});
  const [logistics, setLogistics] = useState<Record<string, RequestLogistics>>({});
  const { desk, loading: deskLoading } = useTradeDepotDesk();
  const scopeLocked = isMfgLegalEntityScopeLocked();
  const scopedEntityId = getMfgLegalEntityId();
  const [legalEntityId, setLegalEntityId] = useState(
    () => scopedEntityId ?? searchParams.get('legalEntityId') ?? '',
  );
  const effectiveEntityId = scopeLocked ? scopedEntityId : legalEntityId || undefined;

  const entitiesQ = useQuery({
    queryKey: ['mfg-org-entities'],
    queryFn: manufacturingApi.orgLegalEntities,
    enabled: !isChildDepot,
  });
  const legalEntities = (entitiesQ.data?.legalEntities ?? []) as Array<{
    id: string;
    legalName: string;
    isPrimary?: boolean;
  }>;

  const listQueryKey = isChildDepot
    ? ['mfg-child-desk-branch-req', status]
    : ['mfg-branch-stock-requests-hq', status, effectiveEntityId ?? 'all'];

  const q = useQuery({
    queryKey: listQueryKey,
    queryFn: () =>
      isChildDepot
        ? manufacturingApi.tradeDepotDeskBranchStockRequests(status)
        : manufacturingApi.listBranchStockRequests({ status }),
    enabled: !isChildDepot || Boolean(desk),
  });

  const fleetQ = useQuery({
    queryKey: ['mfg-fleet-vehicles-hq-dispatch'],
    queryFn: () => manufacturingApi.fleetListVehicles(),
    enabled: pageMode === 'requests' && status === 'PENDING',
  });
  const fleetVehicles =
    (fleetQ.data as { vehicles?: Array<{ id: string; registrationNo: string; nickname?: string | null }> })
      ?.vehicles ?? [];

  const requests = (q.data?.requests ?? []) as Array<Record<string, unknown>>;

  const damagesQ = useQuery({
    queryKey: ['mfg-branch-stock-damages', damageStatus],
    queryFn: () => manufacturingApi.listBranchStockDamages({ status: damageStatus }),
    enabled: !isChildDepot && pageMode === 'damages',
  });
  const damageClaims = (damagesQ.data?.claims ?? []) as DamageClaim[];

  const approveDamageM = useMutation({
    mutationFn: ({
      requestId,
      body,
    }: {
      requestId: string;
      body: {
        action: 'WAIVE' | 'CHARGE_BRANCH' | 'CHARGE_EMPLOYEE';
        chargeAmount?: number;
        employeeId?: string;
        notes?: string;
      };
    }) => manufacturingApi.approveBranchStockDamageSettlement(requestId, body),
    onSuccess: () => {
      toast.success('Damage settlement updated');
      qc.invalidateQueries({ queryKey: ['mfg-branch-stock-damages'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Approval failed'),
  });

  useEffect(() => {
    if (status !== 'PENDING') return;
    const lotNext: Record<string, Record<string, LotAllocRow[]>> = {};
    const costNext: Record<string, Record<string, number>> = {};
    for (const r of requests) {
      const id = String(r.id);
      const lines = (r.lines as RequestLine[]) ?? [];
      lotNext[id] = {};
      costNext[id] = {};
      for (const l of lines) {
        const asked = Number(l.quantity);
        const avail = Number(l.availableStock ?? 0);
        const lots = l.factoryLots ?? [];
        const cap = isChildDepot ? asked : avail;
        lotNext[id][l.variantId] = defaultLotRows(asked, lots, cap);
        if (l.suggestedUnitCost != null && l.suggestedUnitCost > 0) {
          costNext[id][l.variantId] = l.suggestedUnitCost;
        }
      }
    }
    setLotRows(lotNext);
    setDispatchUnitCost(costNext);
    setSkippedLines({});
  }, [requests, status]);

  const openTransferPrint = (transferId: string, transferNo: string) => {
    const win = openPrintPreviewWindow(`Transfer invoice — ${transferNo}`);
    if (!win) {
      toast.error('Allow pop-ups to print or save PDF');
      return;
    }
    fetchAndShowPrintPreview(
      win,
      () => manufacturingApi.printStockTransfer(transferId),
      transferNo,
    );
  };

  const approveM = useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: string;
      body: Parameters<typeof manufacturingApi.approveBranchStockRequest>[1];
    }) =>
      isChildDepot
        ? manufacturingApi.tradeDepotDeskApproveBranchRequest(id, { ...(body ?? {}), autoDispatch: true })
        : manufacturingApi.approveBranchStockRequest(id, { ...body, autoDispatch: true }),
    onSuccess: (data) => {
      const ic = (data as { interCompanyPurchaseOrder?: { poNo?: string } })?.interCompanyPurchaseOrder;
      if (ic?.poNo) {
        toast.success(
          `Approved — factory order ${ic.poNo}. When the plant completes internal sale + gate, confirm inward under Factory purchases.`,
        );
      } else {
        const idempotent = (data as { message?: string })?.message;
        if (idempotent?.includes('not duplicated')) {
          toast.message(idempotent);
        } else {
          const extra = (data as { transfers?: Array<{ transferNo?: string }> })?.transfers;
          if (extra && extra.length > 1) {
            toast.success(
              `Approved — ${extra.length} transfers (${extra.map((t) => t.transferNo).join(', ')})`,
            );
          } else {
            toast.success('Approved & dispatched to branch');
          }
        }
      }
      qc.invalidateQueries({ queryKey: isChildDepot ? ['mfg-child-desk-branch-req'] : ['mfg-branch-stock-requests-hq'] });
      if (isChildDepot) {
        qc.invalidateQueries({ queryKey: ['mfg-trade-depot-desk'] });
      }
      qc.invalidateQueries({ queryKey: ['mfg-branch-dashboard'] });
      qc.invalidateQueries({ queryKey: ['mfg-stock-transfers'] });
      const transfer = (data as { transfer?: { id?: string; transferNo?: string } | null })?.transfer;
      if (transfer?.id) {
        openTransferPrint(transfer.id, transfer.transferNo ?? 'Transfer');
      }
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Approve failed'),
  });

  const rejectM = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      isChildDepot
        ? manufacturingApi.tradeDepotDeskRejectBranchRequest(id, reason)
        : manufacturingApi.rejectBranchStockRequest(id, reason),
    onSuccess: () => {
      toast.success('Request rejected');
      qc.invalidateQueries({ queryKey: isChildDepot ? ['mfg-child-desk-branch-req'] : ['mfg-branch-stock-requests-hq'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Reject failed'),
  });

  const dispatchFromDepotM = useMutation({
    mutationFn: (id: string) => manufacturingApi.tradeDepotDeskDispatchBranchFromDepot(id),
    onSuccess: (data) => {
      toast.success(
        (data as { message?: string })?.message ?? 'Direct dispatch from depot — outlet in transit',
      );
      qc.invalidateQueries({ queryKey: ['mfg-child-desk-branch-req'] });
      qc.invalidateQueries({ queryKey: ['mfg-trade-depot-desk'] });
      qc.invalidateQueries({ queryKey: ['mfg-stock-transfers'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Dispatch failed'),
  });

  if (isChildDepot && deskLoading && !desk) return <MfgLoadingPanel label="Loading depot desk…" />;
  if (pageMode === 'requests' && q.isLoading) return <MfgLoadingPanel label="Loading requests…" />;
  if (pageMode === 'damages' && damagesQ.isLoading) return <MfgLoadingPanel label="Loading damage claims…" />;

  const stockAvailLabel = isChildDepot ? 'Depot stock' : 'Plant stock';

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center gap-3">
        {!isChildDepot ? (
          <Link href="/manufacturing/branches" className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
            <ArrowLeft size={18} />
          </Link>
        ) : null}
        <MfgPageHeader
          title={isChildDepot ? 'Outlet stock requests' : 'Branch stock requests'}
          subtitle={
            isChildDepot
              ? 'Approve → depot send or factory order → shop receive on mobile.'
              : 'Depot → outlet dispatch · cross-GST orders become factory POs (bill + gate at plant)'
          }
        />
        {isChildDepot ? (
          <Link
            href="/manufacturing/trade/child/purchases"
            className="ml-auto text-sm font-semibold text-emerald-800 underline shrink-0"
          >
            Factory purchases
          </Link>
        ) : null}
      </div>

      {isChildDepot ? (
        <>
          <MfgIntercompanyFlowStrip variant="child-outlet" compact className="border-emerald-100" />
          <ChildOutletRequestGuide />
        </>
      ) : null}

      {!isChildDepot ? (
        <p className="text-sm text-stone-600 max-w-2xl">
          Manufacturing (primary GST) outlets only. Child company branch requests are approved and transferred from{' '}
          <Link href="/manufacturing/trade/child/branches" className="font-semibold text-emerald-800 underline">
            Trade → Child company → Branch requests
          </Link>
          — factory cannot stock-transfer to another GST company.
        </p>
      ) : null}

      {!isChildDepot && scopeLocked && scopedEntityId ? (
        <p className="text-sm text-stone-600">
          Showing requests for branches under{' '}
          <span className="font-medium">
            {legalEntities.find((e) => e.id === scopedEntityId)?.legalName ?? 'your company'}
          </span>{' '}
          only.
        </p>
      ) : null}

      {!isChildDepot ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setPageMode('requests')}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${
              pageMode === 'requests' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700'
            }`}
          >
            Stock requests
          </button>
          <button
            type="button"
            onClick={() => setPageMode('damages')}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${
              pageMode === 'damages' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700'
            }`}
          >
            Damage claims
          </button>
        </div>
      ) : null}

      {pageMode === 'damages' ? (
        <>
          <div className="flex flex-wrap gap-2">
            {['PENDING', 'WAIVED', 'CHARGED_BRANCH', 'CHARGED_EMPLOYEE'].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setDamageStatus(s)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium ${
                  damageStatus === s ? 'bg-rose-800 text-white' : 'bg-stone-100 text-stone-700'
                }`}
              >
                {s.replace('_', ' ')}
              </button>
            ))}
          </div>
          <div className="space-y-3">
            {!damageClaims.length ? (
              <MfgCard className="p-6 text-sm text-stone-500">No {damageStatus.toLowerCase()} damage claims.</MfgCard>
            ) : (
              damageClaims.map((c) => {
                const est = Number(c.damageSettlement?.totalCharge ?? 0);
                const items = c.damageSettlement?.items ?? [];
                const pending = c.damageSettlement?.status === 'PENDING';
                return (
                  <MfgCard key={c.requestId} className="p-4 space-y-3">
                    <div>
                      <p className="font-semibold text-stone-900">{c.requestNo}</p>
                      <p className="text-sm text-stone-600">
                        {c.branchName} · {c.branchCode}
                      </p>
                      {c.receivedAt ? (
                        <p className="text-xs text-stone-500">
                          Received {new Date(c.receivedAt).toLocaleString('en-IN')}
                        </p>
                      ) : null}
                    </div>
                    <ul className="text-sm text-stone-700 space-y-0.5">
                      {items.map((l, i) => (
                        <li key={i}>
                          {l.productName}
                          {l.variantName ? ` (${l.variantName})` : ''} — damaged {Number(l.damageQty ?? 0)}
                        </li>
                      ))}
                    </ul>
                    <p className="text-sm font-medium text-stone-800">
                      Suggested charge (from stock value): ₹{est.toLocaleString('en-IN')}
                    </p>
                    {pending ? (
                      <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50/80 p-3">
                        <MfgField label="Charge amount (₹) — edit if needed">
                          <MfgInput
                            type="number"
                            min={0}
                            step={0.01}
                            placeholder={String(est || 0)}
                            value={damageChargeDraft[c.requestId]?.amount ?? String(est || '')}
                            onChange={(e) =>
                              setDamageChargeDraft((prev) => ({
                                ...prev,
                                [c.requestId]: {
                                  amount: e.target.value,
                                  employeeId: prev[c.requestId]?.employeeId ?? '',
                                },
                              }))
                            }
                          />
                        </MfgField>
                        <MfgField label="Employee ID (only for charge employee)">
                          <MfgInput
                            placeholder="Paste employee UUID from HRM"
                            value={damageChargeDraft[c.requestId]?.employeeId ?? ''}
                            onChange={(e) =>
                              setDamageChargeDraft((prev) => ({
                                ...prev,
                                [c.requestId]: {
                                  amount: prev[c.requestId]?.amount ?? String(est || ''),
                                  employeeId: e.target.value,
                                },
                              }))
                            }
                          />
                        </MfgField>
                        <div className="flex flex-wrap gap-2">
                          <MfgBtn
                            size="sm"
                            onClick={() => approveDamageM.mutate({ requestId: c.requestId, body: { action: 'WAIVE' } })}
                            disabled={approveDamageM.isPending}
                          >
                            Waive (no charge)
                          </MfgBtn>
                          <MfgBtn
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              const amt = Number(damageChargeDraft[c.requestId]?.amount ?? est);
                              if (!amt || amt <= 0) {
                                toast.error('Enter a valid charge amount above');
                                return;
                              }
                              approveDamageM.mutate({
                                requestId: c.requestId,
                                body: { action: 'CHARGE_BRANCH', chargeAmount: amt },
                              });
                            }}
                            disabled={approveDamageM.isPending}
                          >
                            Charge branch pool
                          </MfgBtn>
                          <MfgBtn
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              const employeeId = damageChargeDraft[c.requestId]?.employeeId?.trim();
                              if (!employeeId) {
                                toast.error('Enter employee ID for payroll deduction');
                                return;
                              }
                              const amt = Number(damageChargeDraft[c.requestId]?.amount ?? est);
                              if (!amt || amt <= 0) {
                                toast.error('Enter a valid charge amount above');
                                return;
                              }
                              approveDamageM.mutate({
                                requestId: c.requestId,
                                body: {
                                  action: 'CHARGE_EMPLOYEE',
                                  employeeId,
                                  chargeAmount: amt,
                                },
                              });
                            }}
                            disabled={approveDamageM.isPending}
                          >
                            Charge employee
                          </MfgBtn>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-stone-500">Status: {c.damageSettlement?.status}</p>
                    )}
                  </MfgCard>
                );
              })
            )}
          </div>
        </>
      ) : null}

      {pageMode === 'requests' ? (
      <>
      <div className="flex flex-wrap gap-2">
        {(isChildDepot ? CHILD_BSR_STATUS_TABS : ['PENDING', 'APPROVED', 'DISPATCHED', 'RECEIVED', 'REJECTED'].map((s) => ({ value: s, label: s, hint: '' }))).map((tab) => {
          const s = tab.value;
          const active = status === s;
          return (
            <button
              key={s}
              type="button"
              title={tab.hint || undefined}
              onClick={() => setStatus(s)}
              className={`rounded-full px-4 py-2 text-sm font-semibold ${
                active ? 'bg-emerald-800 text-white shadow-sm' : 'bg-stone-100 text-stone-700 hover:bg-stone-200/80'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {isChildDepot ? (
        <p className="text-xs text-stone-500 -mt-2">
          {CHILD_BSR_STATUS_TABS.find((t) => t.value === status)?.hint ?? ''}
        </p>
      ) : null}

      <div className="space-y-3">
        {!requests.length ? (
          <MfgCard className="p-6 text-sm text-stone-500">No {status.toLowerCase()} requests.</MfgCard>
        ) : (
          requests.map((r) => {
            const id = String(r.id);
            const lines = (r.lines as RequestLine[]) ?? [];
            const dispatchLines = (r.dispatchLines as Array<Record<string, unknown>>) ?? [];
            const receipt = r.receiveReceipt as { lines?: Array<Record<string, unknown>> } | null;
            const lineLotMap = lotRows[id] ?? {};
            const costMap = dispatchUnitCost[id] ?? {};
            const log = logistics[id] ?? {
              showLogistics: false,
              fleetVehicleId: '',
              vehicleNo: '',
              driverName: '',
              driverMobile: '',
            };
            const stockTransferId = r.stockTransferId ? String(r.stockTransferId) : '';
            const stockTransferNo = r.stockTransferNo ? String(r.stockTransferNo) : '';
            const linkedIcPo = (r.linkedInterCompanyPo as LinkedInterCompanyPo | null) ?? null;
            const showFactoryPoWait =
              isChildDepot &&
              linkedIcPo &&
              (linkedIcPo.status === 'APPROVED' || linkedIcPo.status === 'PARTIAL');
            const qtySummary = r.qtySummary as {
              requestedTotal?: number;
              shippedToBranchTotal?: number;
              receivedGoodTotal?: number;
              pendingToBranch?: number;
              factoryPendingTotal?: number;
              isPartiallyReceived?: boolean;
            } | null;
            const receiveReceipt = r.receiveReceipt as { partialFulfillment?: boolean } | null;
            const partialReceive = Boolean(receiveReceipt?.partialFulfillment || qtySummary?.isPartiallyReceived);
            const pendingToBranch = Number(qtySummary?.pendingToBranch ?? 0);
            const factoryPending = Number(qtySummary?.factoryPendingTotal ?? 0);
            const depotLegQty = Math.max(0, pendingToBranch - factoryPending);
            const showDepotDispatchBtn =
              isChildDepot && status === 'APPROVED' && !stockTransferId && depotLegQty > 0;

            return (
              <MfgCard key={id} className="p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-stone-900">{String(r.requestNo)}</p>
                    <p className="text-sm text-stone-600">
                      {String(r.branchName)} · {String(r.branchCode)}
                    </p>
                    <p className="text-xs text-stone-500">{new Date(String(r.createdAt)).toLocaleString('en-IN')}</p>
                    {stockTransferNo ? (
                      <p className="text-xs text-stone-500 mt-0.5">
                        Transfer: {stockTransferNo} ({String(r.stockTransferStatus ?? '—')})
                      </p>
                    ) : null}
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                      String(r.status) === 'DISPATCHED'
                        ? 'bg-sky-100 text-sky-900'
                        : String(r.status) === 'RECEIVED'
                          ? 'bg-emerald-100 text-emerald-900'
                          : String(r.status) === 'APPROVED'
                            ? 'bg-amber-100 text-amber-950'
                            : 'bg-stone-100 text-stone-700'
                    }`}
                  >
                    {isChildDepot
                      ? CHILD_BSR_STATUS_TABS.find((t) => t.value === String(r.status))?.label ?? String(r.status)
                      : String(r.status)}
                  </span>
                </div>

                {isChildDepot ? (
                  <BranchStockRequestQtyStrip qtySummary={qtySummary} partial={partialReceive} />
                ) : null}

                {status === 'PENDING' && lines.length > 0 ? (
                  <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
                    <table className="w-full min-w-[520px] text-sm">
                      <thead>
                        <tr className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
                          <th className="px-3 py-2.5 font-semibold">Requested item</th>
                          <th className="px-3 py-2.5 font-semibold text-right w-28">Asked qty</th>
                          <th className="px-3 py-2.5 font-semibold text-right w-28">
                            {isChildDepot ? 'Depot stock' : stockAvailLabel}
                          </th>
                          {isChildDepot ? (
                            <th className="px-3 py-2.5 font-semibold text-right w-32">Send now</th>
                          ) : null}
                        </tr>
                      </thead>
                      <tbody>
                        {lines.map((l) => (
                          <tr key={`sum-${l.variantId}`} className="border-t border-stone-100">
                            <td className="px-3 py-2.5 text-stone-900">
                              <p className="font-medium">{requestLineTitle(l.productName, l.variantName)}</p>
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold tabular-nums text-stone-900">
                              {l.quantity}
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-stone-600">
                              {Number(l.availableStock ?? 0)}
                              {l.factoryWarehouseName ? (
                                <span className="block text-2xs font-normal text-stone-400">
                                  {l.factoryWarehouseName}
                                </span>
                              ) : null}
                            </td>
                            {isChildDepot ? (
                              <td className="px-3 py-2.5 text-right font-bold tabular-nums text-emerald-900">
                                {Math.min(Number(l.quantity) || 0, Number(l.availableStock ?? 0))}
                                {Number(l.availableStock ?? 0) < Number(l.quantity) ? (
                                  <span className="block text-2xs font-normal text-amber-700">
                                    +{Number(l.quantity) - Number(l.availableStock ?? 0)} factory order
                                  </span>
                                ) : null}
                              </td>
                            ) : null}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}

                {isChildDepot && status === 'PENDING' && lines.length > 0 ? (
                  <p className="text-xs text-stone-600 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2">
                    Approve sends <strong>up to depot stock</strong> to the outlet now. Any shortfall is raised as a{' '}
                    <strong>factory order</strong> (stock lands in depot first). No lot picking required.
                  </p>
                ) : null}

                {status === 'PENDING' && !isChildDepot ? (
                  <ul className="text-sm space-y-3">
                    {lines.map((l) => {
                      const skipped = skippedLines[id]?.has(l.variantId);
                      const avail = Number(l.availableStock ?? 0);
                      const stockAt = l.factoryWarehouseName?.trim();
                      const lots = l.factoryLots ?? [];
                      const rows = lineLotMap[l.variantId] ?? [];
                      const dispatchTotal = sumLotRows(rows);
                      if (skipped) return null;
                      return (
                        <li
                          key={l.variantId}
                          className="rounded-xl border border-stone-200 bg-stone-50/60 px-3 py-3 space-y-2"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-medium text-stone-900">
                                {requestLineTitle(l.productName, l.variantName)}
                              </p>
                              <p className="text-xs text-stone-500 mt-0.5">
                                Branch asked <span className="font-semibold text-stone-800">{l.quantity}</span>
                                <span className="mx-1">·</span>
                                <span className={avail <= 0 ? 'text-rose-600 font-medium' : 'text-emerald-700'}>
                                  {stockAvailLabel} {avail}
                                  {stockAt && avail > 0 ? ` (${stockAt})` : ''}
                                </span>
                                {Number(l.quantity) > avail ? (
                                  <span className="ml-1 text-amber-800 font-medium">
                                    · Low stock (asked {l.quantity}, max dispatch {avail})
                                  </span>
                                ) : null}
                                <span className="mx-1">·</span>
                                Dispatching{' '}
                                <span
                                  className={
                                    dispatchTotal > avail
                                      ? 'text-rose-600 font-semibold'
                                      : 'font-semibold text-stone-800'
                                  }
                                >
                                  {dispatchTotal}
                                </span>
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <label className="flex flex-col gap-1 text-xs text-stone-500 min-w-[7.5rem]">
                                <span>Rate ₹</span>
                                <input
                                  type="number"
                                  min={0}
                                  step={0.01}
                                  placeholder="Auto"
                                  value={costMap[l.variantId] ?? ''}
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    setDispatchUnitCost((prev) => ({
                                      ...prev,
                                      [id]: {
                                        ...(prev[id] ?? {}),
                                        [l.variantId]: raw === '' ? 0 : Math.max(Number(raw) || 0, 0),
                                      },
                                    }));
                                  }}
                                  className="h-10 w-full min-w-[7rem] rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium tabular-nums text-stone-900 bg-white"
                                />
                              </label>
                              <button
                                type="button"
                                title="Skip this SKU"
                                onClick={() =>
                                  setSkippedLines((prev) => {
                                    const next = { ...prev };
                                    const set = new Set(next[id] ?? []);
                                    set.add(l.variantId);
                                    next[id] = set;
                                    return next;
                                  })
                                }
                                className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 text-stone-500 hover:bg-rose-50 hover:text-rose-700 bg-white"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </div>

                          {lots.length ? (
                            <div className="space-y-1.5">
                              <p className="text-2xs font-medium uppercase tracking-wide text-stone-500">
                                Lot-wise dispatch (FIFO)
                              </p>
                              {rows.map((row) => {
                                const lot =
                                  lots.find((x) => x.productionBatchId === row.productionBatchId) ??
                                  lots[0];
                                const lotMax = lot?.quantityRemaining ?? avail;
                                return (
                                  <div
                                    key={row.key}
                                    className="flex flex-wrap items-center gap-2 rounded-lg border border-stone-100 bg-white px-2 py-1.5"
                                  >
                                    <MfgSelect
                                      className="min-w-[14rem] flex-1 text-sm min-h-10"
                                      value={row.productionBatchId}
                                      onChange={(e) => {
                                        const batchId = e.target.value;
                                        setLotRows((prev) => ({
                                          ...prev,
                                          [id]: {
                                            ...(prev[id] ?? {}),
                                            [l.variantId]: (prev[id]?.[l.variantId] ?? []).map((r) =>
                                              r.key === row.key ? { ...r, productionBatchId: batchId } : r,
                                            ),
                                          },
                                        }));
                                      }}
                                    >
                                      <option value="">Select lot</option>
                                      {lots.map((opt) => (
                                        <option key={opt.productionBatchId} value={opt.productionBatchId}>
                                          {formatOutletLotLabel(opt)}
                                        </option>
                                      ))}
                                    </MfgSelect>
                                    <input
                                      type="number"
                                      min={0}
                                      max={lotMax}
                                      step={1}
                                      value={row.quantity}
                                      onChange={(e) => {
                                        const q = Math.min(
                                          Math.max(Number(e.target.value) || 0, 0),
                                          lotMax,
                                        );
                                        setLotRows((prev) => ({
                                          ...prev,
                                          [id]: {
                                            ...(prev[id] ?? {}),
                                            [l.variantId]: (prev[id]?.[l.variantId] ?? []).map((r) =>
                                              r.key === row.key ? { ...r, quantity: q } : r,
                                            ),
                                          },
                                        }));
                                      }}
                                      className="h-10 w-24 min-w-[6rem] rounded-lg border border-stone-200 px-3 py-2 text-sm font-bold tabular-nums"
                                    />
                                    <button
                                      type="button"
                                      title="Remove lot row"
                                      disabled={rows.length <= 1}
                                      onClick={() =>
                                        setLotRows((prev) => ({
                                          ...prev,
                                          [id]: {
                                            ...(prev[id] ?? {}),
                                            [l.variantId]: (prev[id]?.[l.variantId] ?? []).filter(
                                              (r) => r.key !== row.key,
                                            ),
                                          },
                                        }))
                                      }
                                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 text-stone-400 disabled:opacity-40"
                                    >
                                      <X size={14} />
                                    </button>
                                  </div>
                                );
                              })}
                              <button
                                type="button"
                                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:underline"
                                onClick={() => {
                                  const used = new Set(rows.map((r) => r.productionBatchId));
                                  const nextLot = lots.find((x) => !used.has(x.productionBatchId)) ?? lots[0];
                                  if (!nextLot) return;
                                  setLotRows((prev) => ({
                                    ...prev,
                                    [id]: {
                                      ...(prev[id] ?? {}),
                                      [l.variantId]: [
                                        ...(prev[id]?.[l.variantId] ?? []),
                                        {
                                          key: `${nextLot.productionBatchId}-${Date.now()}`,
                                          productionBatchId: nextLot.productionBatchId,
                                          quantity: 0,
                                        },
                                      ],
                                    },
                                  }));
                                }}
                              >
                                <Plus size={12} /> Add another lot
                              </button>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <div className="flex flex-wrap items-end gap-3 rounded-lg border border-stone-100 bg-white px-3 py-2.5">
                                <label className="flex flex-col gap-1">
                                  <span className="text-xs font-medium text-stone-600">Dispatch qty</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={avail}
                                    step={1}
                                    value={rows[0]?.quantity ?? l.quantity}
                                    onChange={(e) => {
                                      const q = Math.min(
                                        Math.max(Number(e.target.value) || 0, 0),
                                        avail,
                                      );
                                      setLotRows((prev) => ({
                                        ...prev,
                                        [id]: {
                                          ...(prev[id] ?? {}),
                                          [l.variantId]: [
                                            {
                                              key: '0',
                                              productionBatchId: '',
                                              quantity: q,
                                            },
                                          ],
                                        },
                                      }));
                                    }}
                                    className="h-11 w-28 min-w-[7rem] rounded-lg border border-stone-200 px-3 py-2 text-base font-bold tabular-nums"
                                  />
                                </label>
                                <span className="text-xs text-stone-500 pb-2">max {avail} pcs</span>
                              </div>
                              <p className="text-xs text-amber-700 rounded-lg bg-amber-50 border border-amber-100 px-2 py-1.5">
                                {isChildDepot
                                  ? 'No numbered honey lots at depot — adjust qty above or receive FG with lot no. at depot for batch pick.'
                                  : 'No released lots with lot numbers in plant — dispatch uses total stock (no batch pick).'}
                              </p>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : isChildDepot && status === 'PENDING' ? null : isChildDepot &&
                  dispatchLines.length > 0 &&
                  status !== 'PENDING' ? (
                  <BranchStockFulfillmentTable
                    lines={lines}
                    dispatchLines={dispatchLines as Array<Record<string, unknown>>}
                  />
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-stone-200">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="bg-stone-50 text-left text-xs uppercase text-stone-500">
                          <th className="px-3 py-2 font-medium">Product</th>
                          {status === 'PENDING' ? null : (
                            <>
                              <th className="px-3 py-2 font-medium text-right">Asked</th>
                              <th className="px-3 py-2 font-medium text-right">
                                {status === 'DISPATCHED' ? 'Dispatched' : 'Qty'}
                              </th>
                            </>
                          )}
                          {status === 'PENDING' ? (
                            <th className="px-3 py-2 font-medium text-right">Qty</th>
                          ) : null}
                        </tr>
                      </thead>
                      <tbody>
                        {(status === 'DISPATCHED' && dispatchLines.length ? dispatchLines : lines).map((l, i) => {
                          const row = l as Record<string, unknown>;
                          const asked = Number(row.requestedQty ?? row.quantity ?? 0);
                          const dispatched = effectiveBranchStockDispatchedQty(row, {
                            inTransit: status === 'DISPATCHED',
                          });
                          return (
                            <tr key={i} className="border-t border-stone-100">
                              <td className="px-3 py-2 text-stone-800">
                                <div>
                                  <p>{String(l.productName ?? 'Product')}</p>
                                  {(l as RequestLine).variantName ? (
                                    <p className="text-xs text-stone-500">{(l as RequestLine).variantName}</p>
                                  ) : null}
                                </div>
                              </td>
                              {status === 'DISPATCHED' && dispatchLines.length ? (
                                <>
                                  <td className="px-3 py-2 text-right tabular-nums text-stone-500">{asked}</td>
                                  <td className="px-3 py-2 text-right tabular-nums font-semibold text-stone-900">
                                    {dispatched}
                                  </td>
                                </>
                              ) : (
                                <td className="px-3 py-2 text-right tabular-nums font-semibold text-stone-900">
                                  {Number(l.quantity ?? 0)}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {receipt?.lines?.length ? (
                  <div className="rounded-lg bg-emerald-50 border border-emerald-100 p-3 text-sm">
                    <p className="font-medium text-emerald-900 mb-1">Branch receipt</p>
                    <ul className="space-y-0.5 text-emerald-800">
                      {receipt.lines.map((l, i) => (
                        <li key={i}>
                          {String(l.productName)} — received {Number(l.receivedQty)}, sellable {Number(l.goodQty)}
                          {Number(l.damageQty) > 0 ? `, damaged ${Number(l.damageQty)}` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {showFactoryPoWait && linkedIcPo ? (
                  <ChildFactoryOrderPanel
                    poNo={linkedIcPo.poNo}
                    poStatus={linkedIcPo.status}
                    depotLegQty={depotLegQty}
                  />
                ) : null}

                {showDepotDispatchBtn ? (
                  <MfgBtn
                    size="sm"
                    className="w-full sm:w-auto"
                    disabled={dispatchFromDepotM.isPending}
                    onClick={() => dispatchFromDepotM.mutate(id)}
                  >
                    <Truck size={16} className="mr-1.5" />
                    {dispatchFromDepotM.isPending ? 'Sending…' : 'Send from depot'}
                  </MfgBtn>
                ) : null}

                {r.notes && (!isChildDepot || !String(r.notes).includes('Inter-company PO')) ? (
                  <p className="text-sm text-stone-500 italic whitespace-pre-wrap">{String(r.notes)}</p>
                ) : null}
                {r.rejectedReason ? (
                  <p className="text-sm text-rose-700">Rejected: {String(r.rejectedReason)}</p>
                ) : null}

                {stockTransferId ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <MfgBtn
                      size="sm"
                      variant="secondary"
                      onClick={() => openTransferPrint(stockTransferId, stockTransferNo || 'Transfer')}
                    >
                      <Printer size={14} className="mr-1" />
                      Print / PDF invoice
                    </MfgBtn>
                    <Link href={`/manufacturing/stock-transfers/${stockTransferId}`}>
                      <MfgBtn size="sm" variant="ghost">
                        <ExternalLink size={14} className="mr-1" />
                        Open transfer
                      </MfgBtn>
                    </Link>
                  </div>
                ) : null}

                {status === 'PENDING' && (
                  <div className="space-y-3 pt-1 border-t border-stone-100">
                    <button
                      type="button"
                      className="flex w-full items-center justify-between rounded-lg border border-stone-200 bg-white px-3 py-2 text-left text-sm text-stone-700"
                      onClick={() =>
                        setLogistics((prev) => ({
                          ...prev,
                          [id]: {
                            ...(prev[id] ?? log),
                            showLogistics: !(prev[id]?.showLogistics ?? log.showLogistics),
                          },
                        }))
                      }
                    >
                      <span>Vehicle & driver (optional)</span>
                      {(logistics[id]?.showLogistics ?? log.showLogistics) ? (
                        <ChevronUp size={16} />
                      ) : (
                        <ChevronDown size={16} />
                      )}
                    </button>
                    {(logistics[id]?.showLogistics ?? log.showLogistics) ? (
                      <div className="grid gap-3 sm:grid-cols-2 rounded-xl border border-stone-200 bg-stone-50/80 p-3">
                        <MfgField label="Fleet vehicle">
                          <MfgSelect
                            value={logistics[id]?.fleetVehicleId ?? ''}
                            onChange={(e) => {
                              const fleetVehicleId = e.target.value;
                              const v = fleetVehicles.find((x) => x.id === fleetVehicleId);
                              setLogistics((prev) => ({
                                ...prev,
                                [id]: {
                                  ...(prev[id] ?? log),
                                  fleetVehicleId,
                                  vehicleNo: v?.registrationNo ?? prev[id]?.vehicleNo ?? '',
                                },
                              }));
                            }}
                          >
                            <option value="">Manual / skip</option>
                            {fleetVehicles.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.registrationNo}
                                {v.nickname ? ` (${v.nickname})` : ''}
                              </option>
                            ))}
                          </MfgSelect>
                        </MfgField>
                        <MfgField label="Vehicle no.">
                          <MfgInput
                            value={logistics[id]?.vehicleNo ?? ''}
                            onChange={(e) =>
                              setLogistics((prev) => ({
                                ...prev,
                                [id]: { ...(prev[id] ?? log), vehicleNo: e.target.value },
                              }))
                            }
                            placeholder="e.g. KA-01-AB-1234"
                          />
                        </MfgField>
                        <MfgField label="Driver name">
                          <MfgInput
                            value={logistics[id]?.driverName ?? ''}
                            onChange={(e) =>
                              setLogistics((prev) => ({
                                ...prev,
                                [id]: { ...(prev[id] ?? log), driverName: e.target.value },
                              }))
                            }
                          />
                        </MfgField>
                        <MfgField label="Driver mobile">
                          <MfgInput
                            value={logistics[id]?.driverMobile ?? ''}
                            onChange={(e) =>
                              setLogistics((prev) => ({
                                ...prev,
                                [id]: { ...(prev[id] ?? log), driverMobile: e.target.value },
                              }))
                            }
                            placeholder="10-digit mobile"
                          />
                        </MfgField>
                      </div>
                    ) : null}

                    <div className="flex flex-wrap gap-2">
                    <MfgBtn
                      size="sm"
                      onClick={() => {
                        const skipped = skippedLines[id] ?? new Set<string>();
                        const logPayload = logistics[id] ?? log;
                        const approveLines = lines
                          .filter((l) => !skipped.has(l.variantId))
                          .map((l) => {
                            const rows = lineLotMap[l.variantId] ?? [];
                            const lots = l.factoryLots ?? [];
                            const fromRows = sumLotRows(rows);
                            const quantity = isChildDepot
                              ? Math.max(Number(l.quantity) || 0, 0)
                              : Math.max(
                                  fromRows,
                                  !lots.length ? Math.max(Number(l.quantity) || 0, fromRows) : fromRows,
                                );
                            const unitCost = costMap[l.variantId];
                            const allocations =
                              !isChildDepot && lots.length
                                ? rows
                                    .filter((r) => r.productionBatchId && r.quantity > 0)
                                    .map((r) => {
                                      const lot = lots.find((x) => x.productionBatchId === r.productionBatchId);
                                      return {
                                        productionBatchId: r.productionBatchId,
                                        quantity: r.quantity,
                                        ...(lot?.lotNo ? { lotNo: lot.lotNo } : {}),
                                        ...(lot?.expiryDate ? { expiryDate: lot.expiryDate } : {}),
                                      };
                                    })
                                : undefined;
                            return {
                              variantId: l.variantId,
                              quantity,
                              ...(unitCost != null && unitCost > 0 ? { unitCost } : {}),
                              ...(allocations?.length ? { allocations } : {}),
                            };
                          })
                          .filter((l) => l.quantity > 0);
                        if (!approveLines.length) {
                          toast.error('No lines to dispatch — add qty or restore removed lines');
                          return;
                        }
                        for (const l of lines) {
                          if (skipped.has(l.variantId)) continue;
                          if (isChildDepot) continue;
                          const lots = l.factoryLots ?? [];
                          if (!lots.length) continue;
                          const rows = lineLotMap[l.variantId] ?? [];
                          const total = sumLotRows(rows);
                          const avail = Number(l.availableStock ?? 0);
                          if (total > avail) {
                            toast.error(`${l.productName ?? 'Product'}: dispatch exceeds ${stockAvailLabel.toLowerCase()}`);
                            return;
                          }
                          for (const r of rows) {
                            if (!r.productionBatchId && r.quantity > 0) {
                              toast.error(`Select a lot for ${l.productName ?? 'product'}`);
                              return;
                            }
                            const lot = lots.find((x) => x.productionBatchId === r.productionBatchId);
                            if (lot && r.quantity > lot.quantityRemaining) {
                              toast.error(`Lot ${lot.lotNo} has only ${lot.quantityRemaining} pcs`);
                              return;
                            }
                          }
                        }
                        if (approveM.isPending) return;
                        approveM.mutate({
                          id,
                          body: {
                            lines: approveLines,
                            ...(logPayload.fleetVehicleId
                              ? { fleetVehicleId: logPayload.fleetVehicleId }
                              : {}),
                            ...(logPayload.vehicleNo?.trim()
                              ? { vehicleNo: logPayload.vehicleNo.trim() }
                              : {}),
                            ...(logPayload.driverName?.trim()
                              ? { driverName: logPayload.driverName.trim() }
                              : {}),
                            ...(logPayload.driverMobile?.trim()
                              ? { driverMobile: logPayload.driverMobile.trim() }
                              : {}),
                          },
                        });
                      }}
                      disabled={approveM.isPending}
                    >
                      <Check size={14} /> {isChildDepot ? 'Approve & send from depot' : 'Approve & dispatch'}
                    </MfgBtn>
                    <MfgBtn
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const reason = window.prompt('Rejection reason?');
                        if (reason?.trim()) rejectM.mutate({ id, reason: reason.trim() });
                      }}
                      disabled={rejectM.isPending}
                    >
                      <X size={14} /> Reject
                    </MfgBtn>
                    </div>
                  </div>
                )}
              </MfgCard>
            );
          })
        )}
      </div>
      </>
      ) : null}
    </div>
  );
}
