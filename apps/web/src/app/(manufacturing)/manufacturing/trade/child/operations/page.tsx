'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Package, RotateCcw, Truck } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { useTradeDepotDesk } from '@/features/manufacturing/trade-depot/use-trade-depot-desk';
import { getMfgLegalEntityId } from '@/lib/mfg-permissions';
import { MfgCard, MfgLoadingPanel, MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';
import { MfgDeskActionGrid } from '@/components/manufacturing/mfg-desk-ui';

export default function ChildCompanyOperationsPage() {
  const { desk, loading } = useTradeDepotDesk();
  const entityId = desk?.legalEntity?.id ?? getMfgLegalEntityId();
  const entityQs = entityId ? `?legalEntityId=${encodeURIComponent(entityId)}` : '';

  const pendingQ = useQuery({
    queryKey: ['mfg-child-ops-pending', entityId],
    queryFn: () =>
      manufacturingApi.listBranchStockRequests({
        status: 'PENDING',
        ...(entityId ? { legalEntityId: entityId } : {}),
      }),
    enabled: Boolean(desk),
  });

  const approvedQ = useQuery({
    queryKey: ['mfg-child-ops-approved', entityId],
    queryFn: () =>
      manufacturingApi.listBranchStockRequests({
        status: 'APPROVED',
        ...(entityId ? { legalEntityId: entityId } : {}),
      }),
    enabled: Boolean(desk),
  });

  if (loading && !desk) return <MfgLoadingPanel label="Loading…" />;

  const pending = pendingQ.data?.requests?.length ?? 0;
  const awaitingDispatch = approvedQ.data?.requests?.length ?? 0;

  const actions = [
    {
      href: `/manufacturing/trade/child/branches?status=PENDING${entityQs ? entityQs.replace('?', '&') : ''}`,
      label: 'Approve branch requests',
      description: `${pending} pending — review lines & approve or reject`,
      icon: Package,
      badge: pending > 0 ? String(pending) : undefined,
    },
    {
      href: `/manufacturing/trade/child/branches?status=APPROVED${entityQs ? entityQs.replace('?', '&') : ''}`,
      label: 'Dispatch to branches',
      description: `${awaitingDispatch} approved — factory dispatch or depot transfer`,
      icon: Truck,
      badge: awaitingDispatch > 0 ? String(awaitingDispatch) : undefined,
    },
    {
      href: '/manufacturing/stock-transfers',
      label: 'Depot ↔ outlet moves',
      description: 'Transfers, returns, handover to shops',
      icon: Truck,
    },
    {
      href: `/manufacturing/trade/child/branches?status=RECEIVED${entityQs ? entityQs.replace('?', '&') : ''}`,
      label: 'Completed replenishment',
      description: 'Received at outlets — audit trail',
      icon: RotateCcw,
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      <MfgPageHeader
        title="Branch operations"
        subtitle="Stock requests from your retail outlets — approve, dispatch, and track returns"
      />

      <MfgDeskActionGrid actions={actions} />

      <MfgCard className="p-4 text-sm text-stone-700 space-y-2">
        <p className="font-semibold text-stone-900">How it works</p>
        <ol className="list-decimal list-inside space-y-1 text-stone-600">
          <li>Outlet manager requests stock on mobile.</li>
          <li>You approve here (depot stock first, else factory IC-PO).</li>
          <li>After dispatch, outlet receives on mobile.</li>
          <li>Stock returns: use stock transfers depot ← outlet (full return flow coming soon).</li>
        </ol>
      </MfgCard>
    </div>
  );
}
