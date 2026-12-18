'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Building2,
  Factory,
  CreditCard,
  Shield,
  Package,
  Database,
  LayoutDashboard,
  LogOut,
  Menu,
  X,
  Plus,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { clearPlatformToken, getPlatformToken, platformApi } from '@/lib/api/platform';
import { logoutToPortal } from '@/lib/portal-routing';
import { getPortalLoginUrl } from '@/lib/api/config';
import { cn } from '@/lib/utils';

const NAV = [
  { href: '/superadmin', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/superadmin/tenants', label: 'Tenants', icon: Building2 },
  { href: '/superadmin/industries', label: 'Industries', icon: Factory },
  { href: '/superadmin/plans', label: 'Plans & Billing', icon: CreditCard },
  { href: '/superadmin/roles', label: 'Roles & Access', icon: Shield },
  { href: '/superadmin/catalog', label: 'Global Catalog', icon: Package },
  { href: '/superadmin/masters', label: 'Master Data', icon: Database },
];

export default function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const isLogin = pathname === '/superadmin/login';

  useEffect(() => {
    if (isLogin) {
      setReady(true);
      return;
    }
    if (!getPlatformToken()) {
      window.location.href = getPortalLoginUrl();
      return;
    }
    // Reject tenant tokens mistakenly stored as platform
    platformApi
      .profile()
      .then((profile) => {
        const userType = String(
          (profile as { userType?: string }).userType ?? '',
        ).toUpperCase();
        if (userType && userType !== 'PLATFORM') {
          clearPlatformToken();
          toast.error('Super Admin access only — use /login for store accounts');
          router.replace(getPortalLoginUrl());
          return;
        }
        setReady(true);
      })
      .catch(() => {
        clearPlatformToken();
        window.location.href = getPortalLoginUrl();
      });
  }, [isLogin, router, pathname]);

  if (isLogin) return <>{children}</>;
  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-500">
        Loading SuperAdmin…
      </div>
    );
  }

  function logout() {
    logoutToPortal();
  }

  const nav = (
    <nav className="flex flex-col gap-1 p-3">
      {NAV.map((item) => {
        const active = item.exact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            className={cn(
              'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
              active
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100',
            )}
          >
            <Icon size={18} />
            {item.label}
          </Link>
        );
      })}
      <Link
        href="/superadmin/tenants/new"
        onClick={() => setOpen(false)}
        className="mt-2 flex items-center gap-3 rounded-xl border border-dashed border-slate-300 px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        <Plus size={18} />
        New tenant
      </Link>
      <button
        type="button"
        onClick={logout}
        className="mt-4 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50"
      >
        <LogOut size={18} />
        Log out
      </button>
    </nav>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="flex min-h-screen">
        <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white md:block">
          <div className="border-b border-slate-200 px-5 py-5">
            <Link href="/superadmin" className="text-lg font-semibold text-slate-900">
              Gumasta SuperAdmin
            </Link>
            <p className="mt-1 text-xs text-slate-500">Multi-industry platform</p>
          </div>
          {nav}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
            <button type="button" onClick={() => setOpen(true)} className="rounded-lg p-2">
              <Menu size={20} />
            </button>
            <span className="font-semibold text-slate-900">SuperAdmin</span>
            <span className="w-9" />
          </header>

          {open && (
            <div className="fixed inset-0 z-50 md:hidden">
              <button
                type="button"
                className="absolute inset-0 bg-black/40"
                onClick={() => setOpen(false)}
                aria-label="Close"
              />
              <div className="absolute left-0 top-0 h-full w-64 bg-white shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4">
                  <span className="font-semibold">Menu</span>
                  <button type="button" onClick={() => setOpen(false)}>
                    <X size={20} />
                  </button>
                </div>
                {nav}
              </div>
            </div>
          )}

          <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
        </div>
      </div>
    </div>
  );
}
