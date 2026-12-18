'use client';

import Link from 'next/link';
import { useMemo, useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CheckCircle2,
  Circle,
  Download,
  FileSpreadsheet,
  LogOut,
  Package,
  Receipt,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { cn, formatInr } from '@/lib/utils';
import {
  getMfgLegalEntityId,
  isMfgLegalEntityScopeLocked,
} from '@/lib/mfg-permissions';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
  MfgResponsiveTable,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';

type Tab = 'overview' | 'gstr1' | 'gstr2' | 'gstr3b' | 'branch';

const FILING_STEPS = [
  { id: 'portal', label: 'Connect GST portal (OTP login)' },
  { id: 'gstr1', label: 'Review GSTR-1 — outward B2B/B2C & HSN' },
  { id: 'gstr2', label: 'Review GSTR-2 — inward purchases & ITC' },
  { id: 'gstr3b', label: 'Reconcile GSTR-3B net liability' },
  { id: 'export', label: 'Download CSVs for GST portal offline tool' },
  { id: 'file', label: 'File on GST portal (gst.gov.in)' },
];

function monthRange() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1).toLocaleDateString('en-CA', {
    timeZone: 'Asia/Kolkata',
  });
  const to = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return { from, to };
}

export default function ManufacturingGstPage() {
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const { from: defaultFrom, to: defaultTo } = monthRange();
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [tab, setTab] = useState<Tab>('overview');
  const scopeLocked = isMfgLegalEntityScopeLocked();
  const scopedEntityId = getMfgLegalEntityId();
  const [legalEntityId, setLegalEntityId] = useState(scopedEntityId ?? '');

  const entitiesQ = useQuery({
    queryKey: ['mfg-org-entities'],
    queryFn: manufacturingApi.orgLegalEntities,
  });
  const legalEntities = (entitiesQ.data?.legalEntities ?? []) as Array<{
    id: string;
    legalName: string;
    gstin: string | null;
  }>;
  const effectiveEntityId = scopeLocked ? scopedEntityId : legalEntityId || undefined;

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'branch' || t === 'gstr1' || t === 'gstr2' || t === 'gstr3b' || t === 'overview') {
      setTab(t as Tab);
    }
  }, [searchParams]);
  const [doneSteps, setDoneSteps] = useState<string[]>([]);
  const [portalUsername, setPortalUsername] = useState('');
  const [portalOtp, setPortalOtp] = useState('');

  const gstr1Q = useQuery({
    queryKey: ['mfg-gstr1', from, to, effectiveEntityId],
    queryFn: () => manufacturingApi.gstr1Summary(from, to, effectiveEntityId),
  });
  const gstr2Q = useQuery({
    queryKey: ['mfg-gstr2', from, to, effectiveEntityId],
    queryFn: () => manufacturingApi.gstr2Summary(from, to, effectiveEntityId),
  });
  const gstr3bQ = useQuery({
    queryKey: ['mfg-gstr3b', from, to, effectiveEntityId],
    queryFn: () => manufacturingApi.gstr3bSummary(from, to, effectiveEntityId),
  });
  const complianceQ = useQuery({
    queryKey: ['mfg-gst-compliance', from, to, effectiveEntityId],
    queryFn: () => manufacturingApi.gstComplianceOverview(from, to, effectiveEntityId),
  });
  const branchStockQ = useQuery({
    queryKey: ['mfg-branch-stock-valuation'],
    queryFn: () => manufacturingApi.branchStockValuation(),
  });

  const portalQ = useQuery({
    queryKey: ['mfg-gst-portal'],
    queryFn: () => manufacturingApi.gstPortalStatus(),
  });

  const ewayQ = useQuery({
    queryKey: ['mfg-eway-bill'],
    queryFn: () => manufacturingApi.ewayBillStatus(),
  });

  const portal = portalQ.data as {
    connected?: boolean;
    username?: string | null;
    expiresAt?: string | null;
    otpPending?: boolean;
    otpUsername?: string | null;
    mockMode?: boolean;
    configured?: boolean;
    gstin?: string | null;
    message?: string;
  } | undefined;

  const requestOtp = useMutation({
    mutationFn: () => manufacturingApi.gstPortalRequestOtp(portalUsername.trim()),
    onSuccess: () => {
      toast.success('OTP sent — check registered mobile/email on GST portal');
      qc.invalidateQueries({ queryKey: ['mfg-gst-portal'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'OTP request failed'),
  });

  const verifyOtp = useMutation({
    mutationFn: () => manufacturingApi.gstPortalVerifyOtp(portalOtp.trim()),
    onSuccess: () => {
      toast.success('GST portal connected');
      setPortalOtp('');
      setDoneSteps((s) => (s.includes('portal') ? s : [...s, 'portal']));
      qc.invalidateQueries({ queryKey: ['mfg-gst-portal'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'OTP verification failed'),
  });

  const eway = ewayQ.data as {
    enabled?: boolean;
    configured?: boolean;
    mockMode?: boolean;
    sandbox?: boolean;
    connected?: boolean;
    message?: string;
    sandboxStates?: Array<{ gstStateCode: string; stateName: string; gstin: string }>;
  } | undefined;

  const [ewayTestState, setEwayTestState] = useState('29');

  const enableEway = useMutation({
    mutationFn: () => manufacturingApi.ewayBillUpdateSettings({ enabled: true, sandbox: true }),
    onSuccess: () => {
      toast.success('E-way bill enabled (PeriOne sandbox)');
      qc.invalidateQueries({ queryKey: ['mfg-eway-bill'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Enable failed'),
  });

  const testEwayAuth = useMutation({
    mutationFn: () => manufacturingApi.ewayBillTestAuth({ gstStateCode: ewayTestState }),
    onSuccess: (data) => {
      const msg = (data as { message?: string }).message ?? 'Authentication OK';
      toast.success(msg);
      qc.invalidateQueries({ queryKey: ['mfg-eway-bill'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Auth test failed'),
  });

  const logoutPortal = useMutation({
    mutationFn: () => manufacturingApi.gstPortalLogout(),
    onSuccess: () => {
      toast.success('GST portal disconnected');
      qc.invalidateQueries({ queryKey: ['mfg-gst-portal'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Logout failed'),
  });

  const saveGstr1Portal = useMutation({
    mutationFn: () => manufacturingApi.gstPortalSaveGstr1(from, to),
    onSuccess: (data) => {
      const msg = (data as { message?: string }).message ?? 'GSTR-1 draft saved';
      toast.success(msg);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const gstr1 = gstr1Q.data ?? {};
  const gstr2 = gstr2Q.data ?? {};
  const gstr3b = gstr3bQ.data ?? {};
  const company = (gstr1.company ?? gstr3b.company ?? {}) as Record<string, string>;
  const summary1 = (gstr1.summary ?? {}) as Record<string, number>;
  const summary2 = (gstr2.summary ?? {}) as Record<string, number>;
  const table31 = (gstr3b.gstr3b as { table31?: Record<string, number> })?.table31 ?? {};
  const table4 = (gstr3b.gstr3b as { table4?: Record<string, number> })?.table4 ?? {};
  const netPay = (gstr3b.gstr3b as { netTaxPayable?: Record<string, number> })?.netTaxPayable ?? {};
  const hsn = (gstr1.hsnBreakdown ?? []) as Array<Record<string, unknown>>;
  const invoices1 = (gstr1.invoices ?? []) as Array<Record<string, unknown>>;
  const invoices2 = (gstr2.invoices ?? []) as Array<Record<string, unknown>>;
  const compliance = complianceQ.data ?? {};
  const outward = (compliance.outward ?? {}) as Record<string, number>;
  const inward = (compliance.inward ?? {}) as Record<string, number>;
  const netPayable = (compliance.netPayable ?? {}) as Record<string, number>;
  const filingSteps = (compliance.filingSteps ?? []) as Array<{
    step: number;
    title: string;
    actions: string[];
  }>;
  const branchStock = branchStockQ.data ?? {};
  const branchRows = (branchStock.branches ?? []) as Array<Record<string, unknown>>;
  const stockSummary = (branchStock.summary ?? {}) as Record<string, unknown>;

  const progress = Math.round((doneSteps.length / FILING_STEPS.length) * 100);

  const download = async (kind: 'gstr1' | 'gstr1-b2b' | 'gstr1-hsn' | 'gstr2' | 'gstr3b') => {
    try {
      await manufacturingApi.downloadGstCsv(kind, from, to, effectiveEntityId);
      setDoneSteps((s) => (s.includes('export') ? s : [...s, 'export']));
      toast.success('CSV downloaded');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Download failed');
    }
  };

  const toggleStep = (id: string) => {
    setDoneSteps((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const kpiGstr1 = useMemo(
    () => [
      { label: 'Tax invoices', value: String(summary1.invoiceCount ?? 0) },
      { label: 'Stock transfers', value: String(gstr1.stockTransferCount ?? 0) },
      { label: 'Taxable', value: formatInr(summary1.taxable ?? 0) },
      { label: 'Output tax', value: formatInr(summary1.outputTax ?? summary1.totalTax ?? 0) },
      { label: 'B2B / B2C', value: `${gstr1.b2bCount ?? 0} / ${gstr1.b2cCount ?? 0}` },
    ],
    [summary1, gstr1],
  );

  const downloadBranchStock = async () => {
    try {
      await manufacturingApi.downloadBranchStockValuationCsv();
      toast.success('Branch stock CSV downloaded');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Download failed');
    }
  };

  const isLoading =
    (tab === 'overview' && complianceQ.isLoading) ||
    (tab === 'gstr1' && gstr1Q.isLoading) ||
    (tab === 'gstr2' && gstr2Q.isLoading) ||
    (tab === 'gstr3b' && gstr3bQ.isLoading) ||
    (tab === 'branch' && branchStockQ.isLoading);

  return (
    <div className="space-y-4 max-w-5xl">
      <MfgPageHeader
        eyebrow="Compliance"
        title="GST returns"
        subtitle="OTP login to GST portal · GSTR-1 / GSTR-2 / GSTR-3B · CSV export"
        breadcrumb={[{ label: 'Dashboard', href: '/manufacturing' }, { label: 'GST' }]}
      />

      <MfgCard
        padding="sm"
        className="border-blue-200 bg-gradient-to-br from-blue-950 via-blue-900 to-slate-900 text-white"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-200/90">
              GST compliance · CA ready
            </p>
            <p className="text-lg font-bold mt-1">{company.legalName ?? 'Manufacturing'}</p>
            <p className="text-sm text-blue-100/90 mt-1">
              GSTIN: <strong>{company.gstin ?? '—'}</strong>
              {company.stateCode ? ` · State ${company.stateCode}` : ''}
            </p>
          </div>
          <div className="rounded-xl bg-white/10 px-4 py-2 text-right">
            <p className="text-xs text-blue-200">Filing checklist</p>
            <p className="text-2xl font-bold">{progress}%</p>
          </div>
        </div>
        {Number(gstr1.excludedSupplyBills ?? 0) > 0 ? (
          <p className="mt-3 text-xs text-amber-200 rounded-lg bg-amber-500/10 px-3 py-2">
            {Number(gstr1.excludedSupplyBills)} supply bill(s) in period without GST tax invoice yet —
            excluded from GSTR-1 until invoiced.
          </p>
        ) : null}
      </MfgCard>

      <MfgCard padding="sm" className="border-emerald-200 bg-emerald-50/40 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <ShieldCheck size={20} className="text-emerald-800 mt-0.5 shrink-0" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-stone-900">GST portal login (OTP)</p>
              <p className="text-xs text-stone-600 mt-0.5">
                {portal?.message ?? 'Connect with primary signatory OTP to push returns'}
                {portal?.mockMode ? ' · Mock mode active' : ''}
              </p>
            </div>
          </div>
          {portal?.connected ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-emerald-800 bg-emerald-100 px-2 py-1 rounded-full">
                Connected · {portal.username}
              </span>
              <MfgBtn
                size="sm"
                variant="secondary"
                disabled={logoutPortal.isPending}
                onClick={() => logoutPortal.mutate()}
              >
                <LogOut size={14} /> Disconnect
              </MfgBtn>
            </div>
          ) : null}
        </div>

        {portal?.connected ? (
          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600">
            <span>
              Session until{' '}
              {portal.expiresAt
                ? new Date(portal.expiresAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
                : '—'}
            </span>
            <MfgBtn
              size="sm"
              disabled={saveGstr1Portal.isPending}
              onClick={() => saveGstr1Portal.mutate()}
            >
              Save GSTR-1 draft to portal
            </MfgBtn>
          </div>
        ) : portal?.otpPending ? (
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] max-w-md">
            <MfgField label={`OTP for ${portal.otpUsername ?? 'user'}`}>
              <MfgInput
                inputMode="numeric"
                placeholder="6-digit OTP"
                value={portalOtp}
                onChange={(e) => setPortalOtp(e.target.value.replace(/\D/g, '').slice(0, 8))}
              />
            </MfgField>
            <MfgBtn
              className="self-end"
              disabled={portalOtp.length < 4 || verifyOtp.isPending}
              onClick={() => verifyOtp.mutate()}
            >
              Verify OTP
            </MfgBtn>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] max-w-lg">
            <MfgField label="GST portal username">
              <MfgInput
                value={portalUsername}
                onChange={(e) => setPortalUsername(e.target.value)}
                placeholder="Primary signatory login ID"
              />
            </MfgField>
            <MfgBtn
              className="self-end"
              disabled={!portalUsername.trim() || requestOtp.isPending || portal?.configured === false}
              onClick={() => requestOtp.mutate()}
            >
              Send OTP
            </MfgBtn>
          </div>
        )}
      </MfgCard>

      <MfgCard padding="sm" className="border-violet-200 bg-violet-50/40 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <Truck size={20} className="text-violet-800 mt-0.5 shrink-0" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-stone-900">E-way bill (PeriOne / MasterGST)</p>
              <p className="text-xs text-stone-600 mt-0.5">
                {eway?.message ?? 'Optional — generate on stock transfer dispatch (≥ ₹50k)'}
                {eway?.mockMode ? ' · Mock mode' : ''}
                {eway?.sandbox ? ' · Sandbox' : ''}
              </p>
            </div>
          </div>
          {eway?.enabled ? (
            <span className="text-xs font-medium text-violet-800 bg-violet-100 px-2 py-1 rounded-full">
              {eway.connected ? 'Session active' : 'Enabled'}
            </span>
          ) : (
            <MfgBtn
              size="sm"
              variant="secondary"
              disabled={!eway?.configured || enableEway.isPending}
              onClick={() => enableEway.mutate()}
            >
              Enable sandbox
            </MfgBtn>
          )}
        </div>
        {eway?.enabled ? (
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] max-w-lg">
            <MfgField label="Test state (GST code)">
              <MfgInput
                className="font-mono"
                value={ewayTestState}
                onChange={(e) => setEwayTestState(e.target.value.replace(/\D/g, '').slice(0, 2))}
                placeholder="29 = Karnataka"
              />
            </MfgField>
            <MfgBtn
              className="self-end"
              disabled={testEwayAuth.isPending || eway?.configured === false}
              onClick={() => testEwayAuth.mutate()}
            >
              Test auth
            </MfgBtn>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Link href="/manufacturing/gst/eway-bill-test">
            <MfgBtn size="sm" variant="secondary">
              Open e-way sandbox test (invoice + print)
            </MfgBtn>
          </Link>
        </div>
      </MfgCard>

      <div className="grid gap-4 lg:grid-cols-3">
        <MfgCard padding="sm" className="lg:col-span-1 space-y-2">
          <p className="text-sm font-semibold text-stone-900 flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-700" /> Filing steps
          </p>
          <ul className="space-y-1">
            {FILING_STEPS.map((step) => {
              const done = doneSteps.includes(step.id);
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => toggleStep(step.id)}
                  className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-stone-50"
                >
                  {done ? (
                    <CheckCircle2 size={14} className="shrink-0 text-emerald-600 mt-0.5" />
                  ) : (
                    <Circle size={14} className="shrink-0 text-stone-300 mt-0.5" />
                  )}
                  <span className={done ? 'text-stone-500' : 'text-stone-800'}>{step.label}</span>
                </button>
              );
            })}
          </ul>
        </MfgCard>

        <MfgCard padding="sm" className="lg:col-span-2 space-y-3">
          <p className="text-sm font-semibold text-stone-900">GST company &amp; return period</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <MfgField
              label="Legal entity (GSTIN)"
              hint={scopeLocked ? 'Your login is scoped to this company' : 'All companies when empty'}
            >
              <MfgSelect
                value={effectiveEntityId ?? ''}
                disabled={scopeLocked}
                onChange={(e) => setLegalEntityId(e.target.value)}
              >
                <option value="">All companies (group)</option>
                {legalEntities.map((le) => (
                  <option key={le.id} value={le.id}>
                    {le.legalName}
                    {le.gstin ? ` · ${le.gstin}` : ''}
                  </option>
                ))}
              </MfgSelect>
            </MfgField>
            <MfgField label="From">
              <MfgInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </MfgField>
            <MfgField label="To">
              <MfgInput type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </MfgField>
          </div>
          <div className="flex flex-wrap gap-2">
            <MfgBtn size="sm" variant="secondary" onClick={() => download('gstr1')}>
              <Download size={14} /> GSTR-1
            </MfgBtn>
            <MfgBtn size="sm" variant="secondary" onClick={() => download('gstr1-b2b')}>
              <Download size={14} /> B2B only
            </MfgBtn>
            <MfgBtn size="sm" variant="secondary" onClick={() => download('gstr1-hsn')}>
              <Download size={14} /> HSN
            </MfgBtn>
            <MfgBtn size="sm" variant="secondary" onClick={() => download('gstr2')}>
              <Download size={14} /> GSTR-2
            </MfgBtn>
            <MfgBtn size="sm" onClick={() => download('gstr3b')}>
              <Download size={14} /> GSTR-3B
            </MfgBtn>
            <MfgBtn size="sm" variant="secondary" onClick={() => downloadBranchStock()}>
              <Download size={14} /> Branch stock
            </MfgBtn>
          </div>
        </MfgCard>
      </div>

      <div className="flex flex-wrap gap-1 rounded-xl border border-stone-200 bg-stone-50/80 p-1">
        {(
          [
            { id: 'overview' as Tab, label: 'CA Overview' },
            { id: 'gstr1' as Tab, label: 'GSTR-1 Outward' },
            { id: 'gstr2' as Tab, label: 'GSTR-2 Inward' },
            { id: 'gstr3b' as Tab, label: 'GSTR-3B' },
            { id: 'branch' as Tab, label: 'Branch stock' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              tab === t.id ? 'bg-white text-emerald-900 shadow-sm' : 'text-stone-600 hover:text-stone-900',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <p className="text-sm text-stone-500">Loading GST data…</p>
      ) : (
        <>
          {tab === 'overview' ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: 'Sales invoices', value: String(outward.salesInvoices ?? 0) },
                  { label: 'Stock transfer invoices', value: String(outward.stockTransferInvoices ?? 0) },
                  { label: 'Output tax', value: formatInr(outward.outputTax ?? 0) },
                  { label: 'Net payable', value: formatInr(netPayable.total ?? 0), highlight: true },
                ].map((k) => (
                  <MfgCard
                    key={k.label}
                    padding="sm"
                    className={k.highlight ? 'border-violet-200 bg-violet-50/50' : undefined}
                  >
                    <p className="text-2xs text-stone-500 uppercase">{k.label}</p>
                    <p className="text-lg font-bold text-stone-900 tabular-nums">{k.value}</p>
                  </MfgCard>
                ))}
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <MfgCard padding="sm">
                  <p className="text-sm font-semibold mb-2 flex items-center gap-2">
                    <Receipt size={16} /> Inward & ITC
                  </p>
                  <dl className="space-y-1 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-stone-500">Purchase invoices</dt>
                      <dd className="font-medium">{inward.purchaseInvoices ?? 0}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-stone-500">Eligible ITC</dt>
                      <dd className="font-semibold text-emerald-800 tabular-nums">
                        {formatInr(inward.eligibleItc ?? 0)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-stone-500">Reverse charge tax</dt>
                      <dd className="tabular-nums">{formatInr(inward.reverseChargeTax ?? 0)}</dd>
                    </div>
                  </dl>
                </MfgCard>

                <MfgCard padding="sm">
                  <p className="text-sm font-semibold mb-2 flex items-center gap-2">
                    <Package size={16} /> Closing stock (books)
                  </p>
                  <p className="text-2xl font-bold text-emerald-900 tabular-nums">
                    {formatInr(Number(stockSummary.totalStockValue ?? 0))}
                  </p>
                  <p className="text-xs text-stone-500 mt-1">
                    {String(stockSummary.valuationBasis ?? 'Ledger cost with MRP fallback')}
                  </p>
                  <MfgBtn size="sm" variant="secondary" className="mt-3" onClick={() => downloadBranchStock()}>
                    <Download size={14} /> Export closing schedule CSV
                  </MfgBtn>
                </MfgCard>
              </div>

              <MfgCard padding="sm">
                <p className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <ShieldCheck size={16} /> CA monthly filing workflow
                </p>
                <div className="space-y-4">
                  {filingSteps.map((step) => (
                    <div key={step.step} className="border-l-2 border-emerald-300 pl-3">
                      <p className="text-sm font-semibold text-stone-900">
                        Step {step.step}: {step.title}
                      </p>
                      <ul className="mt-1 space-y-0.5 text-xs text-stone-600 list-disc list-inside">
                        {step.actions.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </MfgCard>
            </div>
          ) : null}

          {tab === 'branch' ? (
            <div className="space-y-4">
              <MfgCard padding="sm" className="border-emerald-200 bg-emerald-50/30">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-stone-900">Branch-wise closing stock value</p>
                    <p className="text-xs text-stone-600 mt-1">
                      {String(stockSummary.gstNote ?? 'For books & inventory schedule — not outward supply')}
                    </p>
                  </div>
                  <p className="text-xl font-bold text-emerald-900 tabular-nums">
                    {formatInr(Number(stockSummary.totalStockValue ?? 0))}
                  </p>
                </div>
              </MfgCard>

              {branchRows.map((br) => {
                const whs = (br.warehouses ?? []) as Array<Record<string, unknown>>;
                return (
                  <MfgCard key={String(br.id)} padding="sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2">
                        <Building2 size={16} className="text-stone-500" />
                        <p className="text-sm font-semibold">
                          {String(br.name)} <span className="text-stone-400 font-normal">({String(br.code)})</span>
                        </p>
                      </div>
                      <p className="text-sm font-bold text-emerald-900 tabular-nums">
                        {formatInr(Number(br.totalValue ?? 0))}
                      </p>
                    </div>
                    {whs.length ? (
                      <MfgResponsiveTable className="border-0 shadow-none">
                        <table className="w-full min-w-[640px] text-sm border-collapse">
                          <thead className="text-xs uppercase text-stone-500 bg-stone-50">
                            <tr>
                              <th className="py-2 px-2 text-left">Warehouse</th>
                              <th className="py-2 px-2 text-left">GSTIN</th>
                              <th className="py-2 px-2 text-right">SKUs</th>
                              <th className="py-2 px-2 text-right">Qty</th>
                              <th className="py-2 px-2 text-right">Value</th>
                            </tr>
                          </thead>
                          <tbody>
                            {whs.map((w) => (
                              <tr key={String(w.id)} className="border-t border-stone-100">
                                <td className="py-2 px-2">
                                  {String(w.name)}{' '}
                                  <span className="text-stone-400 text-xs">({String(w.code)})</span>
                                </td>
                                <td className="py-2 px-2 font-mono text-xs">{String(w.effectiveGstin ?? '—')}</td>
                                <td className="py-2 px-2 text-right tabular-nums">{Number(w.skuCount)}</td>
                                <td className="py-2 px-2 text-right tabular-nums">{Number(w.totalQuantity)}</td>
                                <td className="py-2 px-2 text-right tabular-nums font-medium">
                                  {formatInr(Number(w.totalValue))}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </MfgResponsiveTable>
                    ) : (
                      <p className="text-xs text-stone-500">No warehouses in this branch.</p>
                    )}
                  </MfgCard>
                );
              })}
            </div>
          ) : null}

          {tab === 'gstr1' ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {kpiGstr1.map((k) => (
                  <MfgCard key={k.label} padding="sm">
                    <p className="text-2xs text-stone-500 uppercase">{k.label}</p>
                    <p className="text-lg font-bold text-emerald-900 tabular-nums">{k.value}</p>
                  </MfgCard>
                ))}
              </div>

              <MfgCard padding="sm">
                <p className="text-sm font-semibold mb-2">CGST / SGST / IGST (outward)</p>
                <dl className="grid grid-cols-3 gap-3 text-sm">
                  <div>
                    <dt className="text-stone-500">CGST</dt>
                    <dd className="font-semibold tabular-nums">{formatInr(summary1.cgst ?? 0)}</dd>
                  </div>
                  <div>
                    <dt className="text-stone-500">SGST</dt>
                    <dd className="font-semibold tabular-nums">{formatInr(summary1.sgst ?? 0)}</dd>
                  </div>
                  <div>
                    <dt className="text-stone-500">IGST</dt>
                    <dd className="font-semibold tabular-nums">{formatInr(summary1.igst ?? 0)}</dd>
                  </div>
                </dl>
              </MfgCard>

              <MfgCard padding="sm">
                <p className="text-sm font-semibold mb-2 flex items-center gap-2">
                  <FileSpreadsheet size={16} /> HSN summary (Table 12)
                </p>
                {hsn.length ? (
                  <MfgResponsiveTable className="border-0 shadow-none">
                  <table className="w-full min-w-[640px] text-sm border-collapse">
                    <thead className="text-xs uppercase text-stone-500 bg-stone-50">
                      <tr>
                        <th className="py-2 px-2 text-left">HSN</th>
                        <th className="py-2 px-2 text-right">Qty</th>
                        <th className="py-2 px-2 text-right">Taxable</th>
                        <th className="py-2 px-2 text-right">IGST</th>
                        <th className="py-2 px-2 text-right">CGST</th>
                        <th className="py-2 px-2 text-right">SGST</th>
                        <th className="py-2 px-2 text-right">Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {hsn.map((h, i) => (
                        <tr key={i} className="border-t border-stone-100">
                          <td className="py-2 px-2 font-mono text-xs">{String(h.hsnCode)}</td>
                          <td className="py-2 px-2 text-right tabular-nums">{Number(h.quantity)}</td>
                          <td className="py-2 px-2 text-right tabular-nums">{formatInr(Number(h.taxable))}</td>
                          <td className="py-2 px-2 text-right tabular-nums">{formatInr(Number(h.igst))}</td>
                          <td className="py-2 px-2 text-right tabular-nums">{formatInr(Number(h.cgst))}</td>
                          <td className="py-2 px-2 text-right tabular-nums">{formatInr(Number(h.sgst))}</td>
                          <td className="py-2 px-2 text-right tabular-nums">{Number(h.gstPercent)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </MfgResponsiveTable>
                ) : (
                  <p className="text-sm text-stone-500">No HSN data for this period.</p>
                )}
              </MfgCard>

              <MfgCard padding="sm">
                <p className="text-sm font-semibold mb-2 flex items-center gap-2">
                  <Receipt size={16} /> Outward invoices
                </p>
                <MfgResponsiveTable className="border-0 shadow-none">
                <table className="w-full min-w-[720px] text-sm border-collapse">
                  <thead className="text-xs uppercase text-stone-500 bg-stone-50">
                    <tr>
                      <th className="py-2 px-2 text-left">Invoice</th>
                      <th className="py-2 px-2 text-left">Date</th>
                      <th className="py-2 px-2 text-left">Customer</th>
                      <th className="py-2 px-2 text-left">Type</th>
                      <th className="py-2 px-2 text-left">GSTIN</th>
                      <th className="py-2 px-2 text-right">Taxable</th>
                      <th className="py-2 px-2 text-right">Tax</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices1.slice(0, 50).map((inv) => (
                      <tr key={String(inv.id)} className="border-t border-stone-100">
                        <td className="py-2 px-2 font-medium">{String(inv.invoiceNo)}</td>
                        <td className="py-2 px-2 text-xs">{String(inv.invoiceDate)}</td>
                        <td className="py-2 px-2">{String(inv.customerName)}</td>
                        <td className="py-2 px-2 text-xs">
                          {inv.documentSource === 'STOCK_TRANSFER_INVOICE' ? (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-900 font-medium">
                              Stock transfer
                            </span>
                          ) : (
                            'Sales'
                          )}
                        </td>
                        <td className="py-2 px-2 font-mono text-xs">{String(inv.recipientGstin ?? 'B2C')}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{formatInr(Number(inv.taxable))}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{formatInr(Number(inv.totalTax))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </MfgResponsiveTable>
              </MfgCard>
              {gstr1.note ? (
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  {String(gstr1.note)}
                </p>
              ) : null}
            </div>
          ) : null}

          {tab === 'gstr2' ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: 'Purchase invoices', value: String(summary2.invoiceCount ?? 0) },
                  { label: 'Taxable', value: formatInr(summary2.taxable ?? 0) },
                  { label: 'Input tax (ITC)', value: formatInr(summary2.outputTax ?? summary2.totalTax ?? 0) },
                  {
                    label: 'Eligible ITC',
                    value: formatInr(Number((gstr2.itcSummary as { eligibleTax?: number })?.eligibleTax ?? 0)),
                  },
                ].map((k) => (
                  <MfgCard key={k.label} padding="sm">
                    <p className="text-2xs text-stone-500 uppercase">{k.label}</p>
                    <p className="text-lg font-bold text-stone-900 tabular-nums">{k.value}</p>
                  </MfgCard>
                ))}
              </div>

              <MfgCard padding="sm">
                <p className="text-sm font-semibold mb-2">Inward supplies</p>
                <MfgResponsiveTable className="border-0 shadow-none">
                <table className="w-full min-w-[720px] text-sm border-collapse">
                  <thead className="text-xs uppercase text-stone-500 bg-stone-50">
                    <tr>
                      <th className="py-2 px-2 text-left">Invoice</th>
                      <th className="py-2 px-2 text-left">Supplier</th>
                      <th className="py-2 px-2 text-left">GSTIN</th>
                      <th className="py-2 px-2 text-right">Taxable</th>
                      <th className="py-2 px-2 text-right">ITC</th>
                      <th className="py-2 px-2 text-center">Eligible</th>
                      <th className="py-2 px-2 text-center">2B</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices2.slice(0, 50).map((inv) => (
                      <tr key={String(inv.id)} className="border-t border-stone-100">
                        <td className="py-2 px-2 font-medium">{String(inv.invoiceNo)}</td>
                        <td className="py-2 px-2">{String(inv.supplierName)}</td>
                        <td className="py-2 px-2 font-mono text-xs">{String(inv.supplierGstin ?? '—')}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{formatInr(Number(inv.taxable))}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{formatInr(Number(inv.totalTax))}</td>
                        <td className="py-2 px-2 text-center text-xs">{inv.itcEligible ? 'Y' : 'N'}</td>
                        <td className="py-2 px-2 text-center text-xs">{String(inv.gstr2bStatus ?? '—')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </MfgResponsiveTable>
              </MfgCard>
              {gstr2.note ? (
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  {String(gstr2.note)}
                </p>
              ) : null}
            </div>
          ) : null}

          {tab === 'gstr3b' ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: 'Outward tax', value: formatInr(summary1.outputTax ?? summary1.totalTax ?? 0) },
                  { label: 'Input tax (ITC)', value: formatInr(summary2.outputTax ?? summary2.totalTax ?? 0) },
                  { label: 'Net payable', value: formatInr(netPay.total ?? 0), highlight: true },
                ].map((k) => (
                  <MfgCard
                    key={k.label}
                    padding="sm"
                    className={k.highlight ? 'border-violet-200 bg-violet-50/50' : undefined}
                  >
                    <p className="text-2xs text-stone-500 uppercase">{k.label}</p>
                    <p className="text-lg font-bold text-violet-950 tabular-nums">{k.value}</p>
                  </MfgCard>
                ))}
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <MfgCard padding="sm">
                  <p className="text-sm font-semibold text-stone-900 mb-2">Table 3.1 — Outward supplies</p>
                  <dl className="space-y-1 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-stone-500">Taxable</dt>
                      <dd className="font-medium tabular-nums">{formatInr(table31.taxable ?? 0)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-stone-500">IGST</dt>
                      <dd className="tabular-nums">{formatInr(table31.integratedTax ?? 0)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-stone-500">CGST</dt>
                      <dd className="tabular-nums">{formatInr(table31.centralTax ?? 0)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-stone-500">SGST</dt>
                      <dd className="tabular-nums">{formatInr(table31.stateTax ?? 0)}</dd>
                    </div>
                  </dl>
                </MfgCard>

                <MfgCard padding="sm">
                  <p className="text-sm font-semibold text-stone-900 mb-2">Table 4 — ITC available</p>
                  <dl className="space-y-1 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-stone-500">Taxable purchases</dt>
                      <dd className="font-medium tabular-nums">{formatInr(table4.taxable ?? 0)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-stone-500">Eligible ITC</dt>
                      <dd className="font-semibold text-emerald-800 tabular-nums">
                        {formatInr(table4.eligibleItc ?? 0)}
                      </dd>
                    </div>
                    <div className="flex justify-between border-t border-stone-100 pt-2 mt-2">
                      <dt className="text-stone-700 font-medium">Net IGST payable</dt>
                      <dd className="tabular-nums">{formatInr(netPay.igst ?? 0)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-stone-700 font-medium">Net CGST payable</dt>
                      <dd className="tabular-nums">{formatInr(netPay.cgst ?? 0)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-stone-700 font-medium">Net SGST payable</dt>
                      <dd className="tabular-nums">{formatInr(netPay.sgst ?? 0)}</dd>
                    </div>
                  </dl>
                </MfgCard>
              </div>

              {gstr3b.note ? (
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  {String(gstr3b.note)}
                </p>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
