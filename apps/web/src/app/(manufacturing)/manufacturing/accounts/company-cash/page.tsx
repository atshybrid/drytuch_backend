'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { monthRange } from '@/components/manufacturing/mfg-finance-utils';
import { getMfgPermissions, mfgCan } from '@/lib/mfg-permissions';
import { MfgLegalEntityScopeBar, useMfgFinanceLegalEntity } from '@/components/manufacturing/mfg-legal-entity-scope-bar';
import { MfgRoleGate } from '@/components/manufacturing/mfg-role-gate';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgInlineError,
  MfgPageHeader,
  MfgResponsiveTable,
} from '@/components/manufacturing/manufacturing-ui';
import { useState } from 'react';

type LedgerEntry = {
  id: string;
  entryDate: string;
  direction: string;
  amount: number;
  balanceAfter: number;
  sourceType: string;
  refNo?: string;
  narration?: string;
  accountLabel?: string;
  account?: string;
};

type BankRow = { id: string; label: string; bankName: string; ledgerBalance?: number };

export default function CompanyCashPage() {
  const perms = getMfgPermissions();
  const canAccess = mfgCan('manufacture.ledger', perms);
  const { effectiveEntityId, entityName } = useMfgFinanceLegalEntity();
  const { from, to } = monthRange();
  const [period, setPeriod] = useState({ from, to });

  const banksQ = useQuery({
    queryKey: ['mfg-bank-accounts', effectiveEntityId],
    queryFn: () => manufacturingApi.listTreasuryBankAccounts(effectiveEntityId),
    enabled: canAccess,
  });

  const hqCashQ = useQuery({
    queryKey: ['mfg-company-cash', period, effectiveEntityId],
    queryFn: () =>
      manufacturingApi.cashLedger('CASH', period.from, period.to, undefined, undefined, effectiveEntityId),
    enabled: canAccess,
  });

  const hqDayQ = useQuery({
    queryKey: ['mfg-company-daybook', period, effectiveEntityId],
    queryFn: () => manufacturingApi.dayBook(period.from, period.to, undefined, effectiveEntityId),
    enabled: canAccess,
  });

  const banks = (banksQ.data?.accounts ?? []) as BankRow[];
  const totalBank = banks.reduce((s, b) => s + Number(b.ledgerBalance ?? 0), 0);
  const hqCashBal = Number(hqCashQ.data?.balance ?? 0);
  const entries = (hqDayQ.data?.entries ?? []) as LedgerEntry[];

  return (
    <MfgRoleGate allowed={canAccess}>
      <div className="space-y-6">
        <MfgLegalEntityScopeBar hint="HQ company cash book and bank totals for the selected GST unit." />

        <MfgPageHeader
          eyebrow="Accounts"
          title="Company cash & bank"
          subtitle={
            entityName
              ? `${entityName} — company ledger (not branch drawers) + bank accounts for this GST`
              : 'HQ ledger (not branch drawers) + company bank accounts for selected GST'
          }
          breadcrumb={[
            { label: 'Dashboard', href: '/manufacturing' },
            { label: 'Accounts', href: '/manufacturing/accounts' },
            { label: 'Company cash' },
          ]}
        />

        <MfgCard padding="sm" className="text-sm text-stone-600 space-y-2">
          <p>
            <strong>Branch shop cash</strong> (Nandhi Hills, Mysuru, etc.) is separate — use{' '}
            <Link href="/manufacturing/accounts/branch-cash" className="text-emerald-800 underline">Branch cash</Link>
            {' '}or{' '}
            <Link href="/manufacturing/accounts/branch-desk" className="text-emerald-800 underline">Branch daily desk</Link>.
          </p>
        </MfgCard>

        <MfgCard padding="sm" className="flex flex-wrap gap-3 items-end">
          <MfgField label="From">
            <MfgInput type="date" value={period.from} onChange={(e) => setPeriod({ ...period, from: e.target.value })} />
          </MfgField>
          <MfgField label="To">
            <MfgInput type="date" value={period.to} onChange={(e) => setPeriod({ ...period, to: e.target.value })} />
          </MfgField>
          <Link href="/manufacturing/accounts/voucher">
            <MfgBtn variant="secondary">Record voucher</MfgBtn>
          </Link>
        </MfgCard>

        <div className="grid gap-3 sm:grid-cols-3">
          <MfgCard padding="sm">
            <p className="text-2xs uppercase text-stone-500">HQ cash drawer</p>
            <p className="text-2xl font-bold text-emerald-900">{formatInr(hqCashBal)}</p>
            <p className="text-xs text-stone-500 mt-1">No branch tag on ledger</p>
          </MfgCard>
          <MfgCard padding="sm">
            <p className="text-2xs uppercase text-stone-500">All company banks</p>
            <p className="text-2xl font-bold text-emerald-900">{formatInr(totalBank)}</p>
            <p className="text-xs text-stone-500 mt-1">{banks.length} account(s)</p>
          </MfgCard>
          <MfgCard padding="sm">
            <p className="text-2xs uppercase text-stone-500">HQ period net (all accounts)</p>
            <p className="text-2xl font-bold">{formatInr(hqDayQ.data?.netFlow ?? 0)}</p>
          </MfgCard>
        </div>

        <MfgCard padding="sm">
          <h3 className="font-semibold text-stone-900 mb-3">Bank balances</h3>
          {banksQ.isLoading ? (
            <p className="text-sm text-stone-500">Loading…</p>
          ) : banks.length === 0 ? (
            <p className="text-sm text-stone-500">
              No bank accounts —{' '}
              <Link href="/manufacturing/accounts/bank-accounts" className="underline">add one</Link>.
            </p>
          ) : (
            <ul className="space-y-2">
              {banks.map((b) => (
                <li key={b.id} className="flex justify-between text-sm border-b border-stone-100 py-2">
                  <span>{b.label} <span className="text-stone-400">({b.bankName})</span></span>
                  <span className="font-semibold">{formatInr(b.ledgerBalance ?? 0)}</span>
                </li>
              ))}
            </ul>
          )}
        </MfgCard>

        {hqDayQ.isError ? (
          <MfgInlineError message="Could not load HQ movements" onRetry={() => hqDayQ.refetch()} />
        ) : (
          <MfgCard padding="sm">
            <h3 className="font-semibold text-stone-900 mb-3">HQ ledger lines (period)</h3>
            <MfgResponsiveTable className="border-0 shadow-none">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Account</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Ref</th>
                    <th className="py-2 pr-3">Narration</th>
                    <th className="py-2 pr-3 text-right">In</th>
                    <th className="py-2 pr-3 text-right">Out</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.length === 0 ? (
                    <tr><td colSpan={7} className="py-6 text-center text-stone-500">No HQ lines in this period</td></tr>
                  ) : (
                    entries.map((e) => (
                      <tr key={e.id} className="border-b border-stone-100">
                        <td className="py-2.5 pr-3 text-xs">{new Date(e.entryDate).toLocaleDateString('en-IN')}</td>
                        <td className="py-2.5 pr-3 text-xs">{e.accountLabel ?? e.account}</td>
                        <td className="py-2.5 pr-3 text-xs">{e.sourceType.replace(/_/g, ' ')}</td>
                        <td className="py-2.5 pr-3 font-mono text-xs">{e.refNo ?? '—'}</td>
                        <td className="py-2.5 pr-3 text-xs max-w-[200px] truncate">{e.narration ?? '—'}</td>
                        <td className="py-2.5 pr-3 text-right text-emerald-700">
                          {e.direction === 'IN' ? <span className="inline-flex gap-0.5 items-center justify-end"><ArrowDownLeft size={12} />{formatInr(e.amount)}</span> : '—'}
                        </td>
                        <td className="py-2.5 pr-3 text-right text-red-700">
                          {e.direction === 'OUT' ? <span className="inline-flex gap-0.5 items-center justify-end"><ArrowUpRight size={12} />{formatInr(e.amount)}</span> : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </MfgResponsiveTable>
            <p className="text-xs text-stone-500 mt-3">
              Full filter: <Link href="/manufacturing/accounts/day-book" className="underline">Day book</Link>
            </p>
          </MfgCard>
        )}
      </div>
    </MfgRoleGate>
  );
}
