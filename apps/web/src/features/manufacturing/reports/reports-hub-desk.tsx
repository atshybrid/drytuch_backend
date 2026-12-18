'use client';

import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowRight,
  BarChart3,
  Building2,
  Camera,
  ClipboardList,
  FileText,
  PieChart,
  Receipt,
  ShieldCheck,
  Tag,
  TrendingUp,
  Truck,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { MfgCard, MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';

type ReportLink = {
  href: string;
  title: string;
  desc: string;
  icon: LucideIcon;
  accent?: 'emerald' | 'blue' | 'amber' | 'stone';
};

type ReportSection = {
  id: string;
  title: string;
  subtitle: string;
  items: ReportLink[];
};

const SECTIONS: ReportSection[] = [
  {
    id: 'compliance',
    title: 'Compliance & field',
    subtitle: 'Odometer photos · tools & hygiene · outlet discipline',
    items: [
      {
        href: '/manufacturing/reports/odometer',
        title: 'Odometer report',
        desc: 'Daily start/end km · missing vs submitted · photos · CSV & PDF',
        icon: Truck,
        accent: 'emerald',
      },
      {
        href: '/manufacturing/reports/hygiene-due',
        title: 'Tools & hygiene (due)',
        desc: 'Scheduled tasks — submitted vs missing by outlet',
        icon: ClipboardList,
        accent: 'amber',
      },
      {
        href: '/manufacturing/reports/hygiene-logs',
        title: 'Tools & hygiene (logs)',
        desc: 'Submission lines with notes and photo proof',
        icon: ClipboardList,
        accent: 'emerald',
      },
      {
        href: '/manufacturing/reports/fleet-km',
        title: 'Fleet km report',
        desc: 'Kilometres per vehicle-day from odometer',
        icon: Truck,
        accent: 'stone',
      },
      {
        href: '/manufacturing/reports/expenses',
        title: 'Expense report',
        desc: 'Expense lines by date · status · CSV export',
        icon: Wallet,
        accent: 'stone',
      },
      {
        href: '/manufacturing/reports/attendance',
        title: 'Attendance report',
        desc: 'Staff attendance · hours · check-in/out · CSV',
        icon: UserCheck,
        accent: 'blue',
      },
      {
        href: '/manufacturing/branches/reports/compliance',
        title: 'Compliance summary',
        desc: 'Branch KPIs · submission matrix · multi-sheet CSV',
        icon: Camera,
        accent: 'emerald',
      },
      {
        href: '/manufacturing/branches/compliance-desk',
        title: 'Place & compliance desk',
        desc: 'Live overdue counts — fleet, hygiene, premises, documents',
        icon: ClipboardList,
        accent: 'amber',
      },
      {
        href: '/manufacturing/fleet',
        title: 'Fleet & daily km',
        desc: 'Vehicle docs · odometer review · km reports',
        icon: Truck,
        accent: 'stone',
      },
    ],
  },
  {
    id: 'outlets',
    title: 'Retail & outlets',
    subtitle: 'Sales, discounts, incentives, network KPIs',
    items: [
      {
        href: '/manufacturing/branches/reports',
        title: 'Outlet sales report',
        desc: 'Bills by branch · GST · CSV export',
        icon: Receipt,
        accent: 'emerald',
      },
      {
        href: '/manufacturing/branches/reports/discounts',
        title: 'Discount report',
        desc: 'Coupons & manual discounts by outlet',
        icon: Tag,
        accent: 'stone',
      },
      {
        href: '/manufacturing/branches/reports/performance',
        title: 'Performance leaderboard',
        desc: 'Outlet ranking · bills · revenue · CSV',
        icon: TrendingUp,
        accent: 'emerald',
      },
      {
        href: '/manufacturing/branches/reports/tds',
        title: 'TDS (194H)',
        desc: 'Commission TDS by month · export',
        icon: FileText,
        accent: 'stone',
      },
      {
        href: '/manufacturing/branches/analytics',
        title: 'Network analytics',
        desc: 'Cross-outlet trends and KPIs',
        icon: BarChart3,
        accent: 'blue',
      },
      {
        href: '/manufacturing/branches/comparison',
        title: 'Branch comparison',
        desc: 'Side-by-side outlet metrics',
        icon: PieChart,
        accent: 'blue',
      },
      {
        href: '/manufacturing/branches/budget',
        title: 'Budget vs actual',
        desc: 'Planned vs real spend and sales',
        icon: Building2,
        accent: 'stone',
      },
    ],
  },
  {
    id: 'finance',
    title: 'Finance & tax',
    subtitle: 'GST, receivables, plant business summary',
    items: [
      {
        href: '/manufacturing/gst',
        title: 'GST returns (GSTR-1 / 2 / 3B)',
        desc: 'Outward · ITC · liability · portal CSV',
        icon: FileText,
        accent: 'blue',
      },
      {
        href: '/manufacturing/branches/filing',
        title: 'GST filing pack (outlets)',
        desc: 'Consolidated filing helpers · calendar',
        icon: ShieldCheck,
        accent: 'blue',
      },
      {
        href: '/manufacturing/reports/receivables',
        title: 'Due receivables',
        desc: 'Aging · filters · CSV export',
        icon: Wallet,
        accent: 'emerald',
      },
      {
        href: '/manufacturing/reports/business',
        title: 'Business summary',
        desc: 'Plant sales · expenses · collections · print & CSV',
        icon: PieChart,
        accent: 'emerald',
      },
      {
        href: '/manufacturing/purchase-gst',
        title: 'Purchase GST',
        desc: 'Inward GST and ITC view',
        icon: Receipt,
        accent: 'stone',
      },
    ],
  },
  {
    id: 'ops',
    title: 'Operations & intelligence',
    subtitle: 'Agent desk and planning',
    items: [
      {
        href: '/manufacturing/agent',
        title: 'Business agent',
        desc: 'Ask questions · export agent desk CSV',
        icon: TrendingUp,
        accent: 'emerald',
      },
      {
        href: '/manufacturing/branches/transfers/planner',
        title: 'Transfer planner',
        desc: 'Stock movement planning across outlets',
        icon: Truck,
        accent: 'stone',
      },
      {
        href: '/manufacturing/branches/partners',
        title: 'Partner scorecards',
        desc: 'Channel partner performance',
        icon: Building2,
        accent: 'stone',
      },
    ],
  },
];

const accentBorder: Record<NonNullable<ReportLink['accent']>, string> = {
  emerald: 'border-emerald-200 hover:border-emerald-300 bg-gradient-to-br from-emerald-50/50 to-white',
  blue: 'border-blue-200 hover:border-blue-300 bg-gradient-to-br from-blue-50/50 to-white',
  amber: 'border-amber-200 hover:border-amber-300 bg-gradient-to-br from-amber-50/50 to-white',
  stone: 'border-stone-200 hover:border-stone-300 bg-white',
};

const accentIcon: Record<NonNullable<ReportLink['accent']>, string> = {
  emerald: 'bg-emerald-100 text-emerald-800',
  blue: 'bg-blue-100 text-blue-800',
  amber: 'bg-amber-100 text-amber-900',
  stone: 'bg-stone-100 text-stone-700',
};

export function ReportsHubDesk() {
  return (
    <div className="space-y-10 pb-12">
      <MfgPageHeader
        eyebrow="Reports"
        title="Report center"
        subtitle="All manufacturing reports — compliance, outlets, finance, exports"
        breadcrumb={[{ label: 'Dashboard', href: '/manufacturing' }, { label: 'Reports' }]}
      />

      {SECTIONS.map((section) => (
        <section key={section.id} id={section.id} className="space-y-3 scroll-mt-24">
          <div>
            <h2 className="text-lg font-bold text-stone-900">{section.title}</h2>
            <p className="text-sm text-stone-600">{section.subtitle}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {section.items.map((item) => {
              const Icon = item.icon;
              const accent = item.accent ?? 'stone';
              return (
                <Link key={item.href} href={item.href} className="block group">
                  <MfgCard
                    padding="sm"
                    className={`h-full transition-colors ${accentBorder[accent]}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex gap-3 min-w-0">
                        <div className={`rounded-xl p-2.5 shrink-0 ${accentIcon[accent]}`}>
                          <Icon size={20} aria-hidden />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-stone-900 group-hover:text-emerald-900">
                            {item.title}
                          </p>
                          <p className="text-xs text-stone-600 mt-1 leading-relaxed">{item.desc}</p>
                        </div>
                      </div>
                      <ArrowRight
                        size={16}
                        className="text-stone-400 shrink-0 mt-1 group-hover:translate-x-0.5 group-hover:text-emerald-700 transition-transform"
                        aria-hidden
                      />
                    </div>
                  </MfgCard>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
