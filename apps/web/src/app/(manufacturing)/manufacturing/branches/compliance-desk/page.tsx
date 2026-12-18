'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { MfgResponsiveTable } from '@/components/manufacturing/mfg-responsive-data';
import {
  MfgCard,
  MfgInput,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';
import { branchComplianceNeedsAttention } from '@/features/manufacturing/branches/branch-premises';
import { cn } from '@/lib/utils';

type BranchRow = {
  retailBranchId: string;
  code: string;
  name: string;
  legalEntityId: string | null;
  legalEntityName: string | null;
  ops: {
    overdue: number;
    due: number;
    total: number;
    hygieneOverdue: number;
    maintenanceOverdue: number;
  };
  fleet: {
    vehicleCount: number;
    kmMtd: number;
    flaggedLogs: number;
    odometerNeedsStart: number;
    odometerNeedsEnd: number;
  };
  documents: { count: number; hasAny: boolean };
  premises: {
    complete: boolean;
    monthlyRentInr: number | null;
    rentAdvanceInr: number | null;
    landOwnerName: string | null;
    houseOwnerName: string | null;
  };
};

function inr(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return '—';
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

function rowNeedsAttention(b: BranchRow) {
  return branchComplianceNeedsAttention({
    opsOverdue: b.ops.overdue,
    opsDue: b.ops.due,
    premisesComplete: b.premises.complete,
    hasDocuments: b.documents.hasAny,
    fleetPending: b.fleet.odometerNeedsStart > 0 || b.fleet.odometerNeedsEnd > 0,
    flaggedLogs: b.fleet.flaggedLogs,
  });
}

type ViewFilter = 'attention' | 'all';

export default function BranchComplianceDeskPage() {
  const [view, setView] = useState<ViewFilter>('attention');
  const [search, setSearch] = useState('');

  const q = useQuery({
    queryKey: ['branch-compliance-overview'],
    queryFn: () => manufacturingApi.branchOpsComplianceOverview(),
  });

  const data = q.data as {
    asOfDate?: string;
    totals?: Record<string, number>;
    branches?: BranchRow[];
  } | undefined;

  const branches = data?.branches ?? [];
  const totals = data?.totals;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branches.filter((b) => {
      if (view === 'attention' && !rowNeedsAttention(b)) return false;
      if (!q) return true;
      const hay = [b.name, b.code, b.legalEntityName, b.premises.houseOwnerName, b.premises.landOwnerName]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [branches, view, search]);

  const grouped = useMemo(() => {
    const map = new Map<string, BranchRow[]>();
    for (const b of filtered) {
      const key = b.legalEntityName ?? b.legalEntityId ?? 'Other';
      const list = map.get(key) ?? [];
      list.push(b);
      map.set(key, list);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [filtered]);

  const attentionCount = useMemo(() => branches.filter(rowNeedsAttention).length, [branches]);

  if (q.isLoading) return <MfgLoadingPanel label="Loading compliance desk…" />;
  if (q.isError) {
    return (
      <div className="p-6">
        <MfgPageHeader title="Place & compliance desk" />
        <p className="text-sm text-red-700">Could not load overview. Check API permissions.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      <MfgPageHeader
        title="Place & compliance desk"
        subtitle={`${branches.length} outlets · ${attentionCount} need attention · ${data?.asOfDate ?? 'today'}`}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setView('attention')}
            className={cn(
              'rounded-full px-4 py-2 text-sm font-semibold transition',
              view === 'attention' ? 'bg-emerald-800 text-white' : 'bg-stone-100 text-stone-700',
            )}
          >
            Needs attention ({attentionCount})
          </button>
          <button
            type="button"
            onClick={() => setView('all')}
            className={cn(
              'rounded-full px-4 py-2 text-sm font-semibold transition',
              view === 'all' ? 'bg-emerald-800 text-white' : 'bg-stone-100 text-stone-700',
            )}
          >
            All outlets
          </button>
        </div>
        <MfgInput
          className="max-w-xs"
          placeholder="Search branch, code, company…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MfgCard className="p-4">
          <p className="text-xs font-medium text-stone-500 uppercase tracking-wide">Fleet km (MTD)</p>
          <p className="text-2xl font-bold text-stone-900 tabular-nums">{totals?.fleetKmMtd ?? 0}</p>
          <Link href="/manufacturing/fleet" className="text-xs text-emerald-800 underline mt-1 inline-block">
            Open fleet
          </Link>
        </MfgCard>
        <MfgCard className="p-4">
          <p className="text-xs font-medium text-stone-500 uppercase tracking-wide">Tools & hygiene</p>
          <p className="text-2xl font-bold text-stone-900 tabular-nums">{totals?.opsOverdue ?? 0}</p>
          <p className="text-xs text-stone-500 mt-1">{totals?.opsDue ?? 0} due soon</p>
          <Link
            href="/manufacturing/branches/reports/compliance"
            className="text-xs text-emerald-800 underline mt-1 inline-block"
          >
            Full compliance report
          </Link>
        </MfgCard>
        <MfgCard className="p-4">
          <p className="text-xs font-medium text-stone-500 uppercase tracking-wide">Odometer</p>
          <p className="text-2xl font-bold text-stone-900 tabular-nums">
            {(totals?.odometerNeedsStart ?? 0) + (totals?.odometerNeedsEnd ?? 0)}
          </p>
          <p className="text-xs text-stone-500 mt-1">{totals?.flaggedLogs ?? 0} flagged</p>
          <Link
            href="/manufacturing/branches/reports/compliance?tab=odometer"
            className="text-xs text-emerald-800 underline mt-1 inline-block"
          >
            Odometer report
          </Link>
        </MfgCard>
        <MfgCard className="p-4">
          <p className="text-xs font-medium text-stone-500 uppercase tracking-wide">Place records</p>
          <p className="text-2xl font-bold text-stone-900 tabular-nums">{totals?.missingPremises ?? 0}</p>
          <p className="text-xs text-stone-500 mt-1">{totals?.missingDocuments ?? 0} without docs</p>
        </MfgCard>
      </div>

      {filtered.length === 0 && (
        <MfgCard className="p-8 text-center text-sm text-stone-600">
          {view === 'attention' ? 'All clear — no outlets match attention filters.' : 'No branches match search.'}
        </MfgCard>
      )}

      {grouped.map(([company, rows]) => (
        <MfgCard key={company} className="p-0 overflow-hidden">
          <div className="border-b border-stone-100 px-4 py-3 bg-stone-50/80">
            <h2 className="text-sm font-bold text-stone-800">{company}</h2>
            <p className="text-xs text-stone-500">{rows.length} outlet(s) in view</p>
          </div>
          <MfgResponsiveTable<BranchRow>
            rowKey={(b) => b.retailBranchId}
            rows={rows}
            mobileTitle={(b) => b.name}
            mobileSubtitle={(b) => b.code}
            mobileActions={(b) => (
              <Link
                href={`/manufacturing/branches/${b.retailBranchId}`}
                className="text-xs font-semibold text-emerald-800 underline"
              >
                Open branch
              </Link>
            )}
            columns={[
              {
                key: 'outlet',
                label: 'Outlet',
                mobilePrimary: true,
                render: (b) => (
                  <div>
                    <Link
                      href={`/manufacturing/branches/${b.retailBranchId}`}
                      className="font-semibold text-emerald-900 hover:underline"
                    >
                      {b.name}
                    </Link>
                    <p className="text-xs text-stone-500">{b.code}</p>
                  </div>
                ),
              },
              {
                key: 'fleet',
                label: 'Fleet',
                render: (b) => (
                  <div className="text-sm tabular-nums">
                    <p>{b.fleet.kmMtd} km MTD</p>
                    {(b.fleet.odometerNeedsStart > 0 || b.fleet.odometerNeedsEnd > 0 || b.fleet.flaggedLogs > 0) && (
                      <p className="text-xs text-amber-800">
                        km pending {b.fleet.odometerNeedsStart}/{b.fleet.odometerNeedsEnd}
                        {b.fleet.flaggedLogs > 0 ? ` · ${b.fleet.flaggedLogs} flagged` : ''}
                      </p>
                    )}
                  </div>
                ),
              },
              {
                key: 'ops',
                label: 'Tools & hygiene',
                render: (b) => (
                  <div className="text-sm">
                    {b.ops.overdue > 0 ? (
                      <MfgStatusChip status="OVERDUE" />
                    ) : b.ops.due > 0 ? (
                      <span className="text-amber-800 font-medium">{b.ops.due} due</span>
                    ) : (
                      <MfgStatusChip status="ACTIVE" />
                    )}
                    <Link
                      href={`/manufacturing/branches/${b.retailBranchId}/operations`}
                      className="block text-xs text-emerald-800 underline mt-1"
                    >
                      Log work
                    </Link>
                  </div>
                ),
              },
              {
                key: 'place',
                label: 'Place / accounts',
                mobileSecondary: true,
                render: (b) => (
                  <div className="text-sm space-y-1">
                    {!b.premises.complete && (
                      <span className="text-xs font-semibold text-amber-800">Incomplete</span>
                    )}
                    {b.premises.complete && (
                      <p className="text-stone-700 text-xs">
                        Rent {inr(b.premises.monthlyRentInr)} · Adv {inr(b.premises.rentAdvanceInr)}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-x-2 gap-y-1 text-xs">
                      <Link
                        href={`/manufacturing/branches/${b.retailBranchId}/settings?tab=premises`}
                        className="text-emerald-800 underline"
                      >
                        Edit place
                      </Link>
                      {b.premises.monthlyRentInr != null && b.premises.monthlyRentInr > 0 && (
                        <Link
                          href={`/manufacturing/branches/${b.retailBranchId}/expenses?prefill=rent`}
                          className="text-emerald-800 underline font-medium"
                        >
                          Record rent
                        </Link>
                      )}
                      {b.premises.rentAdvanceInr != null && b.premises.rentAdvanceInr > 0 && (
                        <Link
                          href={`/manufacturing/branches/${b.retailBranchId}/expenses?prefill=advance`}
                          className="text-emerald-800 underline"
                        >
                          Record advance
                        </Link>
                      )}
                    </div>
                  </div>
                ),
              },
            ]}
          />
        </MfgCard>
      ))}
    </div>
  );
}
