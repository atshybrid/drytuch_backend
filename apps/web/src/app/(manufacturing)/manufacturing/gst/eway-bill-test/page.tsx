'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, FileText, Printer, ShieldCheck, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { fetchAndShowPrintPreview, openPrintPreviewWindow } from '@/lib/mfg-print-preview';
import { cn, formatInr } from '@/lib/utils';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
} from '@/components/manufacturing/manufacturing-ui';

type GenerateResult = {
  ok?: boolean;
  ewayBillNo?: string;
  validUpto?: string | null;
  previewOnly?: boolean;
  apiError?: string;
  message?: string;
  invoice?: Record<string, unknown>;
  print?: { html?: string; ewayBillNo?: string; layout?: string };
};

export default function EwayBillTestPage() {
  const qc = useQueryClient();
  const [gstStateCode, setGstStateCode] = useState('29');
  const [vehicleNo, setVehicleNo] = useState('KA05AB1234');
  const [isInterState, setIsInterState] = useState(false);
  const [lastResult, setLastResult] = useState<GenerateResult | null>(null);

  const statusQ = useQuery({
    queryKey: ['mfg-eway-bill'],
    queryFn: () => manufacturingApi.ewayBillStatus(),
  });

  const sampleQ = useQuery({
    queryKey: ['mfg-eway-sandbox-sample', gstStateCode],
    queryFn: () => manufacturingApi.ewayBillSandboxSample(gstStateCode),
    enabled: Boolean(gstStateCode),
  });

  const status = statusQ.data as {
    enabled?: boolean;
    configured?: boolean;
    mockMode?: boolean;
    sandbox?: boolean;
    connected?: boolean;
    baseUrl?: string;
    stagingHost?: boolean;
    message?: string;
    gstin?: string | null;
    testPagePath?: string;
  } | undefined;

  const sample = sampleQ.data as {
    invoice?: Record<string, unknown>;
    ewayPayload?: Record<string, unknown>;
    gstin?: string;
    stateName?: string;
  } | undefined;

  const invoice = sample?.invoice ?? {};
  const totals = (invoice.totals ?? {}) as Record<string, number>;
  const from = (invoice.from ?? {}) as Record<string, string | number>;
  const to = (invoice.to ?? {}) as Record<string, string | number>;
  const lines = (invoice.lines ?? []) as Array<Record<string, unknown>>;

  useEffect(() => {
    if (sample?.invoice) setLastResult(null);
  }, [gstStateCode, sample?.invoice]);

  const enableSandbox = useMutation({
    mutationFn: () => manufacturingApi.ewayBillUpdateSettings({ enabled: true, sandbox: true }),
    onSuccess: () => {
      toast.success('E-way bill sandbox enabled');
      qc.invalidateQueries({ queryKey: ['mfg-eway-bill'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Enable failed'),
  });

  const testAuth = useMutation({
    mutationFn: () => manufacturingApi.ewayBillTestAuth({ gstStateCode }),
    onSuccess: (data) => {
      toast.success((data as { message?: string }).message ?? 'Authentication OK');
      qc.invalidateQueries({ queryKey: ['mfg-eway-bill'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Auth failed'),
  });

  const generate = useMutation({
    mutationFn: async () => {
      if (!status?.enabled) {
        await manufacturingApi.ewayBillUpdateSettings({ enabled: true, sandbox: true });
      }
      return manufacturingApi.ewayBillSandboxGenerate({
        gstStateCode,
        vehicleNo,
        isInterState,
        allowMockOnFailure: true,
      });
    },
    onSuccess: (data) => {
      const result = data as GenerateResult;
      setLastResult(result);
      if (result.ok) {
        toast.success(`E-way bill generated: ${result.ewayBillNo}`);
      } else if (result.previewOnly) {
        toast.warning(result.message ?? 'Preview e-way number for print testing');
      } else {
        toast.success(`E-way bill: ${result.ewayBillNo}`);
      }
      qc.invalidateQueries({ queryKey: ['mfg-eway-bill'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Generate failed'),
  });

  const ewayNo = lastResult?.ewayBillNo ?? '';
  const printHtml = lastResult?.print?.html;

  const openPrint = async () => {
    const win = openPrintPreviewWindow();
    if (printHtml) {
      fetchAndShowPrintPreview(
        win,
        async () => ({
          html: printHtml,
          layout: lastResult?.print?.layout ?? 'A4_PORTRAIT',
        }),
        ewayNo || 'E-way Bill',
      );
      return;
    }
    fetchAndShowPrintPreview(
      win,
      () =>
        manufacturingApi.ewayBillSandboxPrint({
          ewayBillNo: ewayNo || undefined,
          gstStateCode,
          vehicleNo,
        }),
      ewayNo || 'E-way Bill Preview',
    );
  };

  const steps = useMemo(
    () => [
      { done: Boolean(status?.configured), label: 'Server credentials in .env' },
      { done: Boolean(status?.enabled), label: 'Tenant sandbox enabled' },
      { done: Boolean(status?.connected), label: 'PeriOne auth session' },
      { done: Boolean(lastResult?.ewayBillNo), label: 'Sample generate / preview' },
    ],
    [status, lastResult],
  );

  return (
    <div className="space-y-4 max-w-5xl">
      <MfgPageHeader
        eyebrow="GST · Testing"
        title="E-way bill sandbox test"
        subtitle="Sample delivery challan → PeriOne generate → print preview"
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'GST', href: '/manufacturing/gst' },
          { label: 'E-way test' },
        ]}
        action={
          <Link href="/manufacturing/gst">
            <MfgBtn variant="secondary" size="sm">Back to GST</MfgBtn>
          </Link>
        }
      />

      <MfgCard padding="sm" className="border-violet-200 bg-violet-50/50 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <Truck size={20} className="text-violet-800 mt-0.5 shrink-0" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-stone-900">PeriOne e-way bill · Sandbox</p>
              <p className="text-xs text-stone-600 mt-0.5">
                {status?.message ?? 'Loading status…'}
                {status?.mockMode ? ' · Mock mode' : ''}
                {status?.sandbox ? ' · Sandbox' : ''}
              </p>
              {status?.baseUrl ? (
                <p className="text-xs font-mono text-stone-500 mt-1">API: {status.baseUrl}</p>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {!status?.enabled ? (
              <MfgBtn
                size="sm"
                disabled={!status?.configured || enableSandbox.isPending}
                onClick={() => enableSandbox.mutate()}
              >
                Enable sandbox
              </MfgBtn>
            ) : (
              <span className="text-xs font-medium text-violet-800 bg-violet-100 px-2 py-1 rounded-full self-center">
                {status.connected ? 'Session active' : 'Enabled'}
              </span>
            )}
            <MfgBtn
              size="sm"
              variant="secondary"
              disabled={!status?.enabled || testAuth.isPending}
              onClick={() => testAuth.mutate()}
            >
              <ShieldCheck size={14} /> Test auth
            </MfgBtn>
          </div>
        </div>

        <ul className="grid gap-1 sm:grid-cols-2 text-xs">
          {steps.map((step) => (
            <li
              key={step.label}
              className={cn(
                'rounded-lg px-3 py-2 border',
                step.done ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-stone-200 bg-white text-stone-600',
              )}
            >
              {step.done ? '✓' : '○'} {step.label}
            </li>
          ))}
        </ul>
      </MfgCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <MfgCard padding="sm" className="space-y-3">
          <p className="text-sm font-semibold text-stone-900 flex items-center gap-2">
            <FileText size={16} /> Test parameters
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <MfgField label="GST state code">
              <MfgInput
                className="font-mono"
                value={gstStateCode}
                onChange={(e) => setGstStateCode(e.target.value.replace(/\D/g, '').slice(0, 2))}
                placeholder="29 = Karnataka"
              />
            </MfgField>
            <MfgField label="Vehicle number">
              <MfgInput
                className="font-mono uppercase"
                value={vehicleNo}
                onChange={(e) => setVehicleNo(e.target.value.toUpperCase().replace(/\s+/g, ''))}
              />
            </MfgField>
          </div>
          <label className="flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isInterState}
              onChange={(e) => setIsInterState(e.target.checked)}
              className="rounded border-stone-300"
            />
            Interstate sample (IGST)
          </label>
          <p className="text-xs text-stone-500">
            Sandbox GSTIN: <span className="font-mono">{sample?.gstin ?? '—'}</span>
            {sample?.stateName ? ` · ${sample.stateName}` : ''}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <MfgBtn
              disabled={!status?.configured || generate.isPending || sampleQ.isLoading || enableSandbox.isPending}
              onClick={() => generate.mutate()}
            >
              {status?.enabled ? 'Generate e-way bill' : 'Enable & generate e-way bill'}
            </MfgBtn>
            <MfgBtn variant="secondary" onClick={() => openPrint()}>
              <Printer size={14} /> Print preview
            </MfgBtn>
            <Link href="/manufacturing/stock-transfers">
              <MfgBtn variant="secondary" size="sm">
                <ExternalLink size={14} /> Stock transfers
              </MfgBtn>
            </Link>
          </div>
          {lastResult ? (
            <div
              className={cn(
                'rounded-lg border px-3 py-2 text-xs',
                lastResult.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900',
              )}
            >
              {lastResult.ok ? (
                <p>
                  <strong>E-way No:</strong>{' '}
                  <span className="font-mono">{lastResult.ewayBillNo}</span>
                  {lastResult.validUpto
                    ? ` · Valid till ${new Date(lastResult.validUpto).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`
                    : ''}
                </p>
              ) : (
                <>
                  <p className="font-medium">{lastResult.message ?? 'Preview mode'}</p>
                  {lastResult.apiError ? <p className="mt-1 opacity-90">{lastResult.apiError}</p> : null}
                  <p className="mt-1">
                    Preview No: <span className="font-mono">{lastResult.ewayBillNo}</span>
                  </p>
                </>
              )}
            </div>
          ) : null}
        </MfgCard>

        <MfgCard padding="sm" className="space-y-3">
          <p className="text-sm font-semibold text-stone-900">Sample delivery challan / invoice</p>
          {sampleQ.isLoading ? (
            <p className="text-sm text-stone-500">Loading sample…</p>
          ) : (
            <>
              <div className="text-xs space-y-1 text-stone-700">
                <p>
                  <strong>Doc:</strong> {String(invoice.docNo ?? '—')} · {String(invoice.docDate ?? '')}
                </p>
                <p>
                  <strong>From:</strong> {String(from.name)} ({String(from.gstin)})
                </p>
                <p>
                  <strong>To:</strong> {String(to.name)} ({String(to.gstin)})
                </p>
                <p>
                  <strong>Total:</strong> {formatInr(totals.grandTotal ?? 0)}
                  {(totals.grandTotal ?? 0) >= 50000 ? ' · E-way required' : ''}
                </p>
              </div>
              {lines.length ? (
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-stone-200 text-left text-stone-500">
                      <th className="py-1 pr-2">Product</th>
                      <th className="py-1 pr-2">HSN</th>
                      <th className="py-1 text-right">Taxable</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((line, i) => (
                      <tr key={i} className="border-b border-stone-100">
                        <td className="py-1 pr-2">{String(line.productName)}</td>
                        <td className="py-1 pr-2 font-mono">{String(line.hsnCode ?? '')}</td>
                        <td className="py-1 text-right">{formatInr(Number(line.taxableValue ?? 0))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
            </>
          )}
        </MfgCard>
      </div>

      <MfgCard padding="sm" className="space-y-2">
        <p className="text-sm font-semibold text-stone-900">API payload (debug)</p>
        <pre className="text-[11px] leading-relaxed overflow-auto max-h-64 rounded-lg bg-stone-900 text-stone-100 p-3 font-mono">
          {JSON.stringify(sample?.ewayPayload ?? {}, null, 2)}
        </pre>
      </MfgCard>

      <MfgCard padding="sm" className="text-xs text-stone-600 space-y-1">
        <p className="font-semibold text-stone-800">Testing URLs</p>
        <p>
          This page:{' '}
          <code className="bg-stone-100 px-1 rounded">/manufacturing/gst/eway-bill-test</code>
        </p>
        <p>
          GST overview: <code className="bg-stone-100 px-1 rounded">/manufacturing/gst</code>
        </p>
        <p>
          Stock transfers (live dispatch):{' '}
          <code className="bg-stone-100 px-1 rounded">/manufacturing/stock-transfers</code>
        </p>
        {status?.stagingHost ? (
          <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-2">
            Staging PeriOne may return NIC validation errors on generate — use preview print to test layout.
            Production URL: <span className="font-mono">api.perione.in</span>
          </p>
        ) : null}
      </MfgCard>
    </div>
  );
}
