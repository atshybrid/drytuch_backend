'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import {
  IcPoPlantActionPanel,
  IcPoPlantLineTable,
} from '@/features/manufacturing/ic-po-plant/ic-po-plant-desk';
import type { IcPoPlantOrder } from '@/features/manufacturing/ic-po-plant/ic-po-plant-model';
import type { IcPoWorkflowRef } from '@/features/manufacturing/ic-po-plant-workflow';
import {
  MfgCard,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';
import { MfgIntercompanyFlowStrip } from '@/features/manufacturing/intercompany/mfg-intercompany-flow-ui';
import { MfgPlantIntercompanyQuickNav } from '@/features/manufacturing/intercompany/mfg-intercompany-quick-nav';
import { buildIcPoPlantWorkflow } from '@/features/manufacturing/ic-po-plant/ic-po-plant-model';

export default function InternalOrderDeskPage() {
  const params = useParams();
  const poId = String(params.poId ?? '');

  const entitiesQ = useQuery({
    queryKey: ['mfg-org-entities'],
    queryFn: manufacturingApi.orgLegalEntities,
  });

  const whQ = useQuery({
    queryKey: ['mfg-warehouses'],
    queryFn: manufacturingApi.warehouses,
  });

  const poQ = useQuery({
    queryKey: ['mfg-ic-po', poId],
    queryFn: () => manufacturingApi.getInterCompanyPurchaseOrder(poId),
    enabled: Boolean(poId),
  });

  const po = poQ.data?.purchaseOrder as IcPoPlantOrder | undefined;

  const entityName = (id?: string | null) =>
    (entitiesQ.data?.legalEntities ?? []).find((e: { id: string }) => e.id === id)?.legalName ??
    'Child company';

  const warehouseName = (id?: string) => {
    if (!id) return undefined;
    const list = (whQ.data?.warehouses ?? []) as Array<{ id: string; name: string; code?: string }>;
    const w = list.find((x) => x.id === id);
    return w ? `${w.name}${w.code ? ` (${w.code})` : ''}` : undefined;
  };

  if (poQ.isLoading) return <MfgLoadingPanel label="Loading order…" />;

  if (!po) {
    return (
      <MfgCard className="py-10 text-center">
        <p className="text-sm text-stone-600">Order not found.</p>
        <Link href="/manufacturing/trade/internal-orders" className="text-sm text-emerald-800 underline mt-2 inline-block">
          Back to queue
        </Link>
      </MfgCard>
    );
  }

  const workflowRef: IcPoWorkflowRef = {
    id: po.id,
    poNo: po.poNo,
    buyerLegalEntityId: po.buyerLegalEntityId,
    warehouseId: po.warehouseId,
  };

  const buyer = entityName(po.buyerLegalEntityId);
  const depot = warehouseName(po.warehouseId);
  const wf = buildIcPoPlantWorkflow(po);
  const flowStep =
    wf.stage === 'done'
      ? 5
      : wf.plantAction === 'bill'
        ? 2
        : wf.stage === 'dispatch'
          ? 3
          : wf.stage === 'inward'
            ? 4
            : 1;

  return (
    <div className="space-y-6 pb-12 max-w-3xl">
      <div className="flex items-start gap-3">
        <Link
          href="/manufacturing/trade/internal-orders"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-200 text-stone-600 hover:bg-stone-50"
          aria-label="Back to queue"
        >
          <ArrowLeft size={18} />
        </Link>
        <div className="min-w-0 flex-1">
          <MfgPageHeader
            eyebrow="Fulfilment desk"
            title={po.poNo}
            subtitle={`${buyer}${depot ? ` · Deliver to ${depot}` : ''}`}
            breadcrumb={[
              { label: 'Trade hub', href: '/manufacturing/trade' },
              { label: 'Child orders', href: '/manufacturing/trade/internal-orders' },
              { label: po.poNo },
            ]}
          />
          <div className="flex flex-wrap items-center gap-2 -mt-2">
            <MfgStatusChip status={po.status} />
            {po.orderDate ? (
              <span className="text-xs text-stone-500">{String(po.orderDate).slice(0, 10)}</span>
            ) : null}
          </div>
        </div>
      </div>

      <MfgPlantIntercompanyQuickNav />
      <MfgIntercompanyFlowStrip variant="plant-sale" activeStep={flowStep} />

      <IcPoPlantActionPanel
        po={po}
        workflowRef={workflowRef}
        buyerName={buyer}
        deliverTo={depot}
      />

      <MfgCard>
        <h2 className="text-sm font-bold text-stone-900 mb-3">Line progress</h2>
        <IcPoPlantLineTable po={po} />
        {po.notes ? (
          <p className="text-xs text-stone-500 mt-4 border-l-2 border-stone-200 pl-2 italic">{po.notes}</p>
        ) : null}
      </MfgCard>

      <p className="text-xs text-stone-500 text-center max-w-md mx-auto">
        After you bill and complete gate exit, delivery to the child depot is automatic. They confirm inward on{' '}
        <strong>Factory purchases</strong> — not Stock transfers.
      </p>
    </div>
  );
}
