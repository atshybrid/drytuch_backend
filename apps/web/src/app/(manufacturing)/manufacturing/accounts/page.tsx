'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Building2,
  Receipt,
  Scale,
  Store,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr, cn } from '@/lib/utils';
import { monthRange } from '@/components/manufacturing/mfg-finance-utils';
import { getMfgPermissions, mfgCan, mfgCanAccessExpenses, mfgCanAccessIncome, mfgCanFinance } from '@/lib/mfg-permissions';
import { MfgRoleGate } from '@/components/manufacturing/mfg-role-gate';
import { MfgLegalEntityScopeBar, useMfgFinanceLegalEntity } from '@/components/manufacturing/mfg-legal-entity-scope-bar';
import {
  MfgCard,
  MfgField,
  MfgInput,
  MfgInlineError,
  MfgKpiGrid,
  MfgPageHeader,
} from '@/components/manufacturing/manufacturing-ui';

const QUICK_LINKS = [
  {
    href: '/manufacturing/expenses',
    label: 'Expenses',
    hint: 'Record & approve bills',
    icon: Receipt,
  },
  {
    href: '/manufacturing/accounts/income',
    label: 'Other income',
    hint: 'Scrap, subsidy, misc',
    icon: TrendingUp,
  },
  {
    href: '/manufacturing/accounts/company-cash',
    label: 'Company cash & bank',
    hint: 'HQ cash + all bank balances',
    icon: Building2,
  },
  {
    href: '/manufacturing/accounts/branch-desk',
    label: 'Branch daily desk',
    hint: 'Sales, expenses & branch cash (manager + billers)',
    icon: Store,
  },
  {
    href: '/manufacturing/accounts/branch-day-book',
    label: 'Branch day book',
    hint: 'One branch · one day — items, invoices, GST, in/out, month rent & incentive',
    icon: BookOpen,
  },
  {
    href: '/manufacturing/accounts/day-book',
    label: 'Day book',
    hint: 'Cash in / out register',
    icon: BookOpen,
  },
  {
    href: '/manufacturing/accounts/receipts',
    label: 'Receipts',
    hint: 'Posted collections & income',
    icon: ArrowDownLeft,
  },
  {
    href: '/manufacturing/accounts/payments',
    label: 'Payments',
    hint: 'Expenses & money out',
    icon: ArrowUpRight,
  },
  {
    href: '/manufacturing/accounts/bank-accounts',
    label: 'Bank accounts',
    hint: 'Company accounts & branch links',
    icon: Wallet,
  },
  {
    href: '/manufacturing/accounts/cash-transfers',
    label: 'Cash deposits',
    hint: 'Approve branch cash → bank',
    icon: Wallet,
  },
  {
    href: '/manufacturing/accounts/branch-cash',
    label: 'Branch cash',
    hint: 'Manager safe · billers · ledger IN/OUT',
    icon: Wallet,
  },
  {
    href: '/manufacturing/accounts/cash-examination',
    label: 'Cash examination',
    hint: 'Employee dispute — date range + PDF',
    icon: Scale,
  },
  {
    href: '/manufacturing/accounts/voucher',
    label: 'Record voucher',
    hint: 'Manual receipt / payment',
    icon: Receipt,
  },
  {
    href: '/manufacturing/ledger',
    label: 'Partner ledger',
    hint: 'B2B receivables & payables',
    icon: Wallet,
  },
];

export default function AccountsOverviewPage() {
  const perms = getMfgPermissions();
  const canFinance = mfgCanFinance(perms);
  const quickLinks = QUICK_LINKS.filter((item) => {
    if (item.href === '/manufacturing/expenses') return mfgCanAccessExpenses(perms);
    if (item.href === '/manufacturing/accounts/income') return mfgCanAccessIncome(perms);
    if (item.href === '/manufacturing/accounts/company-cash') return mfgCan('manufacture.ledger', perms);
    if (item.href === '/manufacturing/accounts/branch-desk') {
      return mfgCan('manufacture.ledger', perms) || mfgCan('manufacture.reports', perms);
    }
    if (item.href === '/manufacturing/accounts/day-book') return mfgCan('manufacture.ledger', perms);
    if (item.href === '/manufacturing/accounts/receipts') return mfgCan('manufacture.ledger', perms);
    if (item.href === '/manufacturing/accounts/payments') return mfgCan('manufacture.ledger', perms);
    if (item.href === '/manufacturing/accounts/bank-accounts') return mfgCanFinance(perms);
    if (item.href === '/manufacturing/accounts/cash-transfers') return mfgCanFinance(perms);
    if (item.href === '/manufacturing/accounts/branch-cash') return mfgCan('manufacture.ledger', perms);
    if (item.href === '/manufacturing/accounts/cash-examination') {
      return mfgCan('manufacture.ledger', perms) || mfgCan('manufacture.reports', perms);
    }
    if (item.href === '/manufacturing/accounts/voucher') return mfgCanFinance(perms) || mfgCan('manufacture.branch.manage', perms);
    if (item.href === '/manufacturing/ledger') return mfgCan('manufacture.ledger', perms);
    return true;
  });
  const { effectiveEntityId } = useMfgFinanceLegalEntity();
  const { from, to } = monthRange();
  const [period, setPeriod] = useState({ from, to });

  const pnlQ = useQuery({
    queryKey: ['mfg-pnl', period, effectiveEntityId],
    queryFn: () => manufacturingApi.profitAndLoss(period.from, period.to, effectiveEntityId),
  });

  const salesQ = useQuery({
    queryKey: ['mfg-sales-dash'],
    queryFn: manufacturingApi.salesDashboard,
  });

  const pnl = pnlQ.data as {
    revenue?: { sales?: number; otherIncome?: number; total?: number };
    expenses?: { operating?: number; cogs?: number };
    profit?: { netProfit?: number; operatingProfit?: number };
    tax?: { netGstPayable?: number };
    cash?: { balances?: Array<{ account: string; balance: number }> };
  } | undefined;

  const sales = salesQ.data ?? {};

  return (
    <MfgRoleGate allowed={canFinance}>
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="Accounts"
        title="Finance overview"
        subtitle="Profit, cash position & quick links — separate from sales desk"
        breadcrumb={[{ label: 'Dashboard', href: '/manufacturing' }, { label: 'Accounts' }]}
      />

      <MfgLegalEntityScopeBar hint="Pick a GST company — KPIs and links below follow this entity where tagged." />

      <MfgCard padding="sm" className="text-sm text-stone-600 space-y-1">
        <p className="font-semibold text-stone-800">Where is cash?</p>
        <p>
          <Link href="/manufacturing/accounts/company-cash" className="text-emerald-800 underline">Company cash & bank</Link>
          {' '}— HQ desk and registered bank accounts.{' '}
          <Link href="/manufacturing/accounts/branch-desk" className="text-emerald-800 underline">Branch daily desk</Link>
          {' '}— one branch: sales bills + drawer cash.{' '}
          <Link href="/manufacturing/accounts/branch-cash" className="text-emerald-800 underline">Branch cash</Link>
          {' '}— full cash ledger for a branch.{' '}
          <Link href="/manufacturing/accounts/cash-examination" className="text-emerald-800 underline">Cash examination</Link>
          {' '}— dispute PDF (from / to dates).
        </p>
      </MfgCard>

      <MfgCard padding="sm" className="flex flex-wrap gap-3 items-end">
        <MfgField label="Period from">
          <MfgInput
            type="date"
            value={period.from}
            onChange={(e) => setPeriod({ ...period, from: e.target.value })}
          />
        </MfgField>
        <MfgField label="To">
          <MfgInput
            type="date"
            value={period.to}
            onChange={(e) => setPeriod({ ...period, to: e.target.value })}
          />
        </MfgField>
      </MfgCard>

      <MfgKpiGrid
        items={[
          {
            label: "Today's sales",
            value: formatInr(Number(sales.todaySales ?? 0)),
            hint: `${sales.todayBills ?? 0} bills posted`,
            tone: 'ok',
          },
          {
            label: 'Revenue (period)',
            value: formatInr(pnl?.revenue?.total ?? 0),
            hint: 'Sales + other income',
            tone: 'default',
          },
          {
            label: 'Operating expenses',
            value: formatInr(pnl?.expenses?.operating ?? 0),
            hint: 'Approved expenses',
            tone: 'default',
          },
          {
            label: 'Net profit',
            value: formatInr(pnl?.profit?.netProfit ?? 0),
            hint: 'Approx — verify with CA',
            tone: (pnl?.profit?.netProfit ?? 0) >= 0 ? 'ok' : 'warn',
          },
        ]}
      />

      {pnlQ.isError ? (
        <MfgInlineError message="Could not load P&L" onRetry={() => pnlQ.refetch()} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <MfgCard className="space-y-3">
            <h3 className="font-semibold text-stone-900">P&L summary</h3>
            <Row label="Sales revenue" value={pnl?.revenue?.sales ?? 0} />
            <Row label="Other income" value={pnl?.revenue?.otherIncome ?? 0} positive />
            <Row label="Purchases (COGS)" value={pnl?.expenses?.cogs ?? 0} />
            <Row label="Operating expenses" value={pnl?.expenses?.operating ?? 0} />
            <div className="flex justify-between border-t pt-2 font-bold">
              <span>Net profit</span>
              <span className={cn((pnl?.profit?.netProfit ?? 0) >= 0 ? 'text-emerald-800' : 'text-red-700')}>
                {formatInr(pnl?.profit?.netProfit ?? 0)}
              </span>
            </div>
          </MfgCard>

          <MfgCard className="space-y-3">
            <h3 className="font-semibold text-stone-900">Tax & cash</h3>
            <Row label="Net GST payable (approx)" value={pnl?.tax?.netGstPayable ?? 0} warn />
            <p className="text-2xs text-stone-500 pt-1">Verify with CA before filing</p>
            <div className="border-t pt-3 space-y-2">
              <p className="text-2xs font-bold uppercase text-stone-500">Cash & bank balances</p>
              {(pnl?.cash?.balances ?? []).map((b) => (
                <div key={b.account} className="flex justify-between text-sm">
                  <span>{b.account}</span>
                  <span className="font-semibold">{formatInr(b.balance)}</span>
                </div>
              ))}
              {!pnl?.cash?.balances?.length && (
                <p className="text-sm text-stone-500">No ledger entries yet</p>
              )}
            </div>
          </MfgCard>
        </div>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wide text-stone-500">Go to module</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {quickLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href}>
                <MfgCard padding="sm" className="hover:border-emerald-300 transition-colors h-full">
                  <div className="flex items-start gap-3">
                    <div className="rounded-lg bg-emerald-50 p-2 text-emerald-800">
                      <Icon size={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-stone-900">{item.label}</p>
                      <p className="text-xs text-stone-500">{item.hint}</p>
                    </div>
                    <ArrowRight size={16} className="text-stone-400 shrink-0 mt-1" />
                  </div>
                </MfgCard>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
    </MfgRoleGate>
  );
}

function Row({
  label,
  value,
  positive,
  warn,
}: {
  label: string;
  value: number;
  positive?: boolean;
  warn?: boolean;
}) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-stone-600">{label}</span>
      <span
        className={cn(
          'font-semibold',
          positive && 'text-emerald-800',
          warn && 'text-amber-800',
        )}
      >
        {formatInr(value)}
      </span>
    </div>
  );
}
