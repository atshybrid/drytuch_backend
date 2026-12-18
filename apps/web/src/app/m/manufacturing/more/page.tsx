'use client';

import { useMemo } from 'react';
import { MobileMoreGrid } from '@/components/mobile/MobileMoreSheet';
import { MobileShell } from '@/components/mobile/MobileShell';
import { getMfgPermissions } from '@/lib/mfg-permissions';
import { resolveMobileMoreModules, resolveMobilePrimaryNav } from '@/lib/navigation/manufacturing.mobile-nav';

export default function ManufacturingMobileMorePage() {
  const perms = getMfgPermissions();
  const primary = useMemo(() => resolveMobilePrimaryNav(perms), [perms]);
  const modules = useMemo(() => resolveMobileMoreModules(primary, perms), [primary, perms]);

  return (
    <MobileShell title="More modules" subtitle="Mobile shortcuts for your role">
      <MobileMoreGrid modules={modules} />
    </MobileShell>
  );
}
