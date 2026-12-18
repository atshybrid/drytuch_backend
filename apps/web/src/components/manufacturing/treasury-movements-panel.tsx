'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import {
  filterTreasuryMovements,
  sumTreasuryAmount,
  type MfgTreasuryMovementRow,
} from '@gumasta/common';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import { monthRange } from '@/components/manufacturing/mfg-finance-utils';
import {
  getMfgLegalEntityId,
  isMfgLegalEntityScopeLocked,
} from '@/lib/mfg-permissions';
import {
  MfgCard,
  MfgField,
  MfgInput,
  MfgInlineError,
  MfgResponsiveTable,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';
import {
  RetailUpiChannelBadge,
  UpiPaymentProofThumb,
} from '@/components/manufacturing/retail-upi-payment-ui';

export function TreasuryMovementsPanel({
  mode,
}: {
  mode: 'receipts' | 'payments';
}) {
  const scopedEntityId = getMfgLegalEntityId();
  const entityLocked = isMfgLegalEntityScopeLocked();
  const { from, to } = monthRange();
  const [period, setPeriod] = useState({ from, to });
  const [legalEntityId, setLegalEntityId] = useState(scopedEntityId ?? '');
  const [branchScope, setBranchScope] = useState('hq');
  const [branchId, setBranchId] = useState('');

  const effectiveEntityId = entityLocked ? scopedEntityId : legalEntityId || undefined;
  /** Omit param for HQ (company ledger) — compatible with API; `all` / branch UUID when needed */
  const retailBranchParam =
    branchScope === 'all'
      ? 'all'
      : branchScope === 'branch' && branchId
        ? branchId
        : undefined;

  const entitiesQ = useQuery({
    queryKey: ['mfg-legal-entities'],
    queryFn: manufacturingApi.orgLegalEntities,
    enabled: !entityLocked,
  });

  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches', 'ACTIVE'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
  });

  const dayQ = useQuery({
    queryKey: ['mfg-treasury-movements', mode, period, retailBranchParam, effectiveEntityId],
    queryFn: () =>
      manufacturingApi.dayBook(period.from, period.to, retailBranchParam, effectiveEntityId),
    enabled: branchScope !== 'branch' || Boolean(branchId),
  });

  const entries = useMemo(() => {
    const raw = (dayQ.data?.entries ?? []) as MfgTreasuryMovementRow[];
    return filterTreasuryMovements(
      raw.map((e) => ({ ...e, amount: Number(e.amount) })),
      mode,
    );
  }, [dayQ.data?.entries, mode]);

  const total = useMemo(() => sumTreasuryAmount(entries), [entries]);

  const pendingQ = useQuery({
    queryKey: ['mfg-pending-payments'],
    queryFn: manufacturingApi.pendingPayments,
    enabled: mode === 'receipts',
  });
  const pending = (pendingQ.data?.payments ?? []) as Array<Record<string, unknown>>;

  const branches = (branchesQ.data?.branches ?? []) as Array<{ id: string; name: string; code: string }>;

  const scopeHelp =
    branchScope === 'all'
      ? 'All branches + HQ: every cash-book line. Branch drawer cash is tagged with branch name.'
      : branchScope === 'branch'
        ? 'One branch only — same as mobile Finance → Cash ledger for that shop.'
        : 'Company HQ ledger (no branch drawer). Bank collections often appear here until linked to a branch bank account.';

  return (
    <div className="space-y-4">
      <MfgCard padding="sm" className="text-sm text-stone-600 space-y-2">
        <p className="font-semibold text-stone-800">Where is my money?</p>
        <ul className="list-disc pl-5 space-y-1 text-xs">
          <li><strong>Company bank balance</strong> — Accounts → Bank accounts, or Day book → Bank tab (pick HDFC).</li>
          <li><strong>Branch counter cash</strong> — Accounts → Branch cash (pick branch).</li>
          <li><strong>Deposit to bank</strong> — branch submits on mobile; you approve under Cash deposits.</li>
        </ul>
        <p className="text-xs text-stone-500 pt-1">{scopeHelp}</p>
      </MfgCard>
      <MfgCard padding="sm" className="flex flex-wrap gap-3 items-end">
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
        {!entityLocked ? (
          <MfgField label="Legal entity">
            <MfgSelect value={legalEntityId} onChange={(e) => setLegalEntityId(e.target.value)}>
              <option value="">All entities</option>
              {(entitiesQ.data?.legalEntities ?? []).map((le) => (
                <option key={le.id} value={le.id}>{le.legalName}</option>
              ))}
            </MfgSelect>
          </MfgField>
        ) : null}
        <MfgField label="Scope">
          <MfgSelect
            value={branchScope}
            onChange={(e) => {
              setBranchScope(e.target.value);
              if (e.target.value !== 'branch') setBranchId('');
            }}
          >
            <option value="all">All branches + HQ</option>
            <option value="hq">Company HQ only</option>
            <option value="branch">One retail branch</option>
          </MfgSelect>
        </MfgField>
        {branchScope === 'branch' ? (
          <MfgField label="Branch">
            <MfgSelect value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              <option value="">Select branch</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
              ))}
            </MfgSelect>
          </MfgField>
        ) : null}
      </MfgCard>

      <MfgCard padding="sm">
        <p className="text-2xs uppercase text-stone-500">
          {mode === 'receipts' ? 'Total receipts (posted)' : 'Total payments (posted)'}
        </p>
        <p className="text-2xl font-bold text-emerald-900">{formatInr(total)}</p>
        <p className="text-xs text-stone-500 mt-1">{entries.length} lines in period</p>
      </MfgCard>

      {mode === 'receipts' && pending.length > 0 ? (
        <MfgCard padding="sm" className="border-amber-200 bg-amber-50/50 space-y-3">
          <div>
            <p className="text-sm font-semibold text-amber-900">
              {pending.length} sale collection(s) awaiting approval
            </p>
            <p className="text-xs text-amber-800 mt-1">
              Approve under{' '}
              <a href="/manufacturing/sales" className="underline font-medium">Sales</a>
              {' '}or from mobile Receipts (managers with collect approve). Partner B2B receipts: Partner ledger.
            </p>
          </div>
          <ul className="space-y-2">
            {pending.slice(0, 8).map((row) => {
              const billNo = String(row.billNo ?? '—');
              const amount = Number(row.amount ?? 0);
              const fields = {
                paymentMode: row.paymentMode as string | undefined,
                notes: row.notes as string | undefined,
                transactionRef: row.transactionRef as string | undefined,
                documentUrl: row.documentUrl as string | undefined,
                documentName: row.documentName as string | undefined,
              };
              return (
                <li
                  key={String(row.id)}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-amber-100 bg-white px-3 py-2 text-sm"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-mono text-xs font-bold text-emerald-900">{billNo}</p>
                    <p className="text-xs text-stone-600">{String(row.customerName ?? '—')}</p>
                    <RetailUpiChannelBadge fields={fields} size="xs" />
                    {fields.transactionRef ? (
                      <p className="text-2xs font-mono text-stone-500">{fields.transactionRef}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <p className="font-bold tabular-nums text-stone-900">{formatInr(amount)}</p>
                    <UpiPaymentProofThumb
                      documentUrl={fields.documentUrl}
                      documentName={fields.documentName}
                      thumbClassName="h-14 w-14"
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          {pending.length > 8 ? (
            <p className="text-2xs text-amber-800">+{pending.length - 8} more in Sales approval queue</p>
          ) : null}
        </MfgCard>
      ) : null}

      {dayQ.isError ? (
        <MfgInlineError
          message={
            dayQ.error instanceof ApiError
              ? dayQ.error.message
              : 'Could not load movements — restart API (pnpm dev:api) if you recently updated treasury.'
          }
          onRetry={() => dayQ.refetch()}
        />
      ) : dayQ.isLoading ? (
        <MfgCard padding="sm" className="text-sm text-stone-500">Loading…</MfgCard>
      ) : (
        <MfgCard padding="sm">
          <MfgResponsiveTable className="border-0 shadow-none">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Account</th>
                  <th className="py-2 pr-3">Branch</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Ref</th>
                  <th className="py-2 pr-3">Narration</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {entries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-stone-500">No posted lines in this period</td>
                  </tr>
                ) : (
                  entries.map((e) => (
                    <tr key={e.id} className="border-b border-stone-100">
                      <td className="py-2.5 pr-3 text-xs">
                        {new Date(e.entryDate).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-2.5 pr-3 text-xs">{e.accountLabel ?? e.bankLabel ?? e.account}</td>
                      <td className="py-2.5 pr-3 text-xs">{e.retailBranchName ?? 'HQ'}</td>
                      <td className="py-2.5 pr-3 text-xs">{e.sourceType.replace(/_/g, ' ')}</td>
                      <td className="py-2.5 pr-3 font-mono text-xs">{e.refNo ?? '—'}</td>
                      <td className="py-2.5 pr-3 text-xs max-w-[220px] truncate">{e.narration ?? '—'}</td>
                      <td className="py-2.5 text-right font-medium">
                        <span
                          className={
                            mode === 'receipts'
                              ? 'text-emerald-700 inline-flex gap-0.5 items-center justify-end'
                              : 'text-red-700 inline-flex gap-0.5 items-center justify-end'
                          }
                        >
                          {mode === 'receipts' ? <ArrowDownLeft size={12} /> : <ArrowUpRight size={12} />}
                          {formatInr(e.amount)}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </MfgResponsiveTable>
        </MfgCard>
      )}
    </div>
  );
}
