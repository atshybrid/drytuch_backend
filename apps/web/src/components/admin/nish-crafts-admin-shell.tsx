'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  Package,
  ShoppingBag,
  Settings,
  Menu,
  X,
  Bell,
  LogOut,
  FolderTree,
  Ticket,
  Image as ImageIcon,
  Truck,
  Users,
  FileSpreadsheet,
  Factory,
  Upload,
  type LucideIcon,
} from 'lucide-react';
import { Archivo, Inter, IBM_Plex_Mono } from 'next/font/google';
import { useAdminOrderAlertsContext } from '@/components/admin/admin-order-alerts-provider';
import { cn } from '@/lib/utils';

const archivo = Archivo({ subsets: ['latin'], weight: ['600', '700', '800'], variable: '--font-archivo' });
const inter = Inter({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-inter' });
const ibmMono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-ibm-mono' });

type NavItem = { href: string; label: string; icon: LucideIcon };

const PAGE_TITLES: Record<string, string> = {
  '/admin': 'Dashboard',
  '/admin/orders': 'All Orders',
  '/admin/products': 'Products',
  '/admin/categories': 'Categories',
  '/admin/coupons': 'Coupons',
  '/admin/banners': 'Banners',
  '/admin/shipping': 'Shipping',
  '/admin/suppliers': 'Suppliers',
  '/admin/gst': 'GST / GSTR-1',
  '/admin/marketing': 'Marketing',
  '/admin/team': 'CA / Team',
  '/admin/settings': 'Settings',
  '/admin/publish': 'Publish ERP',
};

const BOTTOM_NAV: Array<{ href: string; label: string; icon: LucideIcon }> = [
  { href: '/admin', label: 'Home', icon: LayoutDashboard },
  { href: '/admin/orders', label: 'Orders', icon: ShoppingBag },
  { href: '/admin/products', label: 'Products', icon: Package },
  { href: '/admin/settings', label: 'Settings', icon: Settings },
];

function pageTitle(pathname: string) {
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname];
  const match = Object.keys(PAGE_TITLES)
    .filter((k) => k !== '/admin')
    .find((k) => pathname.startsWith(k));
  return match ? PAGE_TITLES[match] : 'Admin';
}

function NavLink({
  item,
  active,
  onNavigate,
  badge,
}: {
  item: NavItem;
  active: boolean;
  onNavigate?: () => void;
  badge?: number;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      className={cn('nc-sb-link', active && 'active')}
    >
      <Icon size={18} className="shrink-0 opacity-80" />
      <span className="flex-1">{item.label}</span>
      {badge && badge > 0 ? (
        <span className="min-w-5 rounded-full bg-red-500 px-1.5 py-0.5 text-center text-[10px] font-bold text-white">
          {badge}
        </span>
      ) : null}
    </Link>
  );
}

export function NishCraftsAdminShell({
  storeLabel,
  navItems,
  children,
  onLogout,
  ownerName = 'Admin',
}: {
  storeLabel: string;
  navItems: NavItem[];
  children: ReactNode;
  onLogout: () => void;
  ownerName?: string;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const {
    unpaidCount,
    browserOk,
    enabled,
    enableBrowserNotifications,
  } = useAdminOrderAlertsContext();

  useEffect(() => {
    document.documentElement.setAttribute('data-admin-theme', 'nish-crafts');
    const manifest = document.querySelector('link[rel="manifest"][data-nc-admin]');
    if (!manifest) {
      const link = document.createElement('link');
      link.rel = 'manifest';
      link.href = '/nish-admin-manifest.webmanifest';
      link.setAttribute('data-nc-admin', '1');
      document.head.appendChild(link);
    }
    let themeMeta = document.querySelector('meta[name="theme-color"][data-nc-admin]');
    if (!themeMeta) {
      themeMeta = document.createElement('meta');
      themeMeta.setAttribute('name', 'theme-color');
      themeMeta.setAttribute('content', '#181614');
      themeMeta.setAttribute('data-nc-admin', '1');
      document.head.appendChild(themeMeta);
    }
    return () => {
      document.documentElement.removeAttribute('data-admin-theme');
    };
  }, []);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    const prompted = sessionStorage.getItem('nc_push_prompted');
    if (prompted) return;
    if (typeof Notification === 'undefined') return;
    if (Notification.permission !== 'default') return;
    sessionStorage.setItem('nc_push_prompted', '1');
    const t = setTimeout(() => void enableBrowserNotifications(), 1200);
    return () => clearTimeout(t);
  }, [enableBrowserNotifications]);

  const primaryHrefs = new Set([
    '/admin',
    '/admin/orders',
    '/admin/products',
    '/admin/categories',
    '/admin/settings',
  ]);
  const primaryNav = navItems.filter((n) => primaryHrefs.has(n.href));
  const manageNav = navItems.filter((n) => !primaryHrefs.has(n.href));

  const avatarLetter = (ownerName[0] || storeLabel[0] || 'N').toUpperCase();
  const title = pageTitle(pathname);
  const hasAlertBadge = unpaidCount > 0 || !browserOk;

  return (
    <div className={cn(archivo.variable, inter.variable, ibmMono.variable)}>
      <div className="nc-admin-shell">
        <aside className="nc-sidebar">
          <Link href="/admin" className="nc-sb-logo">
            nish<span className="dot">.</span>admin
          </Link>
          <nav className="flex flex-1 flex-col gap-0.5">
            {primaryNav.map((item) => {
              const active =
                item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
              const badge = item.href === '/admin/orders' ? unpaidCount : 0;
              return (
                <NavLink
                  key={item.href}
                  item={item}
                  active={active}
                  badge={badge}
                />
              );
            })}
            {manageNav.length > 0 ? (
              <>
                <div className="nc-sb-section">Manage</div>
                {manageNav.map((item) => {
                  const active = pathname.startsWith(item.href);
                  return <NavLink key={item.href} item={item} active={active} />;
                })}
              </>
            ) : null}
          </nav>
          <div className="nc-sb-foot">
            <div className="nc-avatar">{avatarLetter}</div>
            <div>
              <div className="text-[0.84rem] font-semibold">{ownerName}</div>
              <div className="text-[0.7rem] text-white/50">{storeLabel}</div>
            </div>
          </div>
        </aside>

        <div className="nc-main">
          <header className="nc-topbar">
            <div className="nc-topbar-title">{title}</div>
            <div className="flex items-center gap-3">
              <Link href="/" className="text-[0.78rem] text-[var(--nc-ink-soft)] hover:text-[var(--nc-ochre)]">
                View store →
              </Link>
              <button
                type="button"
                className="nc-icon-btn"
                aria-label="Order alerts"
                onClick={() => void enableBrowserNotifications()}
              >
                <Bell size={16} />
                {hasAlertBadge ? <span className="nc-dot-badge" /> : null}
              </button>
              <button type="button" className="nc-btn-outline" onClick={onLogout}>
                Log out
              </button>
            </div>
          </header>

          <div className="nc-mobile-header">
            <div className="nc-sb-logo" style={{ padding: 0 }}>
              nish<span className="dot">.</span>admin
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="nc-icon-btn"
                aria-label="Menu"
                onClick={() => setMenuOpen(true)}
              >
                <Menu size={18} />
              </button>
              <button
                type="button"
                className="nc-icon-btn"
                aria-label="Notifications"
                onClick={() => void enableBrowserNotifications()}
              >
                <Bell size={16} />
                {hasAlertBadge ? <span className="nc-dot-badge" /> : null}
              </button>
              <div className="nc-avatar" style={{ width: 30, height: 30, fontSize: '0.72rem' }}>
                {avatarLetter}
              </div>
            </div>
          </div>

          {menuOpen ? (
            <div className="fixed inset-0 z-[110] md:hidden">
              <button
                type="button"
                className="absolute inset-0 bg-black/40"
                aria-label="Close menu"
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute left-0 top-0 flex h-full w-[min(280px,88vw)] flex-col bg-[var(--nc-ink)] p-4 text-[var(--nc-paper)]">
                <div className="mb-4 flex items-center justify-between">
                  <span className="nc-sb-logo" style={{ padding: 0 }}>Menu</span>
                  <button type="button" onClick={() => setMenuOpen(false)} aria-label="Close">
                    <X size={22} />
                  </button>
                </div>
                <nav className="flex flex-col gap-1">
                  {navItems.map((item) => {
                    const active =
                      item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
                    return (
                      <NavLink
                        key={item.href}
                        item={item}
                        active={active}
                        onNavigate={() => setMenuOpen(false)}
                        badge={item.href === '/admin/orders' ? unpaidCount : 0}
                      />
                    );
                  })}
                  <button
                    type="button"
                    onClick={onLogout}
                    className="nc-sb-link mt-4 text-red-300"
                  >
                    <LogOut size={18} />
                    Log out
                  </button>
                </nav>
              </div>
            </div>
          ) : null}

          <main className="nc-content">{children}</main>
        </div>
      </div>

      <nav className="nc-bottom-nav" aria-label="Admin navigation">
        {BOTTOM_NAV.map((item) => {
          const active =
            item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn('nc-bn-item', active && 'active')}
            >
              <span className="nc-bn-ic">
                <Icon size={20} />
              </span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      {!browserOk ? (
        <div className="fixed bottom-[calc(var(--nc-bottomnav-h)+8px)] left-4 right-4 z-[90] rounded-lg border border-[var(--nc-ochre)] bg-[var(--nc-panel)] p-3 shadow-lg md:bottom-4 md:left-auto md:right-4 md:max-w-sm">
          <p className="text-[0.82rem] font-semibold">Enable push notifications</p>
          <p className="mt-1 text-[0.75rem] text-[var(--nc-ink-soft)]">
            Get order alerts even when the admin app is closed.
          </p>
          <button
            type="button"
            className="nc-btn-ochre mt-2 w-full"
            onClick={() => void enableBrowserNotifications()}
          >
            Turn on alerts
          </button>
        </div>
      ) : null}
    </div>
  );
}

export const NISH_CRAFTS_NAV_ICONS = {
  LayoutDashboard,
  Package,
  Upload,
  FolderTree,
  ShoppingBag,
  Factory,
  Ticket,
  ImageIcon,
  Truck,
  FileSpreadsheet,
  Users,
  Settings,
};
