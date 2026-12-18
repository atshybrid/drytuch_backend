'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  Package,
  ShoppingBag,
  X,
  Bell,
  LogOut,
  LayoutGrid,
  ExternalLink,
  type LucideIcon,
} from 'lucide-react';
import { AdminPwaInstall } from '@/components/admin/admin-pwa-install';
import { AdminUpdateBanner } from '@/components/admin/admin-update-banner';
import { useAdminOrderAlertsContext } from '@/components/admin/admin-order-alerts-provider';
import { ADMIN_THEME, adminBrandSlug } from '@/lib/admin-theme';
import type { StoreThemeId } from '@/lib/store-theme';
import { cn } from '@/lib/utils';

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
  '/admin/team': 'CA / Team',
  '/admin/settings': 'Settings',
  '/admin/publish': 'Publish ERP',
};

const BOTTOM_NAV: Array<{ href: string; label: string; icon: LucideIcon }> = [
  { href: '/admin', label: 'Home', icon: LayoutDashboard },
  { href: '/admin/orders', label: 'Orders', icon: ShoppingBag },
  { href: '/admin/products', label: 'Products', icon: Package },
];
const TAB_HREFS = new Set(BOTTOM_NAV.map((t) => t.href));
const ALERT_DISMISS_KEY = 'adm_alert_prompt_dismissed';

function isActive(pathname: string, href: string) {
  return href === '/admin' ? pathname === '/admin' : pathname.startsWith(href);
}

function pageTitle(pathname: string) {
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname];
  const match = Object.keys(PAGE_TITLES)
    .filter((k) => k !== '/admin')
    .find((k) => pathname.startsWith(k));
  return match ? PAGE_TITLES[match] : 'Admin';
}

function applyAdminThemeVars(themeId: StoreThemeId) {
  const t = ADMIN_THEME[themeId];
  const root = document.documentElement;
  root.setAttribute('data-admin-theme', themeId);
  root.style.setProperty('--nc-paper', t.paper);
  root.style.setProperty('--nc-panel', t.panel);
  root.style.setProperty('--nc-ink', t.ink);
  root.style.setProperty('--nc-ink-soft', t.inkSoft);
  root.style.setProperty('--nc-ochre', t.accent);
  root.style.setProperty('--nc-ochre-deep', t.accentDeep);
  root.style.setProperty('--nc-line', t.line);
  root.style.setProperty('--nc-green', t.green);
  root.style.setProperty('--nc-green-bg', t.greenBg);
  root.style.setProperty('--nc-red', t.red);
  root.style.setProperty('--nc-red-bg', t.redBg);
  root.style.setProperty('--adm-accent', t.accent);
  root.style.setProperty('--adm-ink', t.ink);
  root.style.setProperty('--adm-paper', t.paper);
  root.style.setProperty('--adm-line', t.line);
  root.style.setProperty('--adm-ink-soft', t.inkSoft);
  root.style.setProperty('--adm-accent-deep', t.accentDeep);
  const themeMeta = document.querySelector('meta[name="theme-color"][data-adm-admin]');
  if (themeMeta) themeMeta.setAttribute('content', t.sidebarBg);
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
    <Link href={item.href} onClick={onNavigate} className={cn('nc-sb-link', active && 'active')}>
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

export function MobileAdminShell({
  themeId,
  storeLabel,
  navItems,
  children,
  onLogout,
  ownerName = 'Admin',
}: {
  themeId: StoreThemeId;
  storeLabel: string;
  navItems: NavItem[];
  children: ReactNode;
  onLogout: () => void;
  ownerName?: string;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [alertDismissed, setAlertDismissed] = useState(true);
  useEffect(() => {
    setAlertDismissed(localStorage.getItem(ALERT_DISMISS_KEY) === '1');
  }, []);
  // Close the More sheet whenever the screen changes.
  useEffect(() => setMenuOpen(false), [pathname]);
  const { unpaidCount, browserOk, enableBrowserNotifications } = useAdminOrderAlertsContext();
  const brandSlug = adminBrandSlug(storeLabel);
  const sidebarBg = ADMIN_THEME[themeId].sidebarBg;

  useEffect(() => {
    applyAdminThemeVars(themeId);
    const manifest = document.querySelector('link[rel="manifest"][data-adm-admin]');
    if (!manifest) {
      const link = document.createElement('link');
      link.rel = 'manifest';
      link.href = '/admin-manifest.webmanifest';
      link.setAttribute('data-adm-admin', '1');
      document.head.appendChild(link);
    }
    return () => {
      document.documentElement.removeAttribute('data-admin-theme');
    };
  }, [themeId]);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    if (sessionStorage.getItem('admin_push_prompted')) return;
    if (typeof Notification === 'undefined') return;
    if (Notification.permission !== 'default') return;
    sessionStorage.setItem('admin_push_prompted', '1');
    const t = setTimeout(() => void enableBrowserNotifications(), 1500);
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

  const avatarLetter = (ownerName[0] || storeLabel[0] || 'A').toUpperCase();
  const title = pageTitle(pathname);
  const hasAlertBadge = unpaidCount > 0 || !browserOk;

  return (
    <div className="font-sans antialiased">
      <div className="nc-admin-shell">
        <aside className="nc-sidebar" style={{ background: sidebarBg }}>
          <Link href="/admin" className="nc-sb-logo">
            {brandSlug}
            <span className="dot">.</span>admin
          </Link>
          <nav className="flex flex-1 flex-col gap-0.5">
            {primaryNav.map((item) => {
              const active =
                item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
              return (
                <NavLink
                  key={item.href}
                  item={item}
                  active={active}
                  badge={item.href === '/admin/orders' ? unpaidCount : 0}
                />
              );
            })}
            {manageNav.length > 0 ? (
              <>
                <div className="nc-sb-section">Manage</div>
                {manageNav.map((item) => (
                  <NavLink key={item.href} item={item} active={pathname.startsWith(item.href)} />
                ))}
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
            <div className="flex items-center gap-2 sm:gap-3">
              <Link
                href="/"
                className="hidden text-[0.78rem] text-[var(--nc-ink-soft)] hover:text-[var(--nc-ochre)] sm:block"
              >
                View store →
              </Link>
              <AdminPwaInstall className="nc-btn-outline hidden items-center gap-1.5 sm:inline-flex" />
              <button
                type="button"
                className="nc-icon-btn"
                aria-label="Order alerts"
                onClick={() => void enableBrowserNotifications()}
              >
                <Bell size={16} />
                {hasAlertBadge ? <span className="nc-dot-badge" /> : null}
              </button>
              <button
                type="button"
                className="nc-btn-outline hidden sm:inline-flex"
                onClick={onLogout}
              >
                Log out
              </button>
            </div>
          </header>

          <div className="nc-mobile-header">
            <Link
              href="/admin"
              className="nc-sb-logo adm-appbar-brand"
              aria-label={`${storeLabel} admin home`}
            >
              {brandSlug}
              <span className="dot">.</span>admin
            </Link>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className="nc-icon-btn"
                aria-label={hasAlertBadge ? 'Order alerts (needs attention)' : 'Order alerts'}
                onClick={() => void enableBrowserNotifications()}
              >
                <Bell size={18} />
                {hasAlertBadge ? <span className="nc-dot-badge" /> : null}
              </button>
            </div>
          </div>

          <AdminUpdateBanner />

          {!browserOk && !alertDismissed ? (
            <div className="adm-alert-strip" role="status">
              <Bell size={16} className="shrink-0" />
              <span className="min-w-0 flex-1">Get a ping on your phone for every new order.</span>
              <button
                type="button"
                className="adm-alert-strip-btn"
                onClick={() => void enableBrowserNotifications()}
              >
                Turn on
              </button>
              <button
                type="button"
                aria-label="Dismiss"
                className="p-1 opacity-60"
                onClick={() => {
                  localStorage.setItem(ALERT_DISMISS_KEY, '1');
                  setAlertDismissed(true);
                }}
              >
                <X size={16} />
              </button>
            </div>
          ) : null}

          {menuOpen ? (
            <div className="adm-sheet-wrap" role="dialog" aria-modal="true" aria-label="More">
              <button
                type="button"
                className="adm-sheet-scrim"
                aria-label="Close"
                onClick={() => setMenuOpen(false)}
              />
              <div className="adm-sheet">
                <div className="adm-sheet-grabber" aria-hidden />
                <div className="mb-3 flex items-center gap-3 px-1">
                  <div className="nc-avatar" style={{ width: 40, height: 40 }}>
                    {avatarLetter}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[0.95rem] font-semibold">{ownerName}</div>
                    <div className="truncate text-[0.78rem] text-[var(--nc-ink-soft)]">
                      {storeLabel}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="nc-icon-btn"
                    aria-label="Close"
                    onClick={() => setMenuOpen(false)}
                  >
                    <X size={18} />
                  </button>
                </div>
                <nav className="adm-sheet-grid">
                  {navItems
                    .filter((item) => !TAB_HREFS.has(item.href))
                    .map((item) => {
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={cn(
                            'adm-sheet-tile',
                            isActive(pathname, item.href) && 'active',
                          )}
                        >
                          <Icon size={22} />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                </nav>
                <ul className="adm-group mt-3">
                  <li>
                    <Link href="/" className="adm-row">
                      <ExternalLink size={18} className="text-[var(--nc-ink-soft)]" />
                      <span className="flex-1">Open my store</span>
                    </Link>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={onLogout}
                      className="adm-row w-full text-left text-[var(--nc-red)]"
                    >
                      <LogOut size={18} />
                      <span className="flex-1">Log out</span>
                    </button>
                  </li>
                </ul>
                <AdminPwaInstall className="nc-btn-ochre mt-3 inline-flex w-full items-center justify-center gap-2" />
              </div>
            </div>
          ) : null}

          <main className="nc-content">{children}</main>
        </div>
      </div>

      <nav className="nc-bottom-nav" aria-label="Admin navigation">
        {BOTTOM_NAV.map((item) => {
          const active = isActive(pathname, item.href) && !menuOpen;
          const Icon = item.icon;
          const badge = item.href === '/admin/orders' && unpaidCount > 0 ? unpaidCount : 0;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn('nc-bn-item relative', active && 'active')}
            >
              <span className="nc-bn-ic">
                <Icon size={21} />
                {badge > 0 ? (
                  <span className="adm-tab-badge">{badge > 99 ? '99+' : badge}</span>
                ) : null}
              </span>
              {item.label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-expanded={menuOpen}
          className={cn(
            'nc-bn-item relative',
            (menuOpen || ![...TAB_HREFS].some((h) => isActive(pathname, h))) && 'active',
          )}
        >
          <span className="nc-bn-ic">
            <LayoutGrid size={21} />
          </span>
          More
        </button>
      </nav>

      {!browserOk ? (
        <div className="fixed bottom-4 right-4 z-[90] hidden max-w-sm rounded-lg border border-[var(--nc-ochre)] bg-[var(--nc-panel)] p-3 shadow-lg  min-[981px]:block">
          <p className="text-[0.82rem] font-semibold">Enable push notifications</p>
          <p className="mt-1 text-[0.75rem] text-[var(--nc-ink-soft)]">
            Order alerts even when the app is closed.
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
