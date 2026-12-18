'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  CalendarDays,
  Users,
  Receipt,
  Grid3X3,
  Scissors,
  Package,
  LineChart,
  Settings,
  Sparkles,
  LogOut,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { logoutToPortal } from '@/lib/portal-routing';
import { cn } from '@/lib/utils';

const PRIMARY = [
  { href: '/salon', label: 'Desk', icon: LayoutDashboard, exact: true },
  { href: '/salon/appointments', label: 'Calendar', icon: CalendarDays },
  { href: '/salon/billing', label: 'Bill', icon: Receipt, primary: true },
  { href: '/salon/clients', label: 'Clients', icon: Users },
] as const;

const MORE = [
  { href: '/salon/services', label: 'Services', icon: Scissors },
  { href: '/salon/packages', label: 'Packages', icon: Package },
  { href: '/salon/insights', label: 'Business', icon: LineChart },
  { href: '/salon/settings', label: 'Settings', icon: Settings },
  { href: '/book/glowspa', label: 'Public booking', icon: Sparkles, external: true },
] as const;

export function SalonBottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);

  function logout() {
    logoutToPortal('salon');
  }

  return (
    <>
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 lg:hidden"
        style={{ paddingBottom: 'max(0.35rem, env(safe-area-inset-bottom))' }}
      >
        <nav
          className="pointer-events-auto mx-2 mb-1 rounded-[1.65rem] border border-[#1F4D3A]/12 bg-[#F7F3EC]/96 shadow-[0_-10px_44px_-14px_rgba(31,77,58,0.45)] backdrop-blur-xl"
          aria-label="Salon desk"
        >
          <ul className="flex h-[4.1rem] items-stretch justify-around px-0.5">
            {PRIMARY.map((tab) => {
              const Icon = tab.icon;
              const exact = 'exact' in tab && tab.exact;
              const active = exact ? pathname === tab.href : pathname.startsWith(tab.href);
              const isBill = 'primary' in tab && tab.primary;

              if (isBill) {
                return (
                  <li key={tab.href} className="relative flex flex-1">
                    <Link
                      href={tab.href}
                      className="relative -mt-5 flex flex-1 flex-col items-center justify-end gap-0.5 pb-1.5 text-2xs font-bold tracking-wide text-[#1F4D3A] active:scale-95"
                    >
                      <span
                        className={cn(
                          'flex h-[3.25rem] w-[3.25rem] items-center justify-center rounded-full shadow-[0_12px_28px_-10px_rgba(31,77,58,0.75)] ring-4 ring-[#F7F3EC]',
                          active ? 'bg-[#C4A484] text-[#1A2420]' : 'bg-[#1F4D3A] text-[#F7F3EC]',
                        )}
                      >
                        <Icon size={22} strokeWidth={2.25} />
                      </span>
                      {tab.label}
                    </Link>
                  </li>
                );
              }

              return (
                <li key={tab.href} className="flex flex-1">
                  <Link
                    href={tab.href}
                    className={cn(
                      'flex flex-1 flex-col items-center justify-center gap-0.5 text-2xs font-semibold tracking-wide touch-manipulation active:scale-95',
                      active ? 'text-[#1F4D3A]' : 'text-[#5C6B63]/80',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-9 w-9 items-center justify-center rounded-2xl transition',
                        active && 'bg-[#1F4D3A]/12',
                      )}
                    >
                      <Icon size={20} strokeWidth={active ? 2.35 : 2} />
                    </span>
                    {tab.label}
                  </Link>
                </li>
              );
            })}
            <li className="flex flex-1">
              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                className={cn(
                  'flex flex-1 flex-col items-center justify-center gap-0.5 text-2xs font-semibold tracking-wide touch-manipulation active:scale-95',
                  moreOpen ? 'text-[#1F4D3A]' : 'text-[#5C6B63]/80',
                )}
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl">
                  <Grid3X3 size={20} />
                </span>
                More
              </button>
            </li>
          </ul>
        </nav>
      </div>

      {moreOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="More menu"
        >
          <button
            type="button"
            className="absolute inset-0 bg-black/35 backdrop-blur-[2px]"
            onClick={() => setMoreOpen(false)}
            aria-label="Close menu"
          />
          <div
            className="absolute inset-x-0 bottom-0 rounded-t-[1.75rem] border border-[#1F4D3A]/10 bg-[#F7F3EC] px-4 pt-4 shadow-2xl"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          >
            <div className="mb-3 flex items-center justify-between">
              <p className="font-[family-name:var(--font-display)] text-xl text-[#1F4D3A]">More</p>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="salon-icon-btn"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 pb-2">
              {MORE.map((item) => {
                const Icon = item.icon;
                const isExternal = 'external' in item && item.external;
                const active = !isExternal && pathname.startsWith(item.href);
                const cls = cn(
                  'salon-touch-btn flex gap-3 !justify-start !px-4',
                  active
                    ? 'bg-[#1F4D3A] text-[#F7F3EC]'
                    : 'bg-white text-[#1A2420] border border-[#1F4D3A]/10',
                );
                if (isExternal) {
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      target="_blank"
                      className={cls}
                      onClick={() => setMoreOpen(false)}
                    >
                      <Icon size={18} />
                      {item.label}
                    </Link>
                  );
                }
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cls}
                    onClick={() => setMoreOpen(false)}
                  >
                    <Icon size={18} />
                    {item.label}
                  </Link>
                );
              })}
              <button
                type="button"
                onClick={logout}
                className="salon-touch-btn col-span-2 flex gap-3 !justify-start !px-4 bg-[#A33B3B]/8 text-[#A33B3B] border border-[#A33B3B]/15"
              >
                <LogOut size={18} />
                Log out
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
