'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Calculator, Check, FileText, Plus, Printer, Trash2, Wallet } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import {
  pdfBranchCommissionStatement,
  printBranchCommissionStatement,
} from '@/features/manufacturing/branches/branch-print.util';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgSelect,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';

function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

type ItemRule = { variantId: string; amountPerUnit: number };
type SalesSlab = { minSales: number; percent: number };

type SplitPreset = 'MANAGER_100' | 'SALES_100' | 'ASSISTANT_100' | 'CUSTOM';

const SPLIT_PRESETS: Array<{
  id: SplitPreset;
  title: string;
  detail: string;
  manager: number;
  sales: number;
  assistant: number;
}> = [
  {
    id: 'MANAGER_100',
    title: 'Branch manager — 100%',
    detail: 'Full incentive goes to the outlet manager.',
    manager: 100,
    sales: 0,
    assistant: 0,
  },
  {
    id: 'SALES_100',
    title: 'Sales / billers — 100%',
    detail: 'Split equally among sales staff on this outlet.',
    manager: 0,
    sales: 100,
    assistant: 0,
  },
  {
    id: 'ASSISTANT_100',
    title: 'Counter assistant — 100%',
    detail: 'Full incentive goes to counter / assistant role.',
    manager: 0,
    sales: 0,
    assistant: 100,
  },
  {
    id: 'CUSTOM',
    title: 'Custom mix',
    detail: 'Set % for manager, sales pool, and assistant (must total 100%).',
    manager: 60,
    sales: 30,
    assistant: 10,
  },
];

function inferSplitPreset(manager: number, sales: number, assistant: number): SplitPreset {
  if (manager === 100 && sales === 0 && assistant === 0) return 'MANAGER_100';
  if (manager === 0 && sales === 100 && assistant === 0) return 'SALES_100';
  if (manager === 0 && sales === 0 && assistant === 100) return 'ASSISTANT_100';
  return 'CUSTOM';
}

function staffRoleLabel(role: string | undefined) {
  switch (role) {
    case 'MANAGER':
      return 'Branch manager';
    case 'SALES':
      return 'Sales / biller';
    case 'ASSISTANT':
      return 'Counter assistant';
    default:
      return role?.replace(/_/g, ' ') ?? 'Staff';
  }
}

export default function BranchIncentivesPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [month, setMonth] = useState(currentMonth());

  const branchQ = useQuery({
    queryKey: ['mfg-retail-branch', id],
    queryFn: () => manufacturingApi.getRetailBranch(id),
  });

  const configQ = useQuery({
    queryKey: ['mfg-branch-incentive-config', id],
    queryFn: () => manufacturingApi.branchIncentiveConfig(id),
  });

  const payCycleQ = useQuery({
    queryKey: ['mfg-hrm-geo'],
    queryFn: () => manufacturingApi.hrmGeoConfig(),
  });
  const incentivePeriod = (payCycleQ.data as { incentivePeriod?: { month: string; salesFrom: string; salesTo: string; creditDate: string } })
    ?.incentivePeriod;

  const runsQ = useQuery({
    queryKey: ['mfg-branch-incentive-runs', id],
    queryFn: () => manufacturingApi.branchIncentiveRuns(id),
  });

  const productsQ = useQuery({
    queryKey: ['mfg-products-fg'],
    queryFn: () => manufacturingApi.products({ kind: 'FINISHED_GOOD' }),
  });

  const branch = branchQ.data?.branch as Record<string, unknown> | undefined;
  const cfg = configQ.data?.incentiveConfig as Record<string, unknown> | undefined;
  const staff = (branch?.staff ?? []) as Array<{
    staffRole?: string;
    employee: { id: string; fullName: string };
  }>;

  const [form, setForm] = useState({
    schemeName: 'Outlet sales incentive',
    salesPercent: 0,
    manager: 60,
    sales: 30,
    assistant: 10,
    eligibleMode: 'ALL',
    damageDeductionTarget: 'BRANCH_POOL',
    commissionPct: 0,
    partnerPan: '',
    commissionTdsPct: 10,
  });
  const [itemRules, setItemRules] = useState<ItemRule[]>([]);
  const [salesSlabs, setSalesSlabs] = useState<SalesSlab[]>([]);
  const [newSlab, setNewSlab] = useState({ minSales: 100000, percent: 1 });
  const [eligibleIds, setEligibleIds] = useState<string[]>([]);
  const [newRule, setNewRule] = useState({ variantId: '', amountPerUnit: 0 });
  const [commissionStmt, setCommissionStmt] = useState<Record<string, unknown> | null>(null);
  const [splitPreset, setSplitPreset] = useState<SplitPreset>('CUSTOM');
  const appliedIncentiveMonth = useRef(false);

  useEffect(() => {
    if (!incentivePeriod?.month || appliedIncentiveMonth.current) return;
    appliedIncentiveMonth.current = true;
    setMonth(incentivePeriod.month);
  }, [incentivePeriod?.month]);

  useEffect(() => {
    if (!cfg) return;
    const split = (cfg.split ?? { manager: 60, sales: 30, assistant: 10 }) as Record<string, number>;
    setForm({
      schemeName: String(cfg.schemeName ?? 'Outlet sales incentive'),
      salesPercent: Number(cfg.salesPercent ?? 0),
      manager: Number(split.manager ?? 60),
      sales: Number(split.sales ?? 30),
      assistant: Number(split.assistant ?? 10),
      eligibleMode: String(cfg.eligibleMode ?? 'ALL'),
      damageDeductionTarget: String(cfg.damageDeductionTarget ?? 'BRANCH_POOL'),
      commissionPct: Number(configQ.data?.commissionPct ?? 0),
      partnerPan: String(branch?.partnerPan ?? ''),
      commissionTdsPct: Number(branch?.commissionTdsPct ?? 10),
    });
    setItemRules((cfg.itemRules as ItemRule[]) ?? []);
    setSalesSlabs((cfg.salesSlabs as SalesSlab[]) ?? []);
    setEligibleIds((cfg.eligibleEmployeeIds as string[]) ?? []);
    setSplitPreset(
      inferSplitPreset(
        Number(split.manager ?? 60),
        Number(split.sales ?? 30),
        Number(split.assistant ?? 10),
      ),
    );
  }, [cfg, configQ.data?.commissionPct, branch?.partnerPan, branch?.commissionTdsPct]);

  const applySplitPreset = (preset: SplitPreset) => {
    setSplitPreset(preset);
    const row = SPLIT_PRESETS.find((p) => p.id === preset);
    if (!row || preset === 'CUSTOM') return;
    setForm((f) => ({ ...f, manager: row.manager, sales: row.sales, assistant: row.assistant }));
  };

  const saveM = useMutation({
    mutationFn: async () => {
      await manufacturingApi.updateBranchIncentiveConfig(id, {
        schemeName: form.schemeName.trim() || 'Outlet sales incentive',
        salesPercent: form.salesPercent,
        split: { manager: form.manager, sales: form.sales, assistant: form.assistant },
        eligibleMode: form.eligibleMode,
        eligibleEmployeeIds: form.eligibleMode === 'SELECTED' ? eligibleIds : [],
        damageDeductionTarget: form.damageDeductionTarget,
        commissionPct: form.commissionPct,
        itemRules,
        salesSlabs,
      });
      if (branch?.branchType === 'CHANNEL_PARTNER') {
        await manufacturingApi.updateRetailBranch(id, {
          partnerPan: form.partnerPan,
          commissionTdsPct: form.commissionTdsPct,
        });
      }
    },
    onSuccess: () => {
      toast.success('Incentive rules saved');
      qc.invalidateQueries({ queryKey: ['mfg-branch-incentive-config', id] });
      qc.invalidateQueries({ queryKey: ['mfg-retail-branch', id] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const calcM = useMutation({
    mutationFn: () => manufacturingApi.calculateBranchIncentive(id, month),
    onSuccess: () => {
      toast.success('Month-end incentive calculated');
      qc.invalidateQueries({ queryKey: ['mfg-branch-incentive-runs', id] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Calculation failed'),
  });

  const finalizeM = useMutation({
    mutationFn: (runId: string) => manufacturingApi.finalizeBranchIncentive(runId),
    onSuccess: () => {
      toast.success('Incentive run finalized');
      qc.invalidateQueries({ queryKey: ['mfg-branch-incentive-runs', id] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Finalize failed'),
  });

  const pushPayrollM = useMutation({
    mutationFn: (runId: string) => manufacturingApi.pushBranchIncentiveToPayroll(runId),
    onSuccess: (data) => {
      toast.success(`Pushed to payroll (${data.pushedCount ?? 0} employees)`);
      qc.invalidateQueries({ queryKey: ['mfg-branch-incentive-runs', id] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Payroll push failed'),
  });

  const commissionM = useMutation({
    mutationFn: () => manufacturingApi.branchCommissionStatement(id, month),
    onSuccess: (data) => {
      const s = data.statement as Record<string, unknown> | undefined;
      if (s) setCommissionStmt(s);
      toast.success(
        `Commission ${formatInr(Number(s?.commissionAmount ?? 0))} · TDS ${formatInr(Number(s?.tdsAmount ?? 0))} · Pay ${formatInr(Number(s?.netPayable ?? 0))}`,
      );
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Commission calc failed'),
  });

  const runs = (runsQ.data?.runs ?? []) as Array<Record<string, unknown>>;
  const products = (productsQ.data?.products ?? []) as Array<{
    id: string;
    name: string;
    variants?: Array<{ id: string; variantName: string }>;
  }>;

  const variantOptions = products.flatMap((p) =>
    (p.variants ?? []).map((v) => ({
      id: v.id,
      label: `${p.name} — ${v.variantName}`,
    })),
  );

  const variantLabel = (variantId: string) =>
    variantOptions.find((v) => v.id === variantId)?.label ?? variantId.slice(0, 8);

  if (branchQ.isLoading || configQ.isLoading) return <MfgLoadingPanel label="Loading incentives…" />;

  const splitTotal = form.manager + form.sales + form.assistant;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center gap-3">
        <Link href={`/manufacturing/branches/${id}`} className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader title="Incentive rules" subtitle={String(branch?.name ?? 'Branch')} />
      </div>

      <MfgCard className="p-4 space-y-4">
        <p className="font-semibold">Sales-based incentive</p>
        <p className="text-sm text-stone-500">
          Name your scheme, set slabs (e.g. ₹1,00,000 → 2% commission), and split 100% between manager, billers (sales), and assistant.
          Only staff marked <strong>incentive eligible</strong> in HR receive a share. Fallback % applies when no slab matches.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <MfgField label="Scheme name">
              <MfgInput
                value={form.schemeName}
                onChange={(e) => setForm((f) => ({ ...f, schemeName: e.target.value }))}
                placeholder="e.g. Q4 counter incentive"
              />
            </MfgField>
          </div>
          <MfgField label="Fallback sales % (no slab)">
            <MfgInput
              type="number"
              min={0}
              step={0.1}
              value={form.salesPercent}
              onChange={(e) => setForm((f) => ({ ...f, salesPercent: Number(e.target.value) }))}
            />
          </MfgField>
          <MfgField label="Damage deduct from">
            <MfgSelect
              value={form.damageDeductionTarget}
              onChange={(e) => setForm((f) => ({ ...f, damageDeductionTarget: e.target.value }))}
            >
              <option value="BRANCH_POOL">Branch pool (split)</option>
              <option value="ROLE_POOL">Role pool</option>
              <option value="EMPLOYEE">Specific employee</option>
            </MfgSelect>
          </MfgField>
          <MfgField label="Eligible staff">
            <MfgSelect
              value={form.eligibleMode}
              onChange={(e) => setForm((f) => ({ ...f, eligibleMode: e.target.value }))}
            >
              <option value="ALL">All branch staff</option>
              <option value="SELECTED">Selected only</option>
            </MfgSelect>
          </MfgField>
          {branch?.branchType === 'CHANNEL_PARTNER' ? (
            <>
              <MfgField label="Commission % on net profit">
                <MfgInput
                  type="number"
                  min={0}
                  max={100}
                  value={form.commissionPct}
                  onChange={(e) => setForm((f) => ({ ...f, commissionPct: Number(e.target.value) }))}
                />
              </MfgField>
              <MfgField label="Partner PAN">
                <MfgInput
                  value={form.partnerPan}
                  onChange={(e) => setForm((f) => ({ ...f, partnerPan: e.target.value.toUpperCase() }))}
                  placeholder="ABCDE1234F"
                />
              </MfgField>
              <MfgField label="TDS % (194H)">
                <MfgInput
                  type="number"
                  min={0}
                  max={100}
                  value={form.commissionTdsPct}
                  onChange={(e) => setForm((f) => ({ ...f, commissionTdsPct: Number(e.target.value) }))}
                />
              </MfgField>
            </>
          ) : null}
        </div>

        {form.eligibleMode === 'SELECTED' && staff.length > 0 ? (
          <div className="space-y-2 overflow-x-auto rounded-xl border border-stone-200">
            <table className="min-w-full text-sm">
              <thead className="bg-stone-50 text-left text-xs font-semibold uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="px-3 py-2 w-10">In</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Outlet role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {staff.map((s) => {
                  const checked = eligibleIds.includes(s.employee.id);
                  return (
                    <tr key={s.employee.id} className={checked ? 'bg-emerald-50/50' : undefined}>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          aria-label={`Include ${s.employee.fullName}`}
                          onChange={() =>
                            setEligibleIds((ids) =>
                              checked ? ids.filter((x) => x !== s.employee.id) : [...ids, s.employee.id],
                            )
                          }
                        />
                      </td>
                      <td className="px-3 py-2 font-medium text-stone-900">{s.employee.fullName}</td>
                      <td className="px-3 py-2 text-stone-600">{staffRoleLabel(s.staffRole)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}

        <p className="font-semibold pt-2">Sales slabs</p>
        <div className="space-y-2">
          {salesSlabs.map((s, idx) => (
            <div key={idx} className="flex items-center justify-between rounded-lg border border-stone-100 px-3 py-2 text-sm">
              <span>
                From {formatInr(s.minSales)} → {s.percent}% of monthly sales
              </span>
              <MfgBtn size="sm" variant="ghost" onClick={() => setSalesSlabs((rows) => rows.filter((_, i) => i !== idx))}>
                <Trash2 size={14} />
              </MfgBtn>
            </div>
          ))}
          <div className="grid gap-2 sm:grid-cols-3 items-end">
            <MfgField label="Min monthly sales (₹)">
              <MfgInput
                type="number"
                min={0}
                value={newSlab.minSales}
                onChange={(e) => setNewSlab((r) => ({ ...r, minSales: Number(e.target.value) }))}
              />
            </MfgField>
            <MfgField label="Incentive %">
              <MfgInput
                type="number"
                min={0}
                step={0.1}
                value={newSlab.percent}
                onChange={(e) => setNewSlab((r) => ({ ...r, percent: Number(e.target.value) }))}
              />
            </MfgField>
            <MfgBtn
              variant="secondary"
              disabled={newSlab.minSales < 0 || newSlab.percent <= 0}
              onClick={() => {
                setSalesSlabs((rows) =>
                  [...rows, { ...newSlab }].sort((a, b) => a.minSales - b.minSales),
                );
              }}
            >
              <Plus size={14} className="mr-1" /> Add slab
            </MfgBtn>
          </div>
        </div>

        <p className="font-semibold pt-2">Item-wise incentive (₹ per unit sold)</p>
        <div className="space-y-2">
          {itemRules.map((r, idx) => (
            <div key={r.variantId} className="flex items-center justify-between rounded-lg border border-stone-100 px-3 py-2 text-sm">
              <span>{variantLabel(r.variantId)} — {formatInr(r.amountPerUnit)}/unit</span>
              <MfgBtn size="sm" variant="ghost" onClick={() => setItemRules((rules) => rules.filter((_, i) => i !== idx))}>
                <Trash2 size={14} />
              </MfgBtn>
            </div>
          ))}
          <div className="grid gap-2 sm:grid-cols-3 items-end">
            <MfgField label="Product variant">
              <MfgSelect value={newRule.variantId} onChange={(e) => setNewRule((r) => ({ ...r, variantId: e.target.value }))}>
                <option value="">Select…</option>
                {variantOptions.map((v) => (
                  <option key={v.id} value={v.id}>{v.label}</option>
                ))}
              </MfgSelect>
            </MfgField>
            <MfgField label="₹ per unit">
              <MfgInput
                type="number"
                min={0}
                value={newRule.amountPerUnit}
                onChange={(e) => setNewRule((r) => ({ ...r, amountPerUnit: Number(e.target.value) }))}
              />
            </MfgField>
            <MfgBtn
              variant="secondary"
              disabled={!newRule.variantId || newRule.amountPerUnit <= 0}
              onClick={() => {
                if (itemRules.some((r) => r.variantId === newRule.variantId)) {
                  toast.error('Variant already added');
                  return;
                }
                setItemRules((rules) => [...rules, { ...newRule }]);
                setNewRule({ variantId: '', amountPerUnit: 0 });
              }}
            >
              <Plus size={14} className="mr-1" /> Add rule
            </MfgBtn>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50/60 p-4 pt-3">
          <div>
            <p className="font-semibold text-stone-900">Who gets the incentive?</p>
            <p className="text-sm text-stone-600 mt-1">
              Slabs calculate total ₹ first. Then this split shares it by <strong>outlet role</strong> (not person name).
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {SPLIT_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applySplitPreset(p.id)}
                className={`rounded-xl border px-3 py-2.5 text-left transition ${
                  splitPreset === p.id
                    ? 'border-emerald-600 bg-white shadow-sm ring-1 ring-emerald-600/30'
                    : 'border-stone-200 bg-white hover:border-stone-300'
                }`}
              >
                <span className="block text-sm font-semibold text-stone-900">{p.title}</span>
                <span className="block text-xs text-stone-500 mt-0.5">{p.detail}</span>
              </button>
            ))}
          </div>
          {splitPreset === 'CUSTOM' ? (
            <div className="grid gap-3 sm:grid-cols-3 border-t border-stone-200 pt-3">
              <MfgField label="Branch manager %">
                <MfgInput
                  type="number"
                  min={0}
                  max={100}
                  value={form.manager}
                  onChange={(e) => {
                    setSplitPreset('CUSTOM');
                    setForm((f) => ({ ...f, manager: Number(e.target.value) }));
                  }}
                />
              </MfgField>
              <MfgField label="Sales / billers % (shared)">
                <MfgInput
                  type="number"
                  min={0}
                  max={100}
                  value={form.sales}
                  onChange={(e) => {
                    setSplitPreset('CUSTOM');
                    setForm((f) => ({ ...f, sales: Number(e.target.value) }));
                  }}
                />
              </MfgField>
              <MfgField label="Counter assistant %">
                <MfgInput
                  type="number"
                  min={0}
                  max={100}
                  value={form.assistant}
                  onChange={(e) => {
                    setSplitPreset('CUSTOM');
                    setForm((f) => ({ ...f, assistant: Number(e.target.value) }));
                  }}
                />
              </MfgField>
            </div>
          ) : (
            <p className="text-sm text-emerald-900 bg-emerald-50 border border-emerald-100 rounded-lg px-3 py-2">
              Active: manager {form.manager}% · sales pool {form.sales}% · assistant {form.assistant}%
            </p>
          )}
          {splitTotal !== 100 ? (
            <p className="text-sm text-amber-800">Total is {splitTotal}% — adjust so manager + sales + assistant = 100%.</p>
          ) : (
            <p className="text-sm text-stone-600">
              Example on ₹100 incentive: manager ₹{form.manager}, sales staff share ₹{form.sales}, assistant ₹
              {form.assistant}.
            </p>
          )}
        </div>

        <div className="flex gap-2 pt-2">
          <MfgBtn disabled={splitTotal !== 100 || saveM.isPending} onClick={() => saveM.mutate()}>Save rules</MfgBtn>
          <Link href={`/manufacturing/branches/${id}/compliance`}>
            <MfgBtn variant="secondary">P&L & GSTR slice</MfgBtn>
          </Link>
        </div>
      </MfgCard>

      <MfgCard className="p-4 space-y-3">
        <p className="font-semibold flex items-center gap-2"><Calculator size={16} /> Month-end calculation</p>
        {incentivePeriod ? (
          <p className="text-sm text-stone-600">
            Sales window for <strong>{incentivePeriod.month}</strong>: {incentivePeriod.salesFrom.slice(0, 10)} →{' '}
            {incentivePeriod.salesTo.slice(0, 10)} · Suggested credit {incentivePeriod.creditDate.slice(0, 10)} (
            <Link href="/manufacturing/hrm/settings" className="text-emerald-800 underline">change in HR settings</Link>
            )
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2 items-end">
          <MfgField label="Month">
            <MfgInput type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          </MfgField>
          <MfgBtn disabled={calcM.isPending} onClick={() => calcM.mutate()}>Calculate</MfgBtn>
          {branch?.branchType === 'CHANNEL_PARTNER' ? (
            <MfgBtn variant="secondary" disabled={commissionM.isPending} onClick={() => commissionM.mutate()}>
              Partner commission + TDS
            </MfgBtn>
          ) : null}
        </div>

        {branch?.branchType === 'CHANNEL_PARTNER' && commissionStmt ? (
          <MfgCard className="p-4 space-y-3 border-emerald-200 bg-emerald-50/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">Partner commission — {String(commissionStmt.periodMonth ?? month)}</p>
              <div className="flex gap-2">
                <MfgBtn
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const ok = printBranchCommissionStatement({
                      branchName: String(branch?.name ?? 'Branch'),
                      partnerName: String(commissionStmt.partnerName ?? branch?.partnerName ?? ''),
                      periodMonth: String(commissionStmt.periodMonth ?? month),
                      statement: commissionStmt,
                    });
                    if (!ok) toast.error('Allow popups to print');
                  }}
                >
                  <Printer size={14} className="mr-1" /> Print
                </MfgBtn>
                <MfgBtn
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const ok = pdfBranchCommissionStatement({
                      branchName: String(branch?.name ?? 'Branch'),
                      partnerName: String(commissionStmt.partnerName ?? branch?.partnerName ?? ''),
                      periodMonth: String(commissionStmt.periodMonth ?? month),
                      statement: commissionStmt,
                    });
                    if (!ok) toast.error('Allow popups to save PDF');
                  }}
                >
                  <FileText size={14} className="mr-1" /> PDF
                </MfgBtn>
              </div>
            </div>
            <div className="grid gap-1 sm:grid-cols-3 text-sm">
              <p>Net profit: <strong>{formatInr(Number(commissionStmt.netProfit ?? 0))}</strong></p>
              <p>Commission: <strong>{formatInr(Number(commissionStmt.commissionAmount ?? 0))}</strong></p>
              <p>Net payable: <strong>{formatInr(Number(commissionStmt.netPayable ?? 0))}</strong></p>
            </div>
          </MfgCard>
        ) : null}

        {runs.map((run) => (
          <div key={String(run.id)} className="rounded-lg border border-stone-200 p-3 text-sm space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">{String(run.periodMonth)}</span>
              <MfgStatusChip status={String(run.status)} />
            </div>
            <p>
              Sales {formatInr(Number(run.totalSales ?? 0))} · Gross incentive {formatInr(Number(run.grossIncentive ?? 0))}
              · Deductions {formatInr(Number(run.totalDeductions ?? 0))} · Net {formatInr(Number(run.netIncentive ?? 0))}
            </p>
            <div className="grid gap-1 sm:grid-cols-2">
              {((run.lines ?? []) as Array<Record<string, unknown>>).map((l) => {
                const emp = l.employee as { fullName?: string } | undefined;
                const breakdown = (l.breakdown ?? {}) as Record<string, unknown>;
                const peers = Number(breakdown.peersInRole ?? 1);
                const rolePct = Number(breakdown.roleSharePercent ?? 0);
                return (
                  <div key={String(l.id)} className="text-2xs text-stone-600">
                    {emp?.fullName} ({String(l.staffRole)}): net {formatInr(Number(l.netIncentive ?? 0))}
                    {rolePct > 0 ? (
                      <span className="text-stone-500">
                        {' '}
                        · {rolePct}% role pool
                        {peers > 1 ? ` ÷ ${peers} staff` : ''}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-2">
              {run.status === 'DRAFT' ? (
                <MfgBtn size="sm" disabled={finalizeM.isPending} onClick={() => finalizeM.mutate(String(run.id))}>
                  <Check size={14} className="mr-1" /> Finalize
                </MfgBtn>
              ) : null}
              {run.status === 'FINALIZED' ? (
                <MfgBtn size="sm" disabled={pushPayrollM.isPending} onClick={() => pushPayrollM.mutate(String(run.id))}>
                  <Wallet size={14} className="mr-1" /> Push to payroll
                </MfgBtn>
              ) : null}
              {run.payrollRunId ? (
                <Link href="/manufacturing/hrm/payroll" className="text-2xs text-emerald-800 underline self-center">
                  View payroll run
                </Link>
              ) : null}
            </div>
          </div>
        ))}
      </MfgCard>
    </div>
  );
}
