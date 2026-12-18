'use client';

import { useMemo } from 'react';
import { MobileMoreGrid } from '@/components/mobile/MobileMoreSheet';
import { getMfgPermissions } from '@/lib/mfg-permissions';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { filterWebNavGroups } from '@/lib/navigation/manufacturing.nav-utils';
import { resolveMfgNavScope } from '@/lib/navigation/manufacturing.nav-context';
import { MANUFACTURING_WEB_NAV_GROUPS } from '@/lib/navigation/manufacturing.web-nav';
import type { MobileModuleItem } from '@/lib/navigation/manufacturing.nav-types';

export function ManufacturingMoreSections() {
  const perms = getMfgPermissions();
  const entitiesQ = useQuery({
    queryKey: ['mfg-org-entities-nav'],
    queryFn: manufacturingApi.orgLegalEntities,
    staleTime: 300_000,
  });
  const navScope = resolveMfgNavScope(entitiesQ.data?.legalEntities);

  const groups = useMemo(
    () =>
      filterWebNavGroups(MANUFACTURING_WEB_NAV_GROUPS, perms, navScope).map((group) => ({
        title: group.title,
        modules: group.items.map(
          (item): MobileModuleItem => ({
            href: item.href,
            label: item.label,
            icon: item.icon,
          }),
        ),
      })),
    [perms, navScope],
  );

  if (!groups.length) {
    return <p className="text-sm text-stone-500">No modules available for your role.</p>;
  }

  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <section key={group.title}>
          <h2 className="mb-2.5 px-0.5 text-2xs font-bold uppercase tracking-wider text-stone-500">
            {group.title}
          </h2>
          <MobileMoreGrid modules={group.modules} />
        </section>
      ))}
    </div>
  );
}
