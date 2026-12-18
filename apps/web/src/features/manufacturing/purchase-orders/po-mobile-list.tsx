'use client';

import Link from 'next/link';
import { Plus, Truck } from 'lucide-react';
import { MobileDataCard } from '@/components/mobile/MobileDataCard';
import { MobileDataList } from '@/components/mobile/MobileDataList';
import { MfgStatusChip } from '@/components/manufacturing/manufacturing-ui';
import { formatInr } from '@/lib/utils';
import { mfgCan } from '@/lib/mfg-permissions';
import { poCategoryLabel } from './po-form-calculations';
import {
  useApprovePurchaseOrderL1,
  useApprovePurchaseOrderL2,
  useSubmitPurchaseOrder,
} from './queries/use-po-workflow';
import { usePurchaseOrders } from './queries/use-purchase-orders';

const M = '/m/manufacturing/purchase-orders';

export function PoMobileList() {
  const canCreate = mfgCan('manufacture.po');
  const canL1 = mfgCan('manufacture.po.l1');
  const canL2 = mfgCan('manufacture.po.l2');
  const { data: orders = [], isLoading, isError, refetch } = usePurchaseOrders();
  const submitPo = useSubmitPurchaseOrder();
  const approveL1 = useApprovePurchaseOrderL1();
  const approveL2 = useApprovePurchaseOrderL2();

  return (
    <div className="space-y-4 pb-24">
      {canCreate ? (
        <Link
          href={`${M}/new`}
          className="flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-emerald-800 text-sm font-bold text-white"
        >
          <Plus size={18} /> New purchase order
        </Link>
      ) : null}

      <MobileDataList
        loading={isLoading}
        error={isError ? 'Could not load purchase orders' : null}
        onRetry={() => refetch()}
        emptyTitle="No purchase orders"
        emptyDescription="Create a PO to start procurement."
      >
        {orders.map((po) => (
          <MobileDataCard
            key={po.id}
            title={po.poNo}
            subtitle={`${poCategoryLabel(po.poCategory)} · ${po.supplierName ?? 'No supplier'}`}
            status={<MfgStatusChip status={po.status} />}
            fields={[
              { label: 'Total', value: po.totalAmount != null ? formatInr(po.totalAmount) : '—' },
              { label: 'Lines', value: String(po.lines?.length ?? 0) },
            ]}
            footer={
              <div className="flex flex-wrap gap-2">
                {po.status === 'DRAFT' && canCreate ? (
                  <button
                    type="button"
                    onClick={() => submitPo.mutate(po.id)}
                    disabled={submitPo.isPending}
                    className="min-h-10 rounded-xl bg-stone-900 px-3 text-xs font-semibold text-white"
                  >
                    Submit
                  </button>
                ) : null}
                {po.status === 'PENDING_L1' && canL1 ? (
                  <button
                    type="button"
                    onClick={() => approveL1.mutate(po.id)}
                    disabled={approveL1.isPending}
                    className="min-h-10 rounded-xl bg-stone-900 px-3 text-xs font-semibold text-white"
                  >
                    Approve L1
                  </button>
                ) : null}
                {po.status === 'PENDING_L2' && canL2 ? (
                  <button
                    type="button"
                    onClick={() => approveL2.mutate(po.id)}
                    disabled={approveL2.isPending}
                    className="min-h-10 rounded-xl bg-stone-900 px-3 text-xs font-semibold text-white"
                  >
                    Approve L2
                  </button>
                ) : null}
                {po.status === 'APPROVED' ? (
                  <Link
                    href={`/manufacturing/receiving?po=${po.id}`}
                    className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-stone-200 px-3 text-xs font-semibold text-stone-700"
                  >
                    <Truck size={14} /> Receive
                  </Link>
                ) : null}
              </div>
            }
          />
        ))}
      </MobileDataList>
    </div>
  );
}
