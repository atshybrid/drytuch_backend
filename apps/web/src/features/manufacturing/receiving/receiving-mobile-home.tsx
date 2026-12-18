'use client';

import Link from 'next/link';
import { Package, Truck } from 'lucide-react';
import { MobileDataCard } from '@/components/mobile/MobileDataCard';
import { MobileDataList } from '@/components/mobile/MobileDataList';
import { MfgStatusChip } from '@/components/manufacturing/manufacturing-ui';
import { mfgCan } from '@/lib/mfg-permissions';
import { formatInr } from '@/lib/utils';
import { isHoneyPo, poHasAnyGrn } from './receiving.utils';
import { useReceivingPos } from './queries/use-receiving-pos';

const M = '/m/manufacturing/receiving';

export function ReceivingMobileHome() {
  const canReceive = mfgCan('manufacture.grn') || mfgCan('manufacture.po') || mfgCan('manufacture.manage');
  const { receivable, grns, isLoading, isError, refetch } = useReceivingPos();

  if (!canReceive && !mfgCan('manufacture.read')) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        You do not have permission to access receiving.
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-24">
      <p className="text-sm text-stone-600">
        Approved POs ready for inbound. Honey POs close after first GRN; packaging allows multiple receipts.
      </p>

      <MobileDataList
        loading={isLoading}
        error={isError ? 'Could not load purchase orders' : null}
        onRetry={() => refetch()}
        emptyTitle="No POs to receive"
        emptyDescription="Approve a purchase order first, then return here."
      >
        {receivable.map((po) => {
          const honey = isHoneyPo(po);
          const hasGrn = poHasAnyGrn(po.id, grns);
          const estCans = honey
            ? (po.lines ?? []).reduce((s, l) => {
                const est = l.estKgPerCan ?? 25;
                return s + (l.cansOrdered ?? Math.max(1, Math.round(l.quantityOrdered / est)));
              }, 0)
            : 0;
          return (
            <Link key={po.id} href={`${M}/receive?po=${po.id}`}>
              <MobileDataCard
                title={po.poNo}
                subtitle={po.supplierName ?? 'Supplier'}
                status={<MfgStatusChip status={po.status} />}
                leading={
                  <div className={`rounded-xl p-2 ${honey ? 'bg-amber-100 text-amber-800' : 'bg-blue-50 text-blue-700'}`}>
                    {honey ? <Truck size={18} /> : <Package size={18} />}
                  </div>
                }
                fields={[
                  { label: 'Type', value: honey ? 'Honey' : 'Packaging' },
                  { label: honey ? 'Est. cans' : 'Lines', value: String(honey ? estCans : (po.lines?.length ?? 0)) },
                  { label: 'PO total', value: po.totalAmount != null ? formatInr(po.totalAmount) : '—' },
                  ...(hasGrn && !honey ? [{ label: 'Prior GRNs', value: 'Yes — partial OK' }] : []),
                ]}
              />
            </Link>
          );
        })}
      </MobileDataList>

      <Link
        href="/manufacturing/receiving"
        className="block min-h-11 rounded-xl border border-stone-200 bg-white px-4 py-3 text-center text-sm font-semibold text-stone-700"
      >
        Full receiving desk (desktop)
      </Link>
    </div>
  );
}
