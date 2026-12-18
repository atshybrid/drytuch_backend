'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const PLANT_LINKS = [
  { href: '/manufacturing/trade/internal-orders', label: 'Child PO queue' },
  { href: '/manufacturing/sales/internal', label: 'Bills desk' },
  { href: '/manufacturing/sales/internal/new', label: 'New bill' },
  { href: '/manufacturing/gate', label: 'Gate pass' },
  { href: '/manufacturing/trade/child/purchases', label: 'Child inward (view)' },
] as const;

const CHILD_LINKS = [
  { href: '/manufacturing/trade/child/purchases?tab=create', label: 'Request factory' },
  { href: '/manufacturing/trade/child/purchases', label: 'Factory purchases' },
  { href: '/manufacturing/trade/child/branches', label: 'Outlet requests' },
  { href: '/manufacturing/branches', label: 'Outlet stock ask' },
] as const;

export function MfgPlantIntercompanyQuickNav({ className }: { className?: string }) {
  const pathname = usePathname();
  return (
    <nav
      className={cn(
        'flex flex-wrap gap-1.5 rounded-xl border border-stone-200 bg-stone-50/80 p-2',
        className,
      )}
      aria-label="Factory → child shortcuts"
    >
      <span className="w-full text-[10px] font-bold uppercase tracking-wide text-stone-500 px-1 sm:w-auto sm:py-1.5">
        Factory→child
      </span>
      {PLANT_LINKS.map((l) => {
        const active = pathname === l.href || pathname.startsWith(`${l.href}/`);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-semibold',
              active
                ? 'bg-emerald-800 text-white'
                : 'bg-white text-stone-700 border border-stone-200 hover:border-emerald-500',
            )}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function MfgChildIntercompanyQuickNav({ className }: { className?: string }) {
  const pathname = usePathname();
  return (
    <nav
      className={cn(
        'flex flex-wrap gap-1.5 rounded-xl border border-emerald-100 bg-emerald-50/40 p-2',
        className,
      )}
      aria-label="Child company factory shortcuts"
    >
      <span className="w-full text-[10px] font-bold uppercase tracking-wide text-emerald-900/70 px-1 sm:w-auto sm:py-1.5">
        From factory
      </span>
      {CHILD_LINKS.map((l) => {
        const pathOnly = l.href.split('?')[0]!;
        const active = pathname === pathOnly || pathname.startsWith(`${pathOnly}/`);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-semibold',
              active
                ? 'bg-emerald-800 text-white'
                : 'bg-white text-stone-700 border border-stone-200 hover:border-emerald-500',
            )}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}