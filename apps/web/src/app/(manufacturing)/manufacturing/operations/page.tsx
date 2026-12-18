'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import {
  MfgCard,
  MfgGuidedPanel,
  MfgPageHeader,
  MfgWorkflowRail,
  MfgBtn,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';
import { MANUFACTURING_FLOW } from '@/components/manufacturing/workflow';

export default function ManufacturingOperationsPage() {
  const { data } = useQuery({
    queryKey: ['mfg-dashboard'],
    queryFn: manufacturingApi.dashboard,
  });

  const stats = data?.stats as Record<string, number> | undefined;

  const stepStatus = (id: string): 'done' | 'current' | 'pending' => {
    switch (id) {
      case 'setup':
        return stats ? 'done' : 'pending';
      case 'po':
        return (stats?.approvedPos ?? 0) > 0 ? 'done' : 'current';
      case 'receive':
        return (stats?.draftGrns ?? 0) > 0 ? 'current' : (stats?.quarantineLots ?? 0) > 0 ? 'done' : 'pending';
      case 'qc':
        return (stats?.quarantineLots ?? 0) > 0 ? 'current' : (stats?.availableLots ?? 0) > 0 ? 'done' : 'pending';
      case 'tank':
        return (stats?.availableLots ?? 0) > 0 ? 'current' : 'pending';
      case 'pack':
        return (stats?.workOrdersCompleted ?? 0) > 0 ? 'done' : 'pending';
      case 'fg':
        return (stats?.workOrdersCompleted ?? 0) > 0 ? 'current' : 'pending';
      default:
        return 'pending';
    }
  };

  return (
    <div className="space-y-8">
      <MfgPageHeader
        eyebrow="Plant manufacturing"
        title="Plant flow — step by step"
        subtitle="PO → receive → QC → can into tank → pack bottles → FG batches. For distribution after FG, use Trade desk."
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'Plant flow' },
        ]}
        action={
          <Link href="/manufacturing/trade">
            <MfgBtn variant="secondary" size="sm">Trade desk →</MfgBtn>
          </Link>
        }
      />

      <MfgWorkflowRail steps={MANUFACTURING_FLOW} />

      <div className="space-y-4">
        {MANUFACTURING_FLOW.map((flow) => {
          const status = stepStatus(flow.id);
          return (
            <MfgCard
              key={flow.id}
              padding="sm"
              className={
                status === 'current'
                  ? 'border-amber-400 ring-1 ring-amber-400/30'
                  : status === 'done'
                    ? 'border-emerald-200'
                    : ''
              }
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                      status === 'done'
                        ? 'bg-emerald-600 text-white'
                        : status === 'current'
                          ? 'bg-amber-800 text-white'
                          : 'bg-stone-100 text-stone-500'
                    }`}
                  >
                    {flow.step}
                  </span>
                  <div>
                    <p className="font-bold text-stone-900">{flow.title}</p>
                    <p className="text-sm text-stone-600">{flow.hint}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <MfgStatusChip
                    status={
                      status === 'done' ? 'COMPLETED' : status === 'current' ? 'IN_PROGRESS' : 'DRAFT'
                    }
                  />
                  <Link href={flow.href}>
                    <MfgBtn variant={status === 'current' ? 'primary' : 'secondary'} size="sm">
                      Open
                    </MfgBtn>
                  </Link>
                </div>
              </div>
            </MfgCard>
          );
        })}
      </div>

      <MfgGuidedPanel
        step={1}
        title="Plant only — not trade"
        description="This walkthrough covers raw material through finished goods at the factory. After packing, open Trade desk for stock transfers, branch requests, and counter sales."
        footer={
          <div className="flex flex-wrap gap-2">
            <Link href="/manufacturing/purchase-orders">
              <MfgBtn>Begin with purchase order</MfgBtn>
            </Link>
            <Link href="/manufacturing/trade">
              <MfgBtn variant="secondary">Go to Trade desk</MfgBtn>
            </Link>
          </div>
        }
      />
    </div>
  );
}
