'use client';

import { Fragment, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { monthRange, normalizeRetailBranches } from '@/components/manufacturing/mfg-finance-utils';
import { getMfgPermissions, mfgCan } from '@/lib/mfg-permissions';
import { MfgLegalEntityScopeBar, useMfgFinanceLegalEntity } from '@/components/manufacturing/mfg-legal-entity-scope-bar';
import { MfgRoleGate } from '@/components/manufacturing/mfg-role-gate';
import {
  MfgCard,
  MfgField,
  MfgInput,
  MfgInlineError,
  MfgPageHeader,
  MfgResponsiveTable,
  MfgSelect,
  MfgTabs,
} from '@/components/manufacturing/manufacturing-ui';
import {
  BusinessSalesMixPanel,
  type BusinessSalesReport,
} from '@/components/manufacturing/business-sales-mix-panel';

type LedgerEntry = {
  id: string;
  entryDate: string;
  createdAt?: string;
  account: string;
  accountLabel?: string;
  direction: string;
  amount: number;
  balanceAfter: number;
  sourceType: string;
  ledgerTag?: string;
  ledgerTagLabel?: string;
  refNo?: string;
  narration?: string;
  bankLabel?: string | null;
  retailBranchName?: string | null;
};

type DaySummaryRow = {
  date: string;
  moneyIn: number;
  moneyOut: number;
  net: number;
  count: number;
};

const VIEWS = [
  { id: 'all', label: 'Day book' },
  { id: 'CASH', label: 'Cash' },
  { id: 'BANK', label: 'Bank' },
  { id: 'UPI', label: 'UPI' },
];

const BRANCH_SCOPES = [
  { value: 'hq', label: 'Company (HQ) — no branch drawer' },
  { value: 'all', label: 'All branches + HQ (consolidated)' },
] as const;

export default function DayBookPage() {
  const perms = getMfgPermissions();
  const canAccess = mfgCan('manufacture.ledger', perms);
  const sp = useSearchParams();
  const { effectiveEntityId } = useMfgFinanceLegalEntity();
  const { from, to } = monthRange();
  const [period, setPeriod] = useState({ from, to });
  const [view, setView] = useState('all');
  const [branchScope, setBranchScope] = useState<string>(() => (sp.get('branch') ? 'branch' : 'hq'));
  const [branchId, setBranchId] = useState(sp.get('branch') ?? '');

  useEffect(() => {
    const fromUrl = sp.get('branch');
    if (fromUrl) {
      setBranchScope('branch');
      setBranchId(fromUrl);
    }
  }, [sp]);
  const [bankAccountId, setBankAccountId] = useState('');
  const retailBranchParam =
    branchScope === 'all' ? 'all' : branchScope === 'branch' && branchId ? branchId : undefined;

  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches', 'ACTIVE'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
  });
  const banksQ = useQuery({
    queryKey: ['mfg-bank-accounts', effectiveEntityId],
    queryFn: () => manufacturingApi.listTreasuryBankAccounts(effectiveEntityId),
    enabled: view === 'BANK',
  });

  const branches = useMemo(() => normalizeRetailBranches(branchesQ.data), [branchesQ.data]);
  const bankAccounts = (banksQ.data?.accounts ?? []) as Array<{ id: string; label: string; bankName: string }>;

  useEffect(() => {
    if (view !== 'BANK' || bankAccountId || !bankAccounts.length) return;
    const def = bankAccounts.find((b) => (b as { isDefault?: boolean }).isDefault) ?? bankAccounts[0];
    setBankAccountId(def.id);
  }, [view, bankAccounts, bankAccountId]);

  const dayQ = useQuery({
    queryKey: ['mfg-daybook', period, retailBranchParam, effectiveEntityId],
    queryFn: () =>
      manufacturingApi.dayBook(period.from, period.to, retailBranchParam, effectiveEntityId),
    enabled: view === 'all',
  });

  const salesMixQ = useQuery({
    queryKey: ['mfg-business-sales', retailBranchParam, effectiveEntityId],
    queryFn: () => manufacturingApi.businessSalesReport(retailBranchParam, effectiveEntityId),
    enabled: view === 'all',
  });
  const salesMix = salesMixQ.data as BusinessSalesReport | undefined;

  const ledgerQ = useQuery({
    queryKey: ['mfg-cash-ledger', view, period, retailBranchParam, effectiveEntityId, bankAccountId],
    queryFn: () =>
      manufacturingApi.cashLedger(
        view,
        period.from,
        period.to,
        retailBranchParam,
        view === 'BANK' ? bankAccountId : undefined,
        effectiveEntityId,
      ),
    enabled: view !== 'all' && (view !== 'BANK' || Boolean(bankAccountId)),
  });

  const isAll = view === 'all';
  const loading = isAll ? dayQ.isLoading : ledgerQ.isLoading;
  const error = isAll ? dayQ.isError : ledgerQ.isError;
  const refetch = isAll ? dayQ.refetch : ledgerQ.refetch;

  const entries = (isAll ? dayQ.data?.entries : ledgerQ.data?.entries) as LedgerEntry[] ?? [];
  const balances = dayQ.data?.balances ?? [];
  const dailySummary = (dayQ.data?.dailySummary ?? []) as DaySummaryRow[];

  const entriesGroupedByDay = useMemo(() => {
    if (!isAll) return null;
    const map = new Map<string, LedgerEntry[]>();
    for (const e of entries) {
      const day = e.entryDate.slice(0, 10);
      const list = map.get(day) ?? [];
      list.push(e);
      map.set(day, list);
    }
    for (const [day, list] of map) {
      list.sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')));
      map.set(day, list);
    }
    const summaryByDate = new Map(dailySummary.map((d) => [d.date, d]));
    const days = [...new Set([...dailySummary.map((d) => d.date), ...map.keys()])].sort((a, b) =>
      b.localeCompare(a),
    );
    return days.map((date) => ({
      date,
      summary: summaryByDate.get(date),
      entries: map.get(date) ?? [],
    }));
  }, [isAll, entries, dailySummary]);

  const scopeHint = useMemo(() => {
    if (retailBranchParam === 'all') {
      return 'Showing cash book lines for every branch and HQ. Use Cash tab + branch filter for one drawer.';
    }
    if (retailBranchParam === 'hq') {
      return 'HQ ledger only (retailBranchId empty). Branch counter cash is on mobile — pick a branch below.';
    }
    const br = branches.find((b) => b.id === retailBranchParam);
    return br ? `Branch cash book: ${br.name} (${br.code})` : 'Branch cash ledger';
  }, [retailBranchParam, branches]);

  return (
    <MfgRoleGate allowed={canAccess}>
      <div className="space-y-6">
        <MfgPageHeader
          eyebrow="Accounts"
          title="Day book & cash ledger"
          subtitle="Company / branch cash, bank account-wise credits, and all money in & out"
          breadcrumb={[
            { label: 'Dashboard', href: '/manufacturing' },
            { label: 'Accounts', href: '/manufacturing/accounts' },
            { label: 'Day book' },
          ]}
        />

        <MfgLegalEntityScopeBar hint="Day book lines tagged to this GST legal entity." />

        <MfgTabs tabs={VIEWS} active={view} onChange={setView} label="Ledger view" />

        <MfgCard padding="sm" className="space-y-3">
          <div className="flex flex-wrap gap-3 items-end">
            <MfgField label="From">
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
            <MfgField label="Ledger scope">
              <MfgSelect
                value={branchScope}
                onChange={(e) => {
                  setBranchScope(e.target.value);
                  if (e.target.value !== 'branch') setBranchId('');
                }}
              >
                {BRANCH_SCOPES.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
                <option value="branch">One retail branch</option>
              </MfgSelect>
            </MfgField>
            {branchScope === 'branch' ? (
              <MfgField label="Branch">
                <MfgSelect value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                  <option value="">Select branch</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </MfgSelect>
              </MfgField>
            ) : null}
            {view === 'BANK' ? (
              <MfgField label="Bank account">
                <MfgSelect
                  value={bankAccountId}
                  onChange={(e) => setBankAccountId(e.target.value)}
                  disabled={banksQ.isLoading}
                >
                  <option value="">Select bank</option>
                  {bankAccounts.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label} — {b.bankName}
                    </option>
                  ))}
                </MfgSelect>
              </MfgField>
            ) : null}
          </div>
          <p className="text-xs text-stone-500">{scopeHint}</p>
        </MfgCard>

        {isAll && salesMix ? (
          <MfgCard padding="sm">
            <BusinessSalesMixPanel report={salesMix} />
          </MfgCard>
        ) : null}

        {isAll && balances.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {balances.map((b) => (
              <MfgCard key={`${b.account}-${b.label ?? ''}-${b.bankAccountId ?? ''}`} padding="sm">
                <p className="text-2xs uppercase text-stone-500">
                  {b.label ?? b.account}
                </p>
                <p className="font-bold text-emerald-900">{formatInr(b.balance)}</p>
              </MfgCard>
            ))}
            <MfgCard padding="sm">
              <p className="text-2xs uppercase text-stone-500">Net flow (period)</p>
              <p className="font-bold">{formatInr(dayQ.data?.netFlow ?? 0)}</p>
            </MfgCard>
          </div>
        )}

        {isAll && dailySummary.length > 0 && (
          <MfgCard padding="sm" className="space-y-2">
            <p className="text-sm font-semibold text-stone-800">Day-wise summary</p>
            <p className="text-xs text-stone-500">
              Cash, bank & UPI lines by business date. Counter handover settlement is not duplicated here (see branch cash / biller counters).
            </p>
            <div className="divide-y divide-stone-100">
              {dailySummary.map((d) => (
                <div key={d.date} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span className="font-semibold text-stone-800">{d.date}</span>
                  <span className="text-xs text-stone-600">
                    {d.count} lines · In {formatInr(d.moneyIn)} · Out {formatInr(d.moneyOut)} · Net{' '}
                    <span className={d.net >= 0 ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                      {formatInr(d.net)}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </MfgCard>
        )}

        {!isAll && (
          <MfgCard padding="sm">
            <p className="text-2xs uppercase text-stone-500">
              {view === 'BANK' && bankAccounts.find((b) => b.id === bankAccountId)
                ? `${bankAccounts.find((b) => b.id === bankAccountId)?.label} balance`
                : `${view} balance`}
            </p>
            <p className="text-2xl font-bold text-emerald-900">{formatInr(ledgerQ.data?.balance ?? 0)}</p>
          </MfgCard>
        )}

        {error ? (
          <MfgInlineError message="Could not load ledger" onRetry={() => refetch()} />
        ) : loading ? (
          <MfgCard padding="sm" className="text-sm text-stone-500">Loading…</MfgCard>
        ) : (
          <MfgCard padding="sm">
            <MfgResponsiveTable className="border-0 shadow-none">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Account</th>
                    {retailBranchParam === 'all' ? <th className="py-2 pr-3">Branch</th> : null}
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Ref</th>
                    <th className="py-2 pr-3">Narration</th>
                    <th className="py-2 pr-3 text-right">In</th>
                    <th className="py-2 pr-3 text-right">Out</th>
                    <th className="py-2 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.length === 0 ? (
                    <tr>
                      <td colSpan={retailBranchParam === 'all' ? 9 : 8} className="py-8 text-center text-stone-500">
                        No entries in this period
                      </td>
                    </tr>
                  ) : isAll && entriesGroupedByDay ? (
                    entriesGroupedByDay.map((group) => (
                      <Fragment key={group.date}>
                        <tr className="bg-stone-50">
                          <td colSpan={retailBranchParam === 'all' ? 9 : 8} className="py-2 px-3 text-xs font-bold text-stone-700">
                            {group.date}
                            {group.summary
                              ? ` · ${group.summary.count} lines · In ${formatInr(group.summary.moneyIn)} · Out ${formatInr(group.summary.moneyOut)} · Net ${formatInr(group.summary.net)}`
                              : ''}
                          </td>
                        </tr>
                        {group.entries.map((e) => (
                          <tr key={e.id} className="border-b border-stone-100">
                            <td className="py-2.5 pr-3 text-xs text-stone-500">{e.entryDate}</td>
                            <td className="py-2.5 pr-3 text-xs font-medium">
                              {e.accountLabel ?? e.bankLabel ?? e.account}
                            </td>
                            {retailBranchParam === 'all' ? (
                              <td className="py-2.5 pr-3 text-xs text-stone-600">
                                {e.retailBranchName ?? 'HQ'}
                              </td>
                            ) : null}
                            <td className="py-2.5 pr-3 text-xs">
                              {e.ledgerTagLabel ?? e.sourceType.replace(/_/g, ' ')}
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-xs">{e.refNo ?? '—'}</td>
                            <td className="py-2.5 pr-3 text-xs max-w-[200px] truncate">{e.narration ?? '—'}</td>
                            <td className="py-2.5 pr-3 text-right text-emerald-700">
                              {e.direction === 'IN' ? (
                                <span className="inline-flex items-center gap-0.5 justify-end">
                                  <ArrowDownLeft size={12} />
                                  {formatInr(e.amount)}
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="py-2.5 pr-3 text-right text-red-700">
                              {e.direction === 'OUT' ? (
                                <span className="inline-flex items-center gap-0.5 justify-end">
                                  <ArrowUpRight size={12} />
                                  {formatInr(e.amount)}
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="py-2.5 text-right font-medium">{formatInr(e.balanceAfter)}</td>
                          </tr>
                        ))}
                      </Fragment>
                    ))
                  ) : (
                    entries.map((e) => (
                      <tr key={e.id} className="border-b border-stone-100">
                        <td className="py-2.5 pr-3 text-xs">
                          {e.entryDate}
                        </td>
                        <td className="py-2.5 pr-3 text-xs font-medium">
                          {e.accountLabel ?? e.bankLabel ?? e.account}
                        </td>
                        {retailBranchParam === 'all' ? (
                          <td className="py-2.5 pr-3 text-xs text-stone-600">
                            {e.retailBranchName ?? 'HQ'}
                          </td>
                        ) : null}
                        <td className="py-2.5 pr-3 text-xs">
                          {e.ledgerTagLabel ?? e.sourceType.replace(/_/g, ' ')}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-xs">{e.refNo ?? '—'}</td>
                        <td className="py-2.5 pr-3 text-xs max-w-[200px] truncate">{e.narration ?? '—'}</td>
                        <td className="py-2.5 pr-3 text-right text-emerald-700">
                          {e.direction === 'IN' ? (
                            <span className="inline-flex items-center gap-0.5 justify-end">
                              <ArrowDownLeft size={12} />
                              {formatInr(e.amount)}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-right text-red-700">
                          {e.direction === 'OUT' ? (
                            <span className="inline-flex items-center gap-0.5 justify-end">
                              <ArrowUpRight size={12} />
                              {formatInr(e.amount)}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2.5 text-right font-medium">{formatInr(e.balanceAfter)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </MfgResponsiveTable>
          </MfgCard>
        )}
      </div>
    </MfgRoleGate>
  );
}
