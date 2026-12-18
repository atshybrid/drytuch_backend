'use client';

import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

export function ShopMain({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const hideNavPad =
    pathname.startsWith('/checkout') || pathname.startsWith('/admin');

  return (
    <main className={cn('flex-1', !hideNavPad && 'pb-mobile-nav')}>{children}</main>
  );
}
