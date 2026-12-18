'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { withChildTradeLegalEntity } from '@/lib/mfg-auth';
import { isMfgLegalEntityScopeLocked } from '@/lib/mfg-permissions';
import { cn } from '@/lib/utils';
import { useChildTradeDeskPreviewId } from './use-trade-depot-desk';

const TABS = [
  { href: '/manufacturing/trade/child', label: 'Home', exact: true },
  { href: '/manufacturing/trade/child/purchases', label: 'From factory' },
  { href: '/manufacturing/trade/child/purchases?tab=create', label: 'Request PO' },
  { href: '/manufacturing/trade/child/gate', label: 'Gate pass' },
  { href: '/manufacturing/trade/child/stock', label: 'Depot stock' },
  { href: '/manufacturing/trade/child/branches', label: 'Outlets' },
  { href: '/manufacturing/trade/child/field-ops', label: 'Ops' },
  { href: '/manufacturing/trade/child/finance', label: 'Finance' },
  { href: '/manufacturing/trade/child/sales', label: 'Sales' },
] as const;

export function ChildDeskNav() {
  const pathname = usePathname();
  const previewId = useChildTradeDeskPreviewId();
  const locked = isMfgLegalEntityScopeLocked();
  const ownerPreviewId = !locked ? previewId : undefined;

  return (
    <nav
      className="flex gap-1 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-thin"
      aria-label="Child company sections"
    >
      {TABS.map((tab) => {
        const active =
          'exact' in tab && tab.exact
            ? pathname === tab.href
            : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={withChildTradeLegalEntity(tab.href, ownerPreviewId)}
            className={cn(
              'shrink-0 rounded-full px-4 py-2 text-sm font-semibold mfg-transition',
              active
                ? 'bg-emerald-800 text-white shadow-sm'
                : 'bg-white text-stone-600 border border-stone-200 hover:border-emerald-400 hover:text-emerald-900',
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
