'use client';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { setMfgFinanceEntityView } from '@/features/manufacturing/legal-entity/use-mfg-finance-legal-entity';
import { MfgBtn, MfgCard } from '@/components/manufacturing/manufacturing-ui';
import { MfgDeskSection } from '@/components/manufacturing/mfg-desk-ui';
import { formatInr } from '@/lib/utils';

type DashboardSnapshot = {
  workDate?: string;
  legalEntityId?: string | null;
  accounts?: {
    billsDue?: Array<{
      poId: string;
      poNo: string;
      plantBillNo: string;
      plantBillDue: number;
      plantBillTotal: number;
      plantBillDueDate?: string | null;
      plantBillDaysLeft?: number | null;
    }>;
    totalBillDue?: number;
    pendingExpenses?: number;
  };
  stock?: {
    depot?: { code: string; name: string; skuCount: number; totalQty: number };
    branches?: Array<{
      branchId: string;
      code: string;
      name: string;
      skuCount: number;
      totalQty: number;
      hasGodown: boolean;
    }>;
  };
  damages?: {
    depot?: { lines?: Array<{ entryDate: string; productName: string; damageQty: number; notes?: string | null }> };
    outletLedgerDamages?: Array<{
      branchCode: string;
      branchName: string;
      entryDate: string;
      productName: string;
      damageQty: number;
    }>;
    outletClaims?: Array<Record<string, unknown>>;
  };
  ops?: {
    pendingOdometerCount?: number;
    recentHygieneCount?: number;
    pendingOdometerLogs?: Array<Record<string, unknown>>;
    recentHygieneLogs?: Array<Record<string, unknown>>;
  };
  attendance?: Array<{
    retailBranchId: string;
    code: string;
    name: string;
    present: number;
    absent: number;
    onLeave: number;
    staffCount: number;
  }>;
  attendanceTotals?: { present: number; absent: number; onLeave: number; staff: number };
};

function payBillHref(entityId: string | null | undefined, bill: { plantBillNo: string; plantBillDue: number }) {
  const q = new URLSearchParams({ dir: 'OUT' });
  if (entityId) q.set('legalEntityId', entityId);
  q.set('amount', String(Math.round(bill.plantBillDue)));
  q.set('narration', `Factory invoice ${bill.plantBillNo}`);
  return `/manufacturing/accounts/voucher?${q.toString()}`;
}

export function ChildCompanyDashboardPanels() {
  const qc = useQueryClient();
  const snapQ = useQuery({
    queryKey: ['mfg-child-dashboard-snapshot'],
    queryFn: () => manufacturingApi.tradeDepotDeskDashboardSnapshot(),
    staleTime: 20_000,
  });

  const reviewM = useMutation({
    mutationFn: (args: { logId: string; action: 'approve' | 'reject' }) =>
      manufacturingApi.tradeDepotDeskReviewOdometer(args.logId, { action: args.action }),
    onSuccess: async () => {
      toast.success('Odometer updated');
      await qc.invalidateQueries({ queryKey: ['mfg-child-dashboard-snapshot'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const data = snapQ.data as DashboardSnapshot | undefined;
  const entityId = data?.legalEntityId;
  const bills = data?.accounts?.billsDue ?? [];
  const branches = data?.stock?.branches ?? [];

  if (snapQ.isLoading) {
    return <p className="text-sm text-stone-600 py-6">Loading company dashboard…</p>;
  }
  if (snapQ.isError) {
    return <p className="text-sm text-red-700 py-4">Could not load dashboard data.</p>;
  }

  const openEntity = () => {
    if (entityId) setMfgFinanceEntityView(entityId);
  };

  return (
    <div className="space-y-6">
      <MfgDeskSection title="Accounts — pay factory bill-wise" hint="Only this GST company · amounts per plant invoice">
        <MfgCard className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-stone-700">
              Total due:{' '}
              <span className="font-bold text-amber-900 tabular-nums">
                {formatInr(data?.accounts?.totalBillDue ?? 0)}
              </span>
              {(data?.accounts?.pendingExpenses ?? 0) > 0 && (
                <span className="text-stone-500">
                  {' '}
                  · {data?.accounts?.pendingExpenses} expense(s) pending
                </span>
              )}
            </p>
            <Link href="/manufacturing/trade/child/finance" onClick={openEntity}>
              <MfgBtn variant="ghost" size="sm">Full finance</MfgBtn>
            </Link>
          </div>
          {bills.length === 0 ? (
            <p className="text-sm text-stone-600">No factory invoices with balance due.</p>
          ) : (
            <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200 overflow-hidden">
              {bills.map((b) => (
                <li
                  key={b.plantBillNo}
                  className="flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-mono font-semibold text-stone-900">{b.plantBillNo}</p>
                    <p className="text-xs text-stone-500">
                      PO {b.poNo} · total {formatInr(b.plantBillTotal)}
                      {b.plantBillDueDate ? ` · due ${b.plantBillDueDate}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-amber-900 tabular-nums">{formatInr(b.plantBillDue)}</span>
                    <Link href={payBillHref(entityId, b)} onClick={openEntity}>
                      <MfgBtn size="sm">Pay bill</MfgBtn>
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </MfgCard>
      </MfgDeskSection>

      <MfgDeskSection title="Stock — all outlets + depot" hint="Branch-wise under this company only">
        <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-stone-50 text-left text-xs font-bold uppercase text-stone-500">
              <tr>
                <th className="px-3 py-2">Location</th>
                <th className="px-3 py-2 text-right">SKUs</th>
                <th className="px-3 py-2 text-right">Units</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-stone-100 bg-emerald-50/40">
                <td className="px-3 py-2 font-semibold">
                  Depot · {data?.stock?.depot?.code ?? '—'}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{data?.stock?.depot?.skuCount ?? 0}</td>
                <td className="px-3 py-2 text-right tabular-nums font-semibold">
                  {Math.round(data?.stock?.depot?.totalQty ?? 0)}
                </td>
                <td className="px-3 py-2 text-right">
                  <Link href="/manufacturing/trade/child/stock" className="text-emerald-800 text-xs font-semibold underline">
                    Detail
                  </Link>
                </td>
              </tr>
              {branches.map((b) => (
                <tr key={b.branchId} className="border-t border-stone-100">
                  <td className="px-3 py-2">
                    <span className="font-medium">{b.name}</span>
                    <span className="ml-2 font-mono text-xs text-stone-400">{b.code}</span>
                    {!b.hasGodown && <span className="ml-2 text-xs text-amber-800">No godown</span>}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{b.skuCount}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{Math.round(b.totalQty)}</td>
                  <td className="px-3 py-2 text-right">
                    <Link
                      href={`/manufacturing/trade/child/stock?branch=${b.branchId}`}
                      className="text-emerald-800 text-xs font-semibold underline"
                    >
                      Lines
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </MfgDeskSection>

      <MfgDeskSection title="Damaged stock" hint="Depot inward + outlet godowns + transfer claims">
        <MfgCard className="p-4 space-y-3 text-sm">
          {(data?.damages?.depot?.lines?.length ?? 0) === 0 &&
          (data?.damages?.outletLedgerDamages?.length ?? 0) === 0 &&
          (data?.damages?.outletClaims?.length ?? 0) === 0 ? (
            <p className="text-stone-600">No recorded damage for this company.</p>
          ) : (
            <>
              {(data?.damages?.depot?.lines?.length ?? 0) > 0 && (
                <div>
                  <p className="text-xs font-bold uppercase text-stone-500 mb-1">Company depot</p>
                  <ul className="space-y-1">
                    {data?.damages?.depot?.lines?.slice(0, 6).map((l, i) => (
                      <li key={i} className="text-stone-800">
                        {l.entryDate} · {l.productName} · <strong>{l.damageQty}</strong> dmg
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {(data?.damages?.outletLedgerDamages?.length ?? 0) > 0 && (
                <div>
                  <p className="text-xs font-bold uppercase text-stone-500 mb-1">Outlets</p>
                  <ul className="space-y-1">
                    {data?.damages?.outletLedgerDamages?.slice(0, 8).map((l, i) => (
                      <li key={i}>
                        {l.branchName} ({l.branchCode}) · {l.productName} · {l.damageQty}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
          <Link href="/manufacturing/trade/child/stock" className="text-emerald-800 text-xs font-semibold underline">
            Open stock ledger
          </Link>
        </MfgCard>
      </MfgDeskSection>

      <div className="grid gap-6 lg:grid-cols-2">
        <MfgDeskSection
          title="Odometer & hygiene"
          hint={`${data?.ops?.pendingOdometerCount ?? 0} km pending · ${data?.ops?.recentHygieneCount ?? 0} hygiene logs`}
        >
          <MfgCard className="p-4 space-y-2 text-sm max-h-72 overflow-y-auto">
            {(data?.ops?.pendingOdometerLogs ?? []).length === 0 &&
            (data?.ops?.recentHygieneLogs ?? []).length === 0 ? (
              <p className="text-stone-600">All clear.</p>
            ) : (
              <>
                {(data?.ops?.pendingOdometerLogs ?? []).map((log) => {
                  const id = String(log.id);
                  const vehicle = log.vehicle as { registrationNo?: string } | undefined;
                  const branch = log.retailBranch as { name?: string; code?: string } | undefined;
                  return (
                    <div key={id} className="rounded-lg border border-stone-100 p-2 flex justify-between gap-2">
                      <p className="text-xs">
                        <span className="font-semibold">{vehicle?.registrationNo ?? 'Vehicle'}</span> ·{' '}
                        {branch?.name} · {String(log.readingType)} · {Number(log.odometerKm)} km
                      </p>
                      <div className="flex gap-1 shrink-0">
                        <MfgBtn size="sm" onClick={() => reviewM.mutate({ logId: id, action: 'approve' })}>
                          OK
                        </MfgBtn>
                        <MfgBtn size="sm" variant="ghost" onClick={() => reviewM.mutate({ logId: id, action: 'reject' })}>
                          No
                        </MfgBtn>
                      </div>
                    </div>
                  );
                })}
                {(data?.ops?.recentHygieneLogs ?? []).map((h) => {
                  const id = String(h.id);
                  const cat = h.catalogItem as { name?: string } | undefined;
                  const branch = h.retailBranch as { name?: string } | undefined;
                  return (
                    <p key={id} className="text-xs text-stone-700 border-t border-stone-50 pt-2">
                      {cat?.name ?? 'Hygiene'} — {branch?.name} · {String(h.eventDate).slice(0, 10)}
                    </p>
                  );
                })}
              </>
            )}
            <Link href="/manufacturing/trade/child/field-ops" className="text-emerald-800 text-xs font-semibold underline block pt-2">
              Full field ops
            </Link>
          </MfgCard>
        </MfgDeskSection>

        <MfgDeskSection
          title={`Attendance — ${data?.workDate ?? 'today'}`}
          hint={`${data?.attendanceTotals?.present ?? 0} present · ${data?.attendanceTotals?.absent ?? 0} absent`}
        >
          <MfgCard className="p-0 overflow-hidden">
            <table className="min-w-full text-sm">
              <thead className="bg-stone-50 text-xs uppercase text-stone-500">
                <tr>
                  <th className="px-3 py-2 text-left">Outlet</th>
                  <th className="px-3 py-2 text-right">Present</th>
                  <th className="px-3 py-2 text-right">Absent</th>
                  <th className="px-3 py-2 text-right">Leave</th>
                </tr>
              </thead>
              <tbody>
                {(data?.attendance ?? []).map((a) => (
                  <tr key={a.retailBranchId} className="border-t border-stone-100">
                    <td className="px-3 py-2">
                      <Link
                        href={`/manufacturing/branches/${a.retailBranchId}/team`}
                        className="font-medium text-emerald-900 hover:underline"
                      >
                        {a.name}
                      </Link>
                      <span className="ml-1 font-mono text-xs text-stone-400">{a.code}</span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-emerald-800 font-semibold">{a.present}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-red-700">{a.absent}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{a.onLeave}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </MfgCard>
        </MfgDeskSection>
      </div>
    </div>
  );
}
