'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Bike,
  Calculator,
  Coffee,
  LayoutDashboard,
  ClipboardList,
  LayoutGrid,
  LogOut,
  Monitor,
  Package,
  Receipt,
  Settings,
  Ticket,
  UserCog,
  Users,
  Utensils,
  UtensilsCrossed,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getCafeToken, hasCafePermission } from '@/lib/api/cafe';
import { getPortalLoginUrl } from '@/lib/api/config';
import { logoutToPortal } from '@/lib/portal-routing';
import { cn } from '@/lib/utils';

type NavItem = {
  href: string;
  label: string;
  icon: typeof Coffee;
  exact?: boolean;
  perm?: string;
  anyPerm?: string[];
};

const NAV: NavItem[] = [
  { href: '/cafe', label: 'Dashboard', icon: LayoutDashboard, exact: true, perm: 'cafe.read' },
  { href: '/cafe/counter', label: 'Counter', icon: Receipt, perm: 'cafe.billing' },
  { href: '/cafe/orders', label: 'Order manager', icon: ClipboardList, perm: 'cafe.billing' },
  { href: '/cafe/tables', label: 'Tables', icon: LayoutGrid, perm: 'cafe.billing' },
  { href: '/cafe/menu', label: 'Menu', icon: Utensils, perm: 'cafe.manage' },
  { href: '/cafe/kitchen', label: 'Kitchen', icon: UtensilsCrossed, perm: 'cafe.read' },
  { href: '/cafe/delivery', label: 'Delivery', icon: Bike, perm: 'cafe.billing' },
  { href: '/cafe/passes', label: 'Passes', icon: Ticket, perm: 'cafe.passes' },
  { href: '/cafe/customers', label: 'Customers', icon: Users, perm: 'cafe.billing' },
  { href: '/cafe/inventory', label: 'Inventory', icon: Package, perm: 'cafe.inventory' },
  { href: '/cafe/staff', label: 'Staff', icon: UserCog, perm: 'cafe.staff' },
  {
    href: '/cafe/team',
    label: 'Team & roles',
    icon: Users,
    anyPerm: ['identity.user.read', 'identity.user.create', 'cafe.manage'],
  },
  { href: '/cafe/accounting', label: 'Accounting', icon: Calculator, anyPerm: ['accounting.gstr1.read', 'accounting.ca.manage'] },
  { href: '/cafe/reports', label: 'Reports', icon: BarChart3, perm: 'cafe.read' },
  { href: '/cafe/settings', label: 'Settings', icon: Settings, perm: 'cafe.manage' },
  { href: '/cafe/tv', label: 'TV display', icon: Monitor, perm: 'cafe.read' },
];

function canSeeNav(item: NavItem) {
  if (item.perm) return hasCafePermission(item.perm);
  if (item.anyPerm) return item.anyPerm.some((p) => hasCafePermission(p));
  return true;
}

export default function CafeLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const isLogin = pathname === '/cafe/login';

  const visibleNav = useMemo(() => NAV.filter(canSeeNav), [ready, pathname]);

  useEffect(() => {
    if (isLogin) {
      setReady(true);
      return;
    }
    if (!getCafeToken()) {
      window.location.href = getPortalLoginUrl('cafe');
      return;
    }
    setReady(true);
  }, [isLogin, router, pathname]);

  const isCounter = pathname === '/cafe/counter' || pathname === '/cafe/tables';

  if (isLogin) return <>{children}</>;
  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-amber-50 text-amber-900">
        Loading cafe desk…
      </div>
    );
  }

  function logout() {
    logoutToPortal('cafe');
  }

  return (
    <div className="min-h-dvh bg-[#faf6f0] text-stone-900">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-52 border-r border-amber-200/60 bg-white lg:flex lg:flex-col">
        <div className="flex items-center gap-2 border-b border-amber-100 px-4 py-4">
          <Coffee className="text-amber-700" size={22} />
          <div>
            <p className="text-sm font-bold text-amber-950">Office Cafe</p>
            <p className="text-2xs text-stone-500">Token · KOT · Pass</p>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto p-3">
          {visibleNav.map((item) => {
            const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                  active ? 'bg-amber-700 text-white' : 'text-stone-600 hover:bg-amber-50',
                )}
              >
                <Icon size={18} />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-amber-100 p-3">
          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-stone-600 hover:bg-red-50 hover:text-red-700"
          >
            <LogOut size={16} /> Logout
          </button>
        </div>
      </aside>
      <main className="lg:pl-52">
        <div
          className={cn(
            isCounter
              ? 'mx-auto min-h-dvh max-w-7xl pb-18 lg:px-4 lg:py-4 lg:pb-6'
              : 'mx-auto max-w-6xl px-4 py-6 pb-24',
          )}
        >
          {children}
        </div>
      </main>
      {!isCounter && (
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-amber-200 bg-white lg:hidden">
        <div className="flex overflow-x-auto">
          {visibleNav.map((item) => {
            const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex min-w-18 shrink-0 flex-col items-center gap-0.5 py-2 text-3xs font-medium',
                  active ? 'text-amber-800' : 'text-stone-500',
                )}
              >
                <Icon size={18} />
                {item.label.split(' ')[0]}
              </Link>
            );
          })}
        </div>
      </nav>
      )}
    </div>
  );
}
