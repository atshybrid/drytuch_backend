'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Package } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import {
  IcPoPlantQueueCard,
} from '@/features/manufacturing/ic-po-plant/ic-po-plant-desk';
import {
  buildIcPoPlantWorkflow,
  isIcPoOpenForPlant,
  type IcPoPlantOrder,
} from '@/features/manufacturing/ic-po-plant/ic-po-plant-model';
import type { IcPoWorkflowRef } from '@/features/manufacturing/ic-po-plant-workflow';
import {
  MfgCard,
  MfgLoadingPanel,
  MfgPageHeader,
} from '@/components/manufacturing/manufacturing-ui';
import { cn } from '@/lib/utils';
import { MfgIntercompanyFlowStrip } from '@/features/manufacturing/intercompany/mfg-intercompany-flow-ui';
import { MfgPlantIntercompanyQuickNav } from '@/features/manufacturing/intercompany/mfg-intercompany-quick-nav';

type QueueFilter = 'action' | 'waiting' | 'done' | 'all';

export default function InternalCompanyOrdersPage() {
  const [filter, setFilter] = useState<QueueFilter>('action');

  const entitiesQ = useQuery({
    queryKey: ['mfg-org-entities'],
    queryFn: manufacturingApi.orgLegalEntities,
  });

  const whQ = useQuery({
    queryKey: ['mfg-warehouses'],
    queryFn: manufacturingApi.warehouses,
  });

  const ordersQ = useQuery({
    queryKey: ['mfg-ic-po-seller'],
    queryFn: () => manufacturingApi.listInterCompanyPurchaseOrders({ role: 'seller' }),
  });

  const entityName = (id?: string | null) =>
    (entitiesQ.data?.legalEntities ?? []).find((e: { id: string }) => e.id === id)?.legalName ??
    'Child company';

  const warehouseName = (id?: string) => {
    if (!id) return undefined;
    const list = (whQ.data?.warehouses ?? []) as Array<{ id: string; name: string; code?: string }>;
    const w = list.find((x) => x.id === id);
    return w ? `${w.name}${w.code ? ` (${w.code})` : ''}` : undefined;
  };

  const orders = (ordersQ.data?.purchaseOrders ?? []) as IcPoPlantOrder[];

  const buckets = useMemo(() => {
    const action: IcPoPlantOrder[] = [];
    const waiting: IcPoPlantOrder[] = [];
    const done: IcPoPlantOrder[] = [];
    for (const o of orders) {
      const wf = buildIcPoPlantWorkflow(o);
      if (wf.stage === 'done') done.push(o);
      else if (wf.plantAction) action.push(o);
      else if (wf.stage === 'inward') waiting.push(o);
      else if (isIcPoOpenForPlant(o.status)) action.push(o);
      else done.push(o);
    }
    return { action, waiting, done };
  }, [orders]);

  const visible = useMemo(() => {
    switch (filter) {
      case 'action':
        return buckets.action;
      case 'waiting':
        return buckets.waiting;
      case 'done':
        return buckets.done;
      default:
        return orders;
    }
  }, [filter, buckets, orders]);

  if (ordersQ.isLoading) return <MfgLoadingPanel label="Loading child orders…" />;

  return (
    <div className="space-y-6 pb-10 max-w-4xl">
      <MfgPageHeader
        eyebrow="Trade · Plant desk"
        title="Child order fulfilment"
        subtitle="Bill child company → gate exit (auto delivery to depot) → child confirms inward"
        breadcrumb={[
          { label: 'Trade hub', href: '/manufacturing/trade' },
          { label: 'Child orders' },
        ]}
      />

      <MfgPlantIntercompanyQuickNav />
      <MfgIntercompanyFlowStrip variant="plant-sale" activeStep={1} />

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['action', `Needs you (${buckets.action.length})`],
            ['waiting', `Waiting child (${buckets.waiting.length})`],
            ['done', `Complete (${buckets.done.length})`],
            ['all', `All (${orders.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={cn(
              'rounded-full px-4 py-1.5 text-sm font-medium border transition-colors',
              filter === key
                ? 'bg-emerald-800 text-white border-emerald-800'
                : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <MfgCard className="py-12 text-center">
          <Package className="mx-auto text-stone-300 mb-3" size={40} />
          <p className="text-sm font-medium text-stone-800">
            {filter === 'action' ? 'Nothing needs plant action right now' : 'No orders in this view'}
          </p>
          <p className="text-xs text-stone-500 mt-1 max-w-sm mx-auto">
            Child company raises a factory PO from the depot mobile app. Open each order for step-by-step
            actions.
          </p>
        </MfgCard>
      ) : (
        <div className="space-y-3">
          {visible.map((o) => {
            const ref: IcPoWorkflowRef = {
              id: o.id,
              poNo: o.poNo,
              buyerLegalEntityId: o.buyerLegalEntityId,
              warehouseId: o.warehouseId,
            };
            return (
              <IcPoPlantQueueCard
                key={o.id}
                po={o}
                buyerName={entityName(o.buyerLegalEntityId)}
                deliverTo={warehouseName(o.warehouseId)}
                workflowRef={ref}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
