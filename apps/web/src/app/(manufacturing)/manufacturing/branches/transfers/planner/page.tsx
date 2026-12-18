'use client';

import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ArrowLeft, Building2, PackagePlus, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import {
  MfgBtn,
  MfgCard,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgResponsiveTable,
} from '@/components/manufacturing/manufacturing-ui';

type PlannerLine = {
  variantId: string;
  productName: string;
  currentQty: number;
  threshold: number;
  needQty: number;
  factoryAvailable: number;
  suggestedQty: number;
  shortfall: number;
};

type PlannerPlan = {
  branchId: string;
  branchCode: string;
  branchName: string;
  warehouseId: string;
  legalEntityId?: string | null;
  legalEntityName?: string | null;
  legalEntityGstin?: string | null;
  sourceFactoryId?: string | null;
  sourceFactoryName?: string | null;
  documentType?: 'DELIVERY_CHALLAN' | 'STOCK_TRANSFER_INVOICE' | null;
  isInterState?: boolean | null;
  sourceGstin?: string | null;
  destGstin?: string | null;
  needsLegalEntityMapping?: boolean;
  lowSkuCount: number;
  suggestedUnits: number;
  shortfallUnits: number;
  fullyFulfillable: boolean;
  lines: PlannerLine[];
};

type LegalEntityGroup = {
  legalEntityId: string | null;
  legalEntityName: string;
  legalEntityGstin: string | null;
  factoryWarehouse: { id: string; name: string } | null;
  plans: PlannerPlan[];
};

const DOC_LABELS: Record<string, string> = {
  DELIVERY_CHALLAN: 'Delivery Challan',
  STOCK_TRANSFER_INVOICE: 'Stock Transfer Invoice',
};

function DocBadge({ plan }: { plan: PlannerPlan }) {
  if (!plan.documentType) return null;
  const isSti = plan.documentType === 'STOCK_TRANSFER_INVOICE';
  return (
    <span
      className={`text-2xs font-semibold px-2 py-0.5 rounded ${
        isSti ? 'text-violet-900 bg-violet-50' : 'text-sky-900 bg-sky-50'
      }`}
    >
      {DOC_LABELS[plan.documentType] ?? plan.documentType}
      {plan.isInterState ? ' · IGST' : plan.documentType === 'STOCK_TRANSFER_INVOICE' ? ' · CGST+SGST' : ''}
    </span>
  );
}

function onDraftSuccess(
  data: {
    message?: string;
    transfers?: Array<{ transferId: string }>;
    autoApproved?: { message?: string; dispatched?: unknown[] } | null;
  },
  autoDispatch: boolean,
) {
  const count = data.transfers?.length ?? 0;
  const auto = data.autoApproved;
  if (count) {
    toast.success(auto?.message ?? data.message ?? `Created ${count} transfer(s)`);
    if (autoDispatch || auto?.dispatched?.length) {
      window.location.href = '/manufacturing/stock-transfers?status=IN_TRANSIT';
    } else if (count === 1 && data.transfers?.[0]?.transferId) {
      window.location.href = `/manufacturing/stock-transfers/${data.transfers[0].transferId}`;
    } else {
      window.location.href = '/manufacturing/stock-transfers?status=DRAFT';
    }
  } else {
    toast.message(data.message ?? 'No drafts created');
  }
}

function PlanCard({
  plan,
  onDraft,
  draftDisabled,
}: {
  plan: PlannerPlan;
  onDraft: () => void;
  draftDisabled: boolean;
}) {
  return (
    <MfgCard className="overflow-hidden">
      <div className="px-4 py-3 border-b border-stone-100 flex flex-wrap items-center gap-2">
        <Link href={`/manufacturing/branches/${plan.branchId}/stock`} className="font-semibold text-emerald-900 hover:underline">
          {plan.branchName}
        </Link>
        <span className="text-2xs text-stone-500 font-mono">{plan.branchCode}</span>
        <DocBadge plan={plan} />
        {plan.needsLegalEntityMapping ? (
          <span className="text-2xs font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded">
            Map legal entity
          </span>
        ) : null}
        {plan.fullyFulfillable ? (
          <span className="text-2xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">Fully fulfillable</span>
        ) : plan.shortfallUnits > 0 ? (
          <span className="text-2xs font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded">
            Shortfall {plan.shortfallUnits} units
          </span>
        ) : null}
        <span className="text-xs text-stone-500 tabular-nums">
          Suggest {plan.suggestedUnits} units · {plan.lowSkuCount} SKU(s)
        </span>
        {plan.sourceFactoryName ? (
          <span className="text-xs text-stone-500">
            From <strong>{plan.sourceFactoryName}</strong>
          </span>
        ) : null}
        {plan.suggestedUnits > 0 ? (
          <MfgBtn
            size="sm"
            variant="secondary"
            className="ml-auto"
            disabled={draftDisabled}
            onClick={onDraft}
          >
            <PackagePlus size={14} className="mr-1" /> Draft
          </MfgBtn>
        ) : null}
      </div>
      {(plan.sourceGstin || plan.destGstin) ? (
        <p className="px-4 py-2 text-2xs text-stone-500 border-b border-stone-50 font-mono">
          {plan.sourceGstin ?? '—'} → {plan.destGstin ?? '—'}
        </p>
      ) : null}
      <MfgResponsiveTable>
        <thead>
          <tr className="text-left text-2xs uppercase text-stone-500 border-b border-stone-100">
            <th className="px-4 py-2">Product</th>
            <th className="px-4 py-2 text-right">At branch</th>
            <th className="px-4 py-2 text-right">Need</th>
            <th className="px-4 py-2 text-right">Factory</th>
            <th className="px-4 py-2 text-right">Suggest</th>
            <th className="px-4 py-2 text-right">Shortfall</th>
          </tr>
        </thead>
        <tbody>
          {plan.lines.map((line) => (
            <tr key={line.variantId} className="border-b border-stone-50 text-sm">
              <td className="px-4 py-2">{line.productName}</td>
              <td className="px-4 py-2 text-right tabular-nums">{line.currentQty}</td>
              <td className="px-4 py-2 text-right tabular-nums">{line.needQty}</td>
              <td className="px-4 py-2 text-right tabular-nums">{line.factoryAvailable}</td>
              <td className="px-4 py-2 text-right tabular-nums font-medium text-emerald-800">{line.suggestedQty}</td>
              <td className={`px-4 py-2 text-right tabular-nums ${line.shortfall > 0 ? 'text-rose-700' : 'text-stone-400'}`}>
                {line.shortfall > 0 ? line.shortfall : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </MfgResponsiveTable>
    </MfgCard>
  );
}

export default function TransferPlannerPage() {
  const [autoDispatch, setAutoDispatch] = useState(false);

  const plannerQ = useQuery({
    queryKey: ['mfg-branch-transfer-planner'],
    queryFn: () => manufacturingApi.branchTransferPlanner(),
  });

  const draftAllM = useMutation({
    mutationFn: () => manufacturingApi.createPlannerTransferDrafts({ autoDispatch }),
    onSuccess: (data) => onDraftSuccess(data, autoDispatch),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Draft failed'),
  });

  const draftBranchM = useMutation({
    mutationFn: (branchId: string) =>
      manufacturingApi.createPlannerTransferDrafts({ branchIds: [branchId], autoDispatch }),
    onSuccess: (data) => onDraftSuccess(data, autoDispatch),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Draft failed'),
  });

  if (plannerQ.isLoading) return <MfgLoadingPanel label="Loading transfer planner…" />;

  const data = plannerQ.data;
  const summary = data?.summary ?? {};
  const plans = (data?.plans ?? []) as PlannerPlan[];
  const groups = (data?.legalEntityGroups ?? []) as LegalEntityGroup[];
  const factory = data?.factoryWarehouse;
  const fulfillablePlans = plans.filter((p) => p.suggestedUnits > 0);
  const draftDisabled = draftAllM.isPending || draftBranchM.isPending;
  const unmapped = Number(summary.unmappedBranches ?? 0);

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center gap-3">
        <Link href="/manufacturing/branches" className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader
          title="Transfer planner"
          subtitle="Factory → state company replenishment by legal entity"
          action={
            fulfillablePlans.length > 0 ? (
              <MfgBtn onClick={() => draftAllM.mutate()} disabled={draftDisabled}>
                <PackagePlus size={16} className="mr-1.5" />
                Draft all ({fulfillablePlans.length})
              </MfgBtn>
            ) : undefined
          }
        />
      </div>

      <MfgCard padding="sm" className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2 font-medium text-stone-800">
          <input type="checkbox" checked={autoDispatch} onChange={(e) => setAutoDispatch(e.target.checked)} />
          Auto-approve &amp; dispatch after creating drafts
        </label>
      </MfgCard>

      {unmapped > 0 ? (
        <MfgCard padding="sm" className="text-sm text-amber-900 bg-amber-50 border-amber-200">
          {unmapped} branch(es) not mapped to a legal entity.{' '}
          <Link href="/manufacturing/setup/org" className="underline font-medium">
            Map in Group structure
          </Link>{' '}
          for correct factory routing and GST documents.
        </MfgCard>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500 font-semibold">Low-stock branches</p>
          <p className="text-2xl font-bold">{summary.branchCount ?? plans.length}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500 font-semibold">State companies</p>
          <p className="text-2xl font-bold">{summary.legalEntityCount ?? groups.filter((g) => g.legalEntityId).length}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-emerald-700 font-semibold">Fully fulfillable</p>
          <p className="text-2xl font-bold">{summary.fulfillableBranches ?? 0}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500 font-semibold">Suggested units</p>
          <p className="text-2xl font-bold tabular-nums">{summary.totalSuggestedUnits ?? 0}</p>
        </MfgCard>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <MfgCard padding="sm" className="text-sm">
          <p className="text-2xs uppercase text-violet-700 font-semibold">Stock Transfer Invoices</p>
          <p className="text-xl font-bold">{summary.stockTransferInvoiceCount ?? 0}</p>
          <p className="text-2xs text-stone-500 mt-1">Cross-GSTIN factory → branch</p>
        </MfgCard>
        <MfgCard padding="sm" className="text-sm">
          <p className="text-2xs uppercase text-sky-700 font-semibold">Delivery Challans</p>
          <p className="text-xl font-bold">{summary.deliveryChallanCount ?? 0}</p>
          <p className="text-2xs text-stone-500 mt-1">Same GSTIN — no tax invoice</p>
        </MfgCard>
      </div>

      <MfgCard padding="sm" className="flex flex-wrap items-center gap-3 text-sm">
        <Truck size={16} className="text-emerald-700" />
        {factory ? (
          <span>
            Central factory: <strong>{factory.name}</strong> · threshold {data?.threshold ?? '—'} units/SKU
          </span>
        ) : (
          <span className="text-rose-700">No factory warehouse — create a FACTORY warehouse kind first.</span>
        )}
        <Link href="/manufacturing/setup/org" className="text-emerald-800 underline text-xs">
          Group structure
        </Link>
        <Link href="/manufacturing/stock-transfers" className="text-emerald-800 underline text-xs ml-auto">
          All transfers →
        </Link>
      </MfgCard>

      {plans.length === 0 ? (
        <MfgCard padding="sm" className="text-sm text-stone-600">
          No branches below stock threshold. All SKUs are adequately stocked.
        </MfgCard>
      ) : groups.length > 1 ? (
        groups.map((group) => (
          <section key={group.legalEntityId ?? 'unmapped'} className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Building2 size={18} className="text-emerald-800" />
              <h2 className="text-base font-semibold text-stone-900">{group.legalEntityName}</h2>
              {group.legalEntityGstin ? (
                <span className="text-xs font-mono text-stone-500">{group.legalEntityGstin}</span>
              ) : null}
              {group.factoryWarehouse ? (
                <span className="text-xs text-stone-600">
                  Factory: <strong>{group.factoryWarehouse.name}</strong>
                </span>
              ) : null}
            </div>
            {group.plans.map((plan) => (
              <PlanCard
                key={plan.branchId}
                plan={plan}
                draftDisabled={draftDisabled}
                onDraft={() => draftBranchM.mutate(plan.branchId)}
              />
            ))}
          </section>
        ))
      ) : (
        plans.map((plan) => (
          <PlanCard
            key={plan.branchId}
            plan={plan}
            draftDisabled={draftDisabled}
            onDraft={() => draftBranchM.mutate(plan.branchId)}
          />
        ))
      )}

      {data?.note ? <p className="text-2xs text-stone-500">{data.note}</p> : null}
    </div>
  );
}
