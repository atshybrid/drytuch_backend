'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { cn } from '@/lib/utils';

const HRM_LINKS = [
  { href: '/manufacturing/hrm/employees', label: 'People', deskTab: null },
  { href: '/manufacturing/hrm/attendance', label: 'Attendance', deskTab: null },
  { href: '/manufacturing/hrm/incentives', label: 'Incentives', deskTab: null },
  { href: '/manufacturing/hrm?tab=leave', label: 'Leave', deskTab: 'leave' },
  { href: '/manufacturing/hrm/payroll', label: 'Payroll', deskTab: null },
  {
    href: '/manufacturing/hrm/exit',
    label: 'Resignation & F&F',
    deskTab: null,
  },
  { href: '/manufacturing/hrm/settings', label: 'HR settings', deskTab: null },
  { href: '/manufacturing/hrm?tab=masters', label: 'HR setup', deskTab: 'masters' },
  { href: '/manufacturing/branches/staff/pending', label: 'Approvals', deskTab: null },
] as const;

export function HrmSubNav() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentDeskTab = searchParams.get('tab') ?? 'masters';

  return (
    <nav
      className="flex flex-wrap gap-1.5 rounded-2xl border border-white/70 bg-white/55 backdrop-blur-md p-1.5 shadow-sm ring-1 ring-stone-900/[0.04]"
      aria-label="HR sections"
    >
      {HRM_LINKS.map((link) => {
        const active = link.deskTab
          ? pathname === '/manufacturing/hrm' && currentDeskTab === link.deskTab
          : pathname === link.href || pathname.startsWith(`${link.href}/`);

        return (
          <Link
            key={link.href}
            href={link.href}
            className={cn(
              'rounded-xl px-3.5 py-2 text-sm font-semibold transition-all',
              active
                ? 'bg-gradient-to-r from-emerald-700 to-teal-700 text-white shadow-md shadow-emerald-900/15'
                : 'text-stone-600 hover:bg-white/90 hover:text-stone-900',
            )}
            aria-current={active ? 'page' : undefined}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
