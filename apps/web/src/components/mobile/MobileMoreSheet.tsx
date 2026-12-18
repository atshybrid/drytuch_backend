'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { MobileModuleItem } from '@/lib/navigation/manufacturing.nav-types';
import { isNavActive } from '@/lib/navigation/manufacturing.nav-utils';
import { cn } from '@/lib/utils';

export function MobileMoreGrid({ modules }: { modules: MobileModuleItem[] }) {
  const pathname = usePathname();

  if (!modules.length) {
    return <p className="text-sm text-stone-500">No additional modules available for your role.</p>;
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {modules.map((mod) => {
        const Icon = mod.icon;
        const active = isNavActive(pathname, mod);
        const external = mod.href.startsWith('http') || mod.label === 'Desktop ERP';
        return (
          <Link
            key={mod.href}
            href={mod.href}
            className={cn(
              'flex min-h-[6rem] flex-col items-center justify-center gap-2 rounded-2xl border px-3 py-4 text-center shadow-sm transition active:scale-[0.98]',
              active
                ? 'border-emerald-600 bg-emerald-50 text-emerald-900 shadow-emerald-100/50'
                : 'border-stone-200 bg-white text-stone-800 hover:border-emerald-200 hover:shadow-md',
            )}
            {...(external && mod.href.startsWith('/') && mod.label === 'Desktop ERP'
              ? {}
              : {})}
          >
            <Icon size={24} className={active ? 'text-emerald-800' : 'text-emerald-700'} />
            <span className="text-sm font-semibold leading-tight">{mod.label}</span>
            {mod.description ? (
              <span className="text-2xs text-stone-500 leading-tight">{mod.description}</span>
            ) : null}
          </Link>
        );
      })}
    </div>
  );
}
