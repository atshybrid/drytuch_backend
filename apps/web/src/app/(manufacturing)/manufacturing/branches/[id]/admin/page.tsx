'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  CalendarCheck,
  ChevronRight,
  ClipboardList,
  FileArchive,
  FileUp,
  IndianRupee,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import { MfgBtn, MfgCard } from '@/components/manufacturing/manufacturing-ui';
import { MfgBranchCashWhereMap } from '@/components/manufacturing/mfg-branch-cash-where-map';
import { MfgBranchCashFlowNote } from '@/components/manufacturing/mfg-branch-cash-flow-note';
import { buildBranchCashSnapshot } from '@/components/manufacturing/mfg-branch-cash-snapshot';
import { mfgCanBranchHq } from '@/features/manufacturing/branches/branch-permissions';
import { getMfgPermissions } from '@/lib/mfg-permissions';

type LinkItem = { href: string; label: string; desc: string; icon: React.ComponentType<{ size?: number }> };

function AdminLink({ item }: { item: LinkItem }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className="flex items-center gap-3 rounded-xl border border-stone-200 bg-white px-4 py-3 hover:border-stone-400 hover:bg-stone-50 transition group"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-stone-600 group-hover:bg-stone-200">
        <Icon size={18} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-stone-900">{item.label}</p>
        <p className="text-xs text-stone-500 truncate">{item.desc}</p>
      </div>
      <ChevronRight size={16} className="text-stone-400 shrink-0" />
    </Link>
  );
}

export default function BranchAdminPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const perms = getMfgPermissions();
  const [uploading, setUploading] = useState(false);
  const [legacyPreview, setLegacyPreview] = useState<Record<string, unknown> | null>(null);

  const legacyPreviewM = useMutation({
    mutationFn: () => manufacturingApi.previewLegacyCashLedgerSync({ retailBranchId: id }),
    onSuccess: (data) => {
      setLegacyPreview(data);
      toast.message('Preview ready — review before apply');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Preview failed'),
  });

  const legacyApplyM = useMutation({
    mutationFn: () =>
      manufacturingApi.applyLegacyCashLedgerSync({ retailBranchId: id, confirm: true }),
    onSuccess: (data) => {
      const posted = Number(data.ledgerPosted ?? 0);
      const created = Number(data.paymentsCreated ?? 0);
      toast.success(`Synced: ${posted} ledger entries (${created} payments created)`);
      setLegacyPreview(null);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Apply failed'),
  });

  const q = useQuery({
    queryKey: ['mfg-retail-branch', id],
    queryFn: () => manufacturingApi.getRetailBranch(id),
  });

  const cashQ = useQuery({
    queryKey: ['mfg-branch-cash-position', id],
    queryFn: () => manufacturingApi.treasuryCashPosition(id),
    enabled: mfgCanBranchHq(perms),
  });

  const cashSummary = cashQ.data?.cashSummary as Record<string, unknown> | undefined;
  const monthFlow = (cashQ.data?.monthCashFlow ?? cashSummary?.monthCashFlow) as
    | { periodIn?: number; periodOut?: number; net?: number }
    | undefined;
  const cashDesk = cashQ.data?.cashDesk as {
    alerts?: Array<{ id: string; tone: string; title: string; message: string }>;
    billers?: Array<{ operatorName: string; cashInDrawer: number; isStaleOpen: boolean }>;
    staleOpenCount?: number;
    pendingApprovalCount?: number;
  } | undefined;

  if (!mfgCanBranchHq(perms)) {
    return (
      <MfgCard className="p-6 text-sm text-stone-500">
        HQ control panel is only visible to company administrators.
      </MfgCard>
    );
  }

  const branch = q.data?.branch as Record<string, unknown> | undefined;
  const branchType = String(branch?.branchType ?? 'DIRECT');

  const financeLinks: LinkItem[] = [
    { href: `/manufacturing/branches/${id}/compliance`, label: 'P&L & GSTR-1', desc: 'Branch profit slice & GST return data', icon: FileArchive },
    { href: `/manufacturing/branches/reports?branchId=${id}`, label: 'Sales report', desc: 'Bills & revenue for this branch', icon: BarChart3 },
    { href: `/manufacturing/branches/${id}/incentives`, label: 'Incentives', desc: 'Rules, calculate & push to payroll', icon: TrendingUp },
  ];

  const opsLinks: LinkItem[] = [
    { href: `/manufacturing/branches/${id}/audits`, label: 'Stock audits', desc: 'Approve variance & deductions', icon: ClipboardList },
    { href: '/manufacturing/stock-transfers/new', label: 'Transfer stock in', desc: 'Factory → branch warehouse', icon: Truck },
    { href: `/manufacturing/expenses?branchId=${id}`, label: 'All expenses (filtered)', desc: 'Company-wide expense view', icon: IndianRupee },
    { href: '/manufacturing/branches/sale-returns', label: 'Sale returns (primary outlets)', desc: 'Approve refunds — stock & cash book', icon: IndianRupee },
    { href: '/manufacturing/trade/child/branches', label: 'Child desk — sale returns', desc: 'Child GST outlet refund approvals', icon: Truck },
  ];

  if (branchType === 'MOVING') {
    opsLinks.push({
      href: `/manufacturing/branches/${id}/day-close`,
      label: 'Day close history',
      desc: 'Stall end-of-day records',
      icon: CalendarCheck,
    });
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-lg font-semibold text-stone-900">HQ control panel</h2>
        <p className="text-sm text-stone-500 mt-1">
          Company-only tools — incentives, GST, transfers & compliance. Branch managers don&apos;t see this section.
        </p>
      </div>

      <MfgCard className="p-4 space-y-3">
        <p className="font-semibold text-sm flex items-center gap-2">
          <IndianRupee size={16} /> Branch cash desk
        </p>
        {cashQ.isLoading ? (
          <p className="text-sm text-stone-500">Loading cash position…</p>
        ) : cashQ.isError ? (
          <p className="text-sm text-stone-500">Could not load cash position.</p>
        ) : (
          <>
            <MfgBranchCashWhereMap
              snapshot={buildBranchCashSnapshot((cashQ.data ?? {}) as Record<string, unknown>)}
              billers={(cashDesk?.billers ?? []).map((b) => ({
                operatorName: String(b.operatorName ?? 'Biller'),
                businessDate: '',
                cashInDrawer: Number(b.cashInDrawer ?? 0),
                needsManagerApproval: Boolean((b as { needsManagerApproval?: boolean }).needsManagerApproval),
              }))}
              ledgerHref={`/manufacturing/accounts/branch-cash?branch=${encodeURIComponent(id)}`}
            />
            <MfgBranchCashFlowNote />
            <div className="rounded-lg bg-stone-50 border border-stone-200 px-3 py-2 text-sm">
              <p className="text-xs text-stone-600 font-semibold">Cash ledger movement (this month)</p>
              <p className="text-lg font-bold tabular-nums text-stone-900">
                {formatInr(Number(monthFlow?.net ?? 0))} net
              </p>
              <p className="text-2xs text-stone-500">
                In {formatInr(Number(monthFlow?.periodIn ?? 0))} · Out{' '}
                {formatInr(Number(monthFlow?.periodOut ?? 0))} — not the same as physical total above
              </p>
            </div>
            {(cashDesk?.staleOpenCount ?? 0) > 0 || (cashDesk?.pendingApprovalCount ?? 0) > 0 ? (
              <div className="space-y-2">
                {(cashDesk?.alerts ?? []).slice(0, 4).map((a) => (
                  <div
                    key={a.id}
                    className={`rounded-lg border px-3 py-2 text-sm ${
                      a.tone === 'danger'
                        ? 'bg-red-50 border-red-200 text-red-950'
                        : a.tone === 'warning'
                          ? 'bg-amber-50 border-amber-200 text-amber-950'
                          : 'bg-stone-50 border-stone-200 text-stone-800'
                    }`}
                  >
                    <p className="font-semibold">{a.title}</p>
                    <p className="text-xs mt-0.5 opacity-90">{a.message}</p>
                  </div>
                ))}
                <p className="text-xs text-stone-500">
                  Branch manager approves handovers on mobile → Cash ledger or Dashboard bell.
                </p>
              </div>
            ) : (
              <p className="text-xs text-stone-500">No stale counters or pending handovers.</p>
            )}
          </>
        )}
      </MfgCard>

      <section className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wide text-stone-500">Finance & GST</p>
        {financeLinks.map((item) => <AdminLink key={item.href} item={item} />)}
      </section>

      <section className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wide text-stone-500">Operations</p>
        {opsLinks.map((item) => <AdminLink key={item.href} item={item} />)}
      </section>

      <MfgCard className="p-4 space-y-3">
        <p className="font-semibold text-sm flex items-center gap-2">
          <IndianRupee size={16} /> Legacy cash ledger sync
        </p>
        <p className="text-sm text-stone-600">
          Old CASH bills that never created payment rows or cash-book entries. Preview first, then apply once.
          Idempotent — safe to re-run.
        </p>
        <div className="flex flex-wrap gap-2">
          <MfgBtn
            size="sm"
            variant="secondary"
            disabled={legacyPreviewM.isPending}
            onClick={() => legacyPreviewM.mutate()}
          >
            Preview
          </MfgBtn>
          <MfgBtn
            size="sm"
            disabled={!legacyPreview || legacyApplyM.isPending || Number(legacyPreview.ledgerEntriesToPost ?? 0) === 0}
            onClick={() => {
              if (
                !window.confirm(
                  `Post ${String(legacyPreview?.ledgerEntriesToPost ?? 0)} cash ledger entries (${formatInr(Number(legacyPreview?.totalAmount ?? 0))})?`,
                )
              ) {
                return;
              }
              legacyApplyM.mutate();
            }}
          >
            Apply sync
          </MfgBtn>
        </div>
        {legacyPreview ? (
          <p className="text-sm text-stone-700">
            Bills to fix: <strong>{Number(legacyPreview.billCount ?? 0)}</strong> · Payments to create:{' '}
            <strong>{Number(legacyPreview.paymentsToCreate ?? 0)}</strong> · Total{' '}
            <strong>{formatInr(Number(legacyPreview.totalAmount ?? 0))}</strong>
            {Number(legacyPreview.alreadySynced ?? 0) > 0 ? (
              <span className="text-stone-500">
                {' '}
                · Already synced: {Number(legacyPreview.alreadySynced)}
              </span>
            ) : null}
          </p>
        ) : null}
      </MfgCard>

      <MfgCard className="p-4 space-y-3">
        <p className="font-semibold text-sm flex items-center gap-2"><FileUp size={16} /> Branch agreement</p>
        {branch?.agreementDocUrl ? (
          <a href={String(branch.agreementDocUrl)} target="_blank" rel="noreferrer" className="text-sm text-emerald-800 underline">
            View current agreement
          </a>
        ) : (
          <p className="text-sm text-stone-500">No agreement on file.</p>
        )}
        <label className="inline-flex items-center gap-2 text-sm text-stone-600 cursor-pointer rounded-lg border border-stone-200 px-3 py-2 hover:bg-stone-50">
          <FileUp size={14} />
          {uploading ? 'Uploading…' : 'Upload PDF / image'}
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            className="hidden"
            disabled={uploading}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setUploading(true);
              try {
                await manufacturingApi.uploadBranchAgreement(id, file);
                toast.success('Agreement uploaded');
                qc.invalidateQueries({ queryKey: ['mfg-retail-branch', id] });
              } catch (err) {
                toast.error(err instanceof ApiError ? err.message : 'Upload failed');
              } finally {
                setUploading(false);
                e.target.value = '';
              }
            }}
          />
        </label>
      </MfgCard>

      <p className="text-xs text-stone-400">
        Network-wide HQ tools:{' '}
        <Link href="/manufacturing/branches/filing" className="underline">GST filing</Link>
        · <Link href="/manufacturing/branches/transfers/planner" className="underline">Transfer planner</Link>
        · <Link href="/manufacturing/trade/child/branches" className="underline">Outlet requests</Link>
      </p>
    </div>
  );
}
