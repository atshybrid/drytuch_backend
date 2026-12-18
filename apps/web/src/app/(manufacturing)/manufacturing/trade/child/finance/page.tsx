'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Receipt, Wallet } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { useTradeDepotDesk } from '@/features/manufacturing/trade-depot/use-trade-depot-desk';
import { setMfgFinanceEntityView } from '@/features/manufacturing/legal-entity/use-mfg-finance-legal-entity';
import { MfgBtn, MfgCard, MfgLoadingPanel, MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';
import { MfgDeskKpiRow } from '@/components/manufacturing/mfg-desk-ui';
import { formatInr } from '@/lib/utils';

export default function ChildFinancePage() {
  const { desk, loading: deskLoading } = useTradeDepotDesk();
  const entityId = desk?.legalEntity?.id ?? desk?.employee.legalEntityId;

  const payablesQ = useQuery({
    queryKey: ['mfg-child-purchase-payables', entityId],
    queryFn: () => manufacturingApi.tradeDepotDeskPurchasePayables(),
    enabled: Boolean(desk),
  });

  const expensesQ = useQuery({
    queryKey: ['mfg-child-expenses-pending'],
    queryFn: () => manufacturingApi.tradeDepotDeskExpenses(),
    enabled: Boolean(desk),
  });

  if (deskLoading && !desk) return <MfgLoadingPanel label="Loading…" />;

  const orders = (payablesQ.data?.orders ?? []) as Array<{ plantBillDue?: number }>;
  const billWiseDue = orders
    .filter((o) => Number(o.plantBillDue ?? 0) > 0)
    .reduce((s, o) => s + Number(o.plantBillDue ?? 0), 0);
  const pendingExp = expensesQ.data?.pendingExpenses?.length ?? expensesQ.data?.pendingCount ?? 0;

  const openPayments = () => {
    if (entityId) setMfgFinanceEntityView(entityId);
  };

  return (
    <div className="space-y-6 pb-8">
      <MfgPageHeader
        title="Finance"
        subtitle="Pay main factory for received goods · company expenses (child bank)"
      />

      <MfgDeskKpiRow
        items={[
          {
            label: 'Factory bills due',
            value: formatInr(billWiseDue),
            tone: billWiseDue > 0 ? 'warn' : 'ok',
          },
          { label: 'On order (factory)', value: formatInr(Number(payablesQ.data?.onOrderValue ?? 0)) },
          { label: 'Expenses pending', value: pendingExp, tone: pendingExp > 0 ? 'warn' : 'default' },
        ]}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <MfgCard className="p-4 space-y-3">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Wallet size={16} /> Pay factory
          </h2>
          <p className="text-sm text-stone-600">
            After depot inward, pay the manufacturing company from this child unit&apos;s bank account.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href="/manufacturing/trade/child/purchases" onClick={openPayments}>
              <MfgBtn>Pay bill-wise (invoices)</MfgBtn>
            </Link>
            <Link href="/manufacturing/trade/child">
              <MfgBtn variant="ghost">Dashboard accounts</MfgBtn>
            </Link>
          </div>
        </MfgCard>

        <MfgCard className="p-4 space-y-3">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Receipt size={16} /> Company expenses
          </h2>
          <p className="text-sm text-stone-600">
            Outlet and depot expenses submitted for approval appear here.
          </p>
          <p className="text-xs text-stone-500">Scoped to this GST company only (see pending below).</p>
        </MfgCard>
      </div>

      {(expensesQ.data?.pendingExpenses?.length ?? 0) > 0 ? (
        <MfgCard className="p-4">
          <h3 className="text-sm font-bold mb-2">Pending approval</h3>
          <ul className="text-sm space-y-2">
            {(expensesQ.data?.pendingExpenses ?? []).slice(0, 8).map((e) => (
              <li key={String(e.id)} className="flex justify-between gap-2 border-b border-stone-50 pb-2">
                <span className="text-stone-800">{String(e.description ?? e.category ?? 'Expense')}</span>
                <span className="tabular-nums font-medium">
                  {e.amount != null ? formatInr(Number(e.amount)) : '—'}
                </span>
              </li>
            ))}
          </ul>
        </MfgCard>
      ) : null}
    </div>
  );
}
