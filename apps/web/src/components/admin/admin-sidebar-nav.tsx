'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { LucideIcon } from 'lucide-react';
import { LogOut } from 'lucide-react';
import { useAdminOrderAlertsContext } from '@/components/admin/admin-order-alerts-provider';
import { cn } from '@/lib/utils';

type NavItem = { href: string; label: string; icon: LucideIcon };

export function AdminSidebarNav({
  items,
  onNavigate,
  onLogout,
}: {
  items: NavItem[];
  onNavigate?: () => void;
  onLogout: () => void;
}) {
  const pathname = usePathname();
  const { unpaidCount } = useAdminOrderAlertsContext();

  return (
    <nav className="flex flex-col gap-1 p-3">
      {items.map((item) => {
        const active =
          item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
        const Icon = item.icon;
        const badge = item.href === '/admin/orders' && unpaidCount > 0 ? unpaidCount : 0;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
              active
                ? 'bg-forest text-sand'
                : 'text-ink/70 hover:bg-forest/10 hover:text-forest',
            )}
          >
            <Icon size={18} />
            <span className="flex-1">{item.label}</span>
            {badge > 0 ? (
              <span
                className={cn(
                  'min-w-5 rounded-full px-1.5 py-0.5 text-center text-[10px] font-bold',
                  active ? 'bg-sand text-forest' : 'bg-amber-500 text-white',
                )}
              >
                {badge}
              </span>
            ) : null}
          </Link>
        );
      })}
      <button
        type="button"
        onClick={onLogout}
        className="mt-4 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-danger hover:bg-danger/5"
      >
        <LogOut size={18} />
        Log out
      </button>
    </nav>
  );
}
