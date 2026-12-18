'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Package,
  FolderTree,
  ShoppingBag,
  Ticket,
  Image as ImageIcon,
  Settings,
  Upload,
  FileSpreadsheet,
  Users,
  Truck,
  Factory,
  Megaphone,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getAdminToken } from '@/lib/api/admin';
import { getAdminRoles, getAdminStoreName, getPortalLoginUrl, getStoreSlug } from '@/lib/api/config';
import { logoutToPortal } from '@/lib/portal-routing';
import { themeIdForStore } from '@/lib/store-theme';
import { AdminOrderAlertsProvider } from '@/components/admin/admin-order-alerts-provider';
import { MobileAdminShell } from '@/components/admin/mobile-admin-shell';

const NAV_FULL = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/products', label: 'Products', icon: Package },
  { href: '/admin/publish', label: 'Publish ERP', icon: Upload },
  { href: '/admin/categories', label: 'Categories', icon: FolderTree },
  { href: '/admin/orders', label: 'Orders', icon: ShoppingBag },
  { href: '/admin/suppliers', label: 'Suppliers', icon: Factory },
  { href: '/admin/coupons', label: 'Coupons', icon: Ticket },
  { href: '/admin/banners', label: 'Banners', icon: ImageIcon },
  { href: '/admin/shipping', label: 'Shipping', icon: Truck },
  { href: '/admin/marketing', label: 'Marketing', icon: Megaphone },
  { href: '/admin/gst', label: 'GST / GSTR-1', icon: FileSpreadsheet },
  { href: '/admin/team', label: 'CA / Team', icon: Users },
  { href: '/admin/settings', label: 'Settings', icon: Settings },
];

const NAV_CA = [
  { href: '/admin/gst', label: 'GST / GSTR-1', icon: FileSpreadsheet },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const isLogin = pathname === '/admin/login';
  const roles = typeof window !== 'undefined' ? getAdminRoles() : [];
  const isCaOnly =
    roles.includes('ACCOUNTANT') && !roles.includes('TENANT_ADMIN');
  const storeSlug = typeof window !== 'undefined' ? getStoreSlug() : '';
  const themeId = themeIdForStore({ slug: storeSlug });
  const isCraftsAdmin = themeId === 'home-decor';
  const NAV = (isCaOnly ? NAV_CA : NAV_FULL).filter(
    (item) => !(isCraftsAdmin && item.href === '/admin/publish'),
  );

  useEffect(() => {
    if (isLogin) {
      setReady(true);
      return;
    }
    const token = getAdminToken();
    if (!token) {
      window.location.href = getPortalLoginUrl('admin');
      return;
    }
    if (isCaOnly && !pathname.startsWith('/admin/gst')) {
      router.replace('/admin/gst');
      return;
    }
    setReady(true);
  }, [isLogin, router, pathname, isCaOnly]);

  if (isLogin) return <>{children}</>;
  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--nc-paper,#FAF9F6)] text-[#6B6459]">
        Loading admin…
      </div>
    );
  }

  function logout() {
    logoutToPortal('admin');
  }

  const storeLabel =
    getAdminStoreName() ||
    (getStoreSlug() === 'drytuch' ? 'DryTuch' : getStoreSlug()) ||
    'Store';

  return (
    <AdminOrderAlertsProvider>
      <MobileAdminShell
        themeId={themeId}
        storeLabel={storeLabel}
        navItems={NAV}
        onLogout={logout}
        ownerName={getAdminStoreName() || 'Store Owner'}
      >
        {children}
      </MobileAdminShell>
    </AdminOrderAlertsProvider>
  );
}
