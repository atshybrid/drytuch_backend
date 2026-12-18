'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { ArrowDownLeft, ArrowUpRight, FileDown, FileSpreadsheet, FileText, Scale } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { monthRange } from '@/components/manufacturing/mfg-finance-utils';
import { useMfgRetailBranchOptions } from '@/hooks/use-mfg-retail-branches';
import { getMfgPermissions, mfgCan } from '@/lib/mfg-permissions';
import { MfgRoleGate } from '@/components/manufacturing/mfg-role-gate';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgInlineError,
  MfgPageHeader,
  MfgResponsiveTable,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';
import { MfgBranchCashKpiCards } from '@/components/manufacturing/mfg-branch-cash-kpi-cards';
import { MfgBranchCashWhereMap } from '@/components/manufacturing/mfg-branch-cash-where-map';
import { MfgBranchCashFlowNote } from '@/components/manufacturing/mfg-branch-cash-flow-note';
import { buildBranchCashSnapshot } from '@/components/manufacturing/mfg-branch-cash-snapshot';
import { resolveBranchCashMetrics } from '@/components/manufacturing/mfg-branch-cash-metrics';
import {
  downloadBranchCashLedgerCsv,
  downloadBranchCashLedgerExcel,
  openBranchCashLedgerPdf,
} from '@/features/manufacturing/ledger/branch-cash-ledger-export.util';

type LedgerEntry = {
  id: string;
  entryDate: string;
  direction: string;
  amount: number;
  balanceAfter: number;
  sourceType: string;
  ledgerTag?: string;
  ledgerTagLabel?: string;
  counterSessionId?: string | null;
  refNo?: string;
  narration?: string;
  accountLabel?: string;
};

export default function BranchCashLedgerPage() {
  const perms = getMfgPermissions();
  const canAccess = mfgCan('manufacture.ledger', perms);
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { from, to } = monthRange();
  const [period, setPeriod] = useState({ from, to });
  const [branchId, setBranchId] = useState(sp.get('branch') ?? '');

  const { branches, isLoading: branchesLoading, isError: branchesError, refetch: refetchBranches } =
    useMfgRetailBranchOptions(canAccess);

  const setBranchAndUrl = useCallback(
    (id: string) => {
      setBranchId(id);
      const params = new URLSearchParams(sp.toString());
      if (id) params.set('branch', id);
      else params.delete('branch');
      const q = params.toString();
      router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
    },
    [pathname, router, sp],
  );

  useEffect(() => {
    const fromUrl = sp.get('branch');
    if (fromUrl && fromUrl !== branchId) setBranchId(fromUrl);
  }, [sp, branchId]);

  useEffect(() => {
    if (branchId || branchesLoading || branches.length !== 1) return;
    setBranchAndUrl(branches[0]!.id);
  }, [branchId, branches, branchesLoading, setBranchAndUrl]);

  const positionQ = useQuery({
    queryKey: ['mfg-cash-position', branchId],
    queryFn: () => manufacturingApi.treasuryCashPosition(branchId),
    enabled: Boolean(branchId),
  });

  const ledgerQ = useQuery({
    queryKey: ['mfg-branch-cash-ledger', branchId, period],
    queryFn: () =>
      manufacturingApi.cashLedger('CASH', period.from, period.to, branchId),
    enabled: Boolean(branchId),
  });

  const branch = branches.find((b) => b.id === branchId);
  const entries = (ledgerQ.data?.entries ?? []) as LedgerEntry[];
  const pos = positionQ.data ?? {};
  const cashMetrics = resolveBranchCashMetrics(pos, ledgerQ.data);
  const cashDesk = pos.cashDesk as { billers?: Array<Record<string, unknown>> } | undefined;
  const billerRows =
    cashDesk?.billers?.map((b) => ({
      operatorName: String(b.operatorName ?? 'Biller'),
      businessDate: String(b.businessDate ?? ''),
      cashInDrawer: Number(b.cashInDrawer ?? 0),
      needsManagerApproval: Boolean(b.needsManagerApproval),
      status: b.status != null ? String(b.status) : undefined,
    })) ?? [];
  const cashSnapshot = buildBranchCashSnapshot(pos);

  const exportSummary = useMemo(() => {
    if (!branch) return null;
    return {
      branchName: branch.name,
      branchCode: branch.code,
      from: period.from,
      to: period.to,
      cashInSafe: cashMetrics.cashInSafe,
      periodIn: cashMetrics.periodIn,
      periodOut: cashMetrics.periodOut,
      periodNet: cashMetrics.periodNet,
      ledgerBookBalance: Number(ledgerQ.data?.balance ?? 0),
    };
  }, [branch, period, cashMetrics, ledgerQ.data?.balance]);

  const onExportCsv = () => {
    if (!exportSummary || entries.length === 0) {
      toast.message('No ledger lines to export for this period');
      return;
    }
    downloadBranchCashLedgerCsv(exportSummary, entries);
    toast.success('CSV downloaded');
  };

  const onExportExcel = () => {
    if (!exportSummary || entries.length === 0) {
      toast.message('No ledger lines to export for this period');
      return;
    }
    downloadBranchCashLedgerExcel(exportSummary, entries);
    toast.success('Excel file downloaded');
  };

  const onExportPdf = () => {
    if (!exportSummary) return;
    const ok = openBranchCashLedgerPdf(exportSummary, entries);
    if (!ok) toast.error('Allow pop-ups to open PDF');
    else toast.success('PDF opened — Print → Save as PDF');
  };

  return (
    <MfgRoleGate allowed={canAccess}>
      <div className="space-y-6">
        <MfgPageHeader
          eyebrow="Accounts"
          title="Branch cash ledger"
          subtitle="Manager safe · billers · total · bank deposit max — then period ledger below (same as mobile Finance)"
          breadcrumb={[
            { label: 'Dashboard', href: '/manufacturing' },
            { label: 'Accounts', href: '/manufacturing/accounts' },
            { label: 'Branch cash' },
          ]}
        />

        <MfgCard padding="sm" className="flex flex-wrap gap-3 items-end">
          <MfgField label="Retail branch">
            <MfgSelect
              value={branchId}
              onChange={(e) => setBranchAndUrl(e.target.value)}
              disabled={branchesLoading}
            >
              <option value="">{branchesLoading ? 'Loading…' : 'Select branch'}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="From">
            <MfgInput type="date" value={period.from} onChange={(e) => setPeriod({ ...period, from: e.target.value })} />
          </MfgField>
          <MfgField label="To">
            <MfgInput type="date" value={period.to} onChange={(e) => setPeriod({ ...period, to: e.target.value })} />
          </MfgField>
          {branchId ? (
            <>
              <MfgBtn
                size="sm"
                variant="secondary"
                disabled={ledgerQ.isLoading || !entries.length}
                onClick={onExportCsv}
              >
                <FileDown size={14} className="mr-1" /> CSV
              </MfgBtn>
              <MfgBtn
                size="sm"
                variant="secondary"
                disabled={ledgerQ.isLoading || !entries.length}
                onClick={onExportExcel}
              >
                <FileSpreadsheet size={14} className="mr-1" /> Excel
              </MfgBtn>
              <MfgBtn size="sm" variant="secondary" disabled={ledgerQ.isLoading} onClick={onExportPdf}>
                <FileText size={14} className="mr-1" /> PDF
              </MfgBtn>
              <Link href={`/manufacturing/accounts/cash-examination?branch=${branchId}`}>
                <MfgBtn variant="secondary">
                  <Scale size={14} className="mr-1" /> Examination
                </MfgBtn>
              </Link>
              <Link href={`/manufacturing/accounts/voucher?branch=${branchId}`}>
                <MfgBtn variant="secondary">Record voucher</MfgBtn>
              </Link>
            </>
          ) : null}
        </MfgCard>

        {!branchId ? (
          <MfgCard padding="sm" className="text-sm text-stone-500">Choose a branch to load cash ledger.</MfgCard>
        ) : positionQ.isError || ledgerQ.isError ? (
          <MfgInlineError message="Could not load branch cash" onRetry={() => { positionQ.refetch(); ledgerQ.refetch(); }} />
        ) : (
          <>
            <MfgBranchCashWhereMap snapshot={cashSnapshot} billers={billerRows} />

            <MfgBranchCashKpiCards
              compact
              metrics={cashMetrics}
              periodFrom={period.from}
              periodTo={period.to}
            />

            <MfgBranchCashFlowNote />

            <MfgCard padding="sm">
              <MfgResponsiveTable className="border-0 shadow-none">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3">Ref</th>
                      <th className="py-2 pr-3">Narration</th>
                      <th className="py-2 pr-3 text-right">In</th>
                      <th className="py-2 pr-3 text-right">Out</th>
                      <th className="py-2 text-right" title="Manager cash book running total">
                        Manager bal.
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledgerQ.isLoading ? (
                      <tr><td colSpan={7} className="py-6 text-center text-stone-500">Loading…</td></tr>
                    ) : entries.length === 0 ? (
                      <tr><td colSpan={7} className="py-6 text-center text-stone-500">No entries</td></tr>
                    ) : (
                      entries.map((e) => (
                        <tr key={e.id} className="border-b border-stone-100">
                          <td className="py-2.5 pr-3 text-xs">{new Date(e.entryDate).toLocaleDateString('en-IN')}</td>
                          <td className="py-2.5 pr-3 text-xs">
                            <span
                              className={
                                e.ledgerTag?.startsWith('COUNTER_SHIFT') ||
                                e.sourceType.includes('COUNTER_SETTLEMENT')
                                  ? 'inline-block rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800'
                                  : 'inline-block rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800'
                              }
                            >
                              {e.ledgerTagLabel ?? e.sourceType.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-xs">{e.refNo ?? '—'}</td>
                          <td className="py-2.5 pr-3 text-xs max-w-[200px] truncate">{e.narration ?? '—'}</td>
                          <td className="py-2.5 pr-3 text-right text-emerald-700">
                            {e.direction === 'IN' ? (
                              <span className="inline-flex items-center gap-0.5 justify-end">
                                <ArrowDownLeft size={12} />{formatInr(e.amount)}
                              </span>
                            ) : '—'}
                          </td>
                          <td className="py-2.5 pr-3 text-right text-red-700">
                            {e.direction === 'OUT' ? (
                              <span className="inline-flex items-center gap-0.5 justify-end">
                                <ArrowUpRight size={12} />{formatInr(e.amount)}
                              </span>
                            ) : '—'}
                          </td>
                          <td className="py-2.5 text-right font-medium">{formatInr(e.balanceAfter)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </MfgResponsiveTable>
            </MfgCard>
            <p className="text-xs text-stone-500">
              Each OUT line is an approved expense or approved bank deposit. Pending expenses and pending deposits do
              not appear until final approval. Biller cash is not in this balance until handover is approved. Approve
              deposits on{' '}
              <Link href="/manufacturing/accounts/cash-transfers" className="underline">
                Cash deposits
              </Link>
              .
            </p>
          </>
        )}
      </div>
    </MfgRoleGate>
  );
}
