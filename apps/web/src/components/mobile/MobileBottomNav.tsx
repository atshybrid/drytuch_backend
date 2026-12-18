'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Grid3X3 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { isNavActive } from '@/lib/navigation/manufacturing.nav-utils';
import type { MobileNavItem } from '@/lib/navigation/manufacturing.nav-types';

type Props = {
  items: MobileNavItem[];
  moreHref?: string;
  moreActive?: boolean;
};

export function MobileBottomNav({ items, moreHref = '/m/manufacturing/more', moreActive }: Props) {
  const pathname = usePathname();

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/98 backdrop-blur-sm pb-safe"
      aria-label="Primary navigation"
    >
      <div className="flex items-stretch justify-around">
        {items.map((item) => {
          const active = isNavActive(pathname, item);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex min-h-[3.25rem] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-2 text-3xs font-semibold',
                active ? 'text-emerald-800' : 'text-stone-500',
              )}
            >
              <Icon size={20} aria-hidden="true" />
              <span className="truncate max-w-full">{item.label}</span>
            </Link>
          );
        })}
        <Link
          href={moreHref}
          className={cn(
            'flex min-h-[3.25rem] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-2 text-3xs font-semibold',
            moreActive || pathname.startsWith(moreHref) ? 'text-emerald-800' : 'text-stone-500',
          )}
        >
          <Grid3X3 size={20} aria-hidden="true" />
          <span>More</span>
        </Link>
      </div>
    </nav>
  );
}
