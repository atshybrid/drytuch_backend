'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { childTradeDeskPath } from '@/lib/mfg-auth';
import { isMfgLegalEntityScopeLocked } from '@/lib/mfg-permissions';
import { useChildTradeDeskPreviewId, useTradeDepotDesk } from '@/features/manufacturing/trade-depot/use-trade-depot-desk';
import { ChildCompanyPicker } from '@/features/manufacturing/trade-depot/child-company-picker';
import { MfgBtn } from '@/components/manufacturing/manufacturing-ui';
import { ChildDeskPriorities } from '@/features/manufacturing/trade-depot/child-desk-priorities';
import { ChildCompanyDashboardPanels } from '@/features/manufacturing/trade-depot/child-company-dashboard';
import { MfgDeskHero, MfgDeskKpiRow, MfgDeskSection } from '@/components/manufacturing/mfg-desk-ui';
import { MfgIntercompanyFlowStrip } from '@/features/manufacturing/intercompany/mfg-intercompany-flow-ui';
import { MfgChildIntercompanyQuickNav } from '@/features/manufacturing/intercompany/mfg-intercompany-quick-nav';

export default function ChildCompanyDeskPage() {
  const router = useRouter();
  const previewId = useChildTradeDeskPreviewId();
  const locked = isMfgLegalEntityScopeLocked();

  const entitiesQ = useQuery({
    queryKey: ['mfg-org-entities-child-desk'],
    queryFn: manufacturingApi.orgLegalEntities,
  });

  const { desk, loading, error, refresh } = useTradeDepotDesk();

  if (!locked && !previewId) {
    const entities = (entitiesQ.data?.legalEntities ?? []) as Array<{
      id: string;
      legalName: string;
      isPrimary: boolean;
    }>;
    if (entitiesQ.isLoading) {
      return (
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-stone-600">
          Loading companies…
        </div>
      );
    }
    return (
      <ChildCompanyPicker
        entities={entities}
        onSelect={(id) => router.push(childTradeDeskPath(id))}
      />
    );
  }

  if (loading && !desk) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-stone-600">
        Loading dashboard…
      </div>
    );
  }

  if (error && !desk) {
    return (
      <div className="mx-auto max-w-lg space-y-4 py-8">
        <MfgDeskHero title="Company dashboard" badge="Child trading" subtitle="Could not load desk." />
        <p className="text-sm text-stone-700 rounded-xl border border-amber-200 bg-amber-50 p-4">{error}</p>
        <p className="text-xs text-stone-600 leading-relaxed">
          Child admin login needs an HRM employee with <strong>GST company</strong> set and mobile login enabled.
          Owner preview: pick a company on the previous screen or Setup → GST companies → Open trade desk.
        </p>
        <MfgBtn variant="secondary" onClick={() => void refresh()}>Retry</MfgBtn>
      </div>
    );
  }

  if (!desk) return null;

  const s = desk.summary;
  const companyName = desk.legalEntity?.legalName ?? desk.employee.legalEntityName ?? 'Child company';

  return (
    <div className="space-y-6 pb-8">
      <MfgDeskHero
        badge="Child company"
        title={companyName}
        subtitle={`Depot ${desk.warehouse.code} · ${desk.retailBranches.length} outlets · factory buys & shop requests below`}
        action={
          <div className="flex flex-wrap gap-2">
            {!locked ? (
              <MfgBtn variant="ghost" size="sm" onClick={() => router.push('/manufacturing/trade/child')}>
                Switch company
              </MfgBtn>
            ) : null}
            <MfgBtn variant="secondary" size="sm" onClick={() => void refresh()}>
              Refresh
            </MfgBtn>
          </div>
        }
      />

      <MfgChildIntercompanyQuickNav />
      <div className="grid gap-3 lg:grid-cols-2">
        <MfgIntercompanyFlowStrip variant="child-purchase" compact activeStep={1} />
        <MfgIntercompanyFlowStrip variant="child-outlet" compact />
      </div>

      <MfgDeskKpiRow
        items={[
          {
            label: 'Inward waiting',
            value: s.incomingToReceive ?? 0,
            tone: (s.incomingToReceive ?? 0) > 0 ? 'warn' : 'ok',
            hint: 'From factory',
          },
          {
            label: 'Outlet requests',
            value: s.pendingBranchStockRequests,
            tone: s.pendingBranchStockRequests > 0 ? 'warn' : 'ok',
          },
          {
            label: 'Factory POs open',
            value: s.openInterCompanyOrders,
          },
          { label: 'Depot SKUs', value: s.skuWithStock },
        ]}
      />

      <ChildCompanyDashboardPanels />

      <MfgDeskSection title="Today — do this next" hint="Child depot admin — not plant HQ">
        <ChildDeskPriorities summary={s} />
      </MfgDeskSection>

      {desk.retailBranches.length > 0 ? (
        <MfgDeskSection title="Your outlets">
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {desk.retailBranches.map((b) => (
              <li key={b.id}>
                <Link
                  href={`/manufacturing/branches/${b.id}`}
                  className="block rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm hover:border-emerald-400 mfg-transition"
                >
                  <span className="font-semibold text-stone-900">{b.name}</span>
                  <span className="ml-2 font-mono text-xs text-stone-400">{b.code}</span>
                </Link>
              </li>
            ))}
          </ul>
        </MfgDeskSection>
      ) : null}
    </div>
  );
}
