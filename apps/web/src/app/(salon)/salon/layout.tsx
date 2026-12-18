'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Scissors,
  CalendarDays,
  Users,
  UserCircle,
  Receipt,
  Package,
  LineChart,
  Calculator,
  Settings,
  LogOut,
  Sparkles,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getSalonToken } from '@/lib/api/salon';
import { logoutToPortal } from '@/lib/portal-routing';
import { getPortalLoginUrl } from '@/lib/api/config';
import { cn } from '@/lib/utils';
import { SalonBottomNav } from '@/components/salon/salon-bottom-nav';
import { SalonApiBanner } from '@/components/salon/salon-api-banner';

const NAV = [
  { href: '/salon', label: 'Front desk', icon: LayoutDashboard, exact: true },
  { href: '/salon/appointments', label: 'Calendar', icon: CalendarDays },
  { href: '/salon/services', label: 'Services', icon: Scissors },
  { href: '/salon/clients', label: 'Customers', icon: Users },
  { href: '/salon/team', label: 'Therapists', icon: UserCircle },
  { href: '/salon/accounting', label: 'GST Accounts', icon: Calculator },
  { href: '/salon/billing', label: 'Billing', icon: Receipt },
  { href: '/salon/packages', label: 'Packages', icon: Package },
  { href: '/salon/coupons', label: 'Coupons', icon: Sparkles },
  { href: '/salon/insights', label: 'Business', icon: LineChart },
  { href: '/salon/settings', label: 'Settings', icon: Settings },
];

export default function SalonAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const isLogin = pathname === '/salon/login';
  const isBilling = pathname.startsWith('/salon/billing');

  useEffect(() => {
    if (isLogin) {
      setReady(true);
      return;
    }
    if (!getSalonToken()) {
      window.location.href = getPortalLoginUrl('salon');
      return;
    }
    setReady(true);
  }, [isLogin, router, pathname]);

  if (isLogin) return <>{children}</>;
  if (!ready) {
    return (
      <div className="salon-shell flex min-h-dvh items-center justify-center bg-[#F7F3EC] text-[#5C6B63]">
        Opening salon desk…
      </div>
    );
  }

  function logout() {
    logoutToPortal('salon');
  }

  const nav = (
    <nav className="flex flex-col gap-1 p-3">
      {NAV.map((item) => {
        const active = item.exact
          ? pathname === item.href
          : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              'flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition touch-manipulation',
              active
                ? 'bg-[#1F4D3A] text-[#F7F3EC]'
                : 'text-[#3D4A44]/70 hover:bg-[#1F4D3A]/10 hover:text-[#1F4D3A]',
            )}
          >
            <Icon size={18} />
            {item.label}
          </Link>
        );
      })}
      <Link
        href="/book/glowspa"
        target="_blank"
        className="mt-2 flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium text-[#8B6B4A] hover:bg-[#C4A484]/15 touch-manipulation"
      >
        <Sparkles size={18} />
        Public booking
      </Link>
      <button
        type="button"
        onClick={logout}
        className="mt-4 flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium text-[#A33B3B] hover:bg-[#A33B3B]/5 touch-manipulation"
      >
        <LogOut size={18} />
        Log out
      </button>
    </nav>
  );

  return (
    <div className="salon-shell min-h-dvh bg-[#F7F3EC] text-[#1A2420]">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(900px_480px_at_10%_-10%,rgba(31,77,58,0.12),transparent_55%),radial-gradient(700px_400px_at_90%_0%,rgba(196,164,132,0.18),transparent_50%)]" />

      {/* Mobile / tablet top bar */}
      <header
        className="sticky top-0 z-30 flex items-center justify-between border-b border-[#1F4D3A]/10 bg-[#F7F3EC]/92 px-4 py-3 backdrop-blur-lg lg:hidden"
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
      >
        <div>
          <p className="font-[family-name:var(--font-display)] text-xl text-[#1F4D3A]">GlowSpa</p>
          <p className="text-xs text-[#5C6B63]">Spa & Salon · touch desk</p>
        </div>
        <Link
          href="/salon/billing"
          className="salon-touch-btn !min-h-10 !w-auto !px-4 !py-2 !text-sm bg-[#1F4D3A] text-[#F7F3EC]"
        >
          Quick bill
        </Link>
      </header>

      <div
        className={cn(
          'relative mx-auto flex max-w-7xl gap-6 px-3 md:px-5 lg:px-6',
          isBilling ? 'h-dvh max-h-dvh overflow-hidden py-2 md:py-3 lg:py-4' : 'py-4 md:py-6',
        )}
      >
        {/* Desktop sidebar */}
        <aside className="hidden w-60 shrink-0 lg:block">
          <div className="sticky top-6 overflow-hidden rounded-[1.75rem] border border-[#1F4D3A]/10 bg-white/70 shadow-[0_20px_60px_-40px_rgba(31,77,58,0.45)] backdrop-blur">
            <div className="border-b border-[#1F4D3A]/10 px-4 py-5">
              <p className="font-[family-name:var(--font-display)] text-2xl tracking-tight text-[#1F4D3A]">
                GlowSpa
              </p>
              <p className="mt-1 text-xs text-[#5C6B63]">Spa & Salon · front desk</p>
            </div>
            {nav}
          </div>
        </aside>

        <main
          className={cn(
            'flex min-h-0 min-w-0 flex-1 flex-col',
            isBilling ? 'overflow-hidden pb-0 lg:pb-0' : 'pb-salon-nav',
          )}
        >
          <SalonApiBanner />
          {children}
        </main>
      </div>

      <SalonBottomNav />
    </div>
  );
}
