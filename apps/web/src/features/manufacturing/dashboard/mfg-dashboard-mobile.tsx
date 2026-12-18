'use client';

import Link from 'next/link';
import {
  Boxes,
  Building2,
  Factory,
  Receipt,
  ScanLine,
  ShoppingCart,
  Truck,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { formatInr } from '@/lib/utils';
import { getMfgPermissions, mfgCan, mfgCanManageExpenses, mfgCanSelfAttendance, mfgCanGate } from '@/lib/mfg-permissions';
import { useMfgDashboard } from './queries/use-mfg-dashboard';

const M = '/m/manufacturing';

function ModuleCard({
  href,
  label,
  icon: Icon,
}: {
  href: string;
  label: string;
  icon: typeof Factory;
}) {
  return (
    <Link
      href={href}
      className="flex min-h-[5.5rem] flex-col items-center justify-center gap-2 rounded-2xl border border-stone-200 bg-white p-4 text-center shadow-sm active:scale-[0.98] transition-transform"
    >
      <Icon size={24} className="text-emerald-800" />
      <span className="text-sm font-semibold text-stone-900">{label}</span>
    </Link>
  );
}

function QuickAction({
  href,
  label,
  icon: Icon,
}: {
  href: string;
  label: string;
  icon: typeof Factory;
}) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white shadow-sm"
    >
      <Icon size={16} /> {label}
    </Link>
  );
}

export function MfgDashboardMobile() {
  const perms = getMfgPermissions();
  const { settings, stats, exceptions, sales, canSales, canFinance, dashboardQ } = useMfgDashboard();

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const modules = [
    { href: `${M}/hrm/employees`, label: 'HRM', icon: Building2, show: mfgCan('manufacture.hrm.read', perms) },
    { href: `${M}/sales`, label: 'Sales', icon: ShoppingCart, show: canSales },
    { href: `${M}/inventory`, label: 'Stock', icon: Boxes, show: mfgCan('inventory.stock.read', perms) || mfgCan('manufacture.read', perms) },
    { href: `${M}/gst`, label: 'GST', icon: Receipt, show: mfgCan('manufacture.ledger', perms) || mfgCan('manufacture.reports', perms) },
    { href: `${M}/expenses`, label: 'Expenses', icon: Wallet, show: mfgCanManageExpenses(perms) || canFinance },
    { href: `${M}/partners`, label: 'Partners', icon: Users, show: mfgCan('partner.read', perms) },
    { href: `${M}/production`, label: 'Production', icon: Factory, show: mfgCan('manufacture.production', perms) },
  ].filter((m) => m.show);

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm text-stone-500">{greeting}</p>
        <h2 className="text-2xl font-bold text-stone-900">{settings?.businessName ?? 'Manufacturing'}</h2>
        <p className="text-sm text-stone-500">Mobile command desk</p>
      </section>

      <section className="flex flex-wrap gap-2">
        {canSales ? <QuickAction href={`${M}/sales/new`} label="New sale" icon={ShoppingCart} /> : null}
        {mfgCanSelfAttendance(perms) ? <QuickAction href={`${M}/attendance`} label="Attendance" icon={UserCheck} /> : null}
        {mfgCanGate(perms) ? <QuickAction href={`${M}/gate`} label="Scan gate" icon={ScanLine} /> : null}
        {mfgCan('manufacture.grn', perms) || mfgCan('manufacture.po', perms) ? (
          <QuickAction href={`${M}/receiving`} label="Receive GRN" icon={Truck} />
        ) : null}
      </section>

      {modules.length ? (
        <section className="space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wide text-stone-500">Modules</h3>
          <div className="grid grid-cols-2 gap-3">
            {modules.map((m) => (
              <ModuleCard key={m.href} href={m.href} label={m.label} icon={m.icon} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="space-y-2">
        <h3 className="text-sm font-bold uppercase tracking-wide text-stone-500">Today&apos;s summary</h3>
        <div className="space-y-2">
          {canSales ? (
            <div className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white px-4 py-3 min-h-11">
              <span className="text-sm text-stone-600">Sales</span>
              <span className="font-bold text-emerald-900">{formatInr(Number(sales.todaySales ?? 0))}</span>
            </div>
          ) : null}
          <div className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white px-4 py-3 min-h-11">
            <span className="text-sm text-stone-600">Honey QC pending</span>
            <span className="font-bold text-stone-900">{stats?.honeyCansQuarantine ?? 0}</span>
          </div>
          <div className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white px-4 py-3 min-h-11">
            <span className="text-sm text-stone-600">Pending receiving</span>
            <span className="font-bold text-stone-900">{stats?.approvedPos ?? 0}</span>
          </div>
        </div>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-bold uppercase tracking-wide text-stone-500">Recent activity</h3>
        {dashboardQ.isLoading ? (
          <div className="h-20 animate-pulse rounded-2xl bg-stone-200/70" />
        ) : exceptions.length ? (
          <ul className="space-y-2">
            {exceptions.slice(0, 4).map((ex) => (
              <li key={ex.id} className="rounded-2xl border border-stone-200 bg-white px-4 py-3">
                <p className="text-sm font-semibold text-stone-900">{ex.title}</p>
                <p className="text-xs text-stone-500">{ex.detail}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-stone-500">No exceptions right now.</p>
        )}
      </section>
    </div>
  );
}
