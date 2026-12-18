'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, CheckCircle2, Circle, Copy, MapPin, Printer, QrCode, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { fetchAndShowPrintPreview, openPrintPreviewWindow } from '@/lib/mfg-print-preview';
import {
  MfgBtn,
  MfgCard,
  MfgInput,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgStatusChip,
  MfgResponsiveTable,
} from '@/components/manufacturing/manufacturing-ui';
import { MfgSheet } from '@/components/manufacturing/mfg-sheet';
import { StockTransferForm } from '@/features/manufacturing/stock-transfer/stock-transfer-form';
import { useState } from 'react';

const DOC_LABEL: Record<string, string> = {
  DELIVERY_CHALLAN: 'Delivery Challan',
  STOCK_TRANSFER_INVOICE: 'Stock Transfer Tax Invoice',
};

const fmtInr = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n);

type WorkflowStep = { step: string; at: string; byName?: string | null };

type GatePassInfo = {
  passNo: string;
  status: string;
  vehicleNo?: string | null;
  driverName?: string | null;
  driverMobile?: string | null;
  scanUrl?: string;
  exitAt?: string | null;
};

export default function StockTransferDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [dispatchForm, setDispatchForm] = useState({
    vehicleNo: '',
    transporterName: '',
    driverName: '',
    driverMobile: '',
    lrNo: '',
    ewayBillNo: '',
  });

  const ewayQ = useQuery({
    queryKey: ['mfg-eway-bill'],
    queryFn: () => manufacturingApi.ewayBillStatus(),
  });

  const q = useQuery({
    queryKey: ['mfg-stock-transfer', id],
    queryFn: () => manufacturingApi.getStockTransfer(id),
    refetchInterval: (query) => {
      const status = String((query.state.data?.transfer as Record<string, unknown> | undefined)?.status ?? '');
      return status === 'IN_TRANSIT' ? 30000 : false;
    },
  });

  const t = q.data?.transfer as Record<string, unknown> | undefined;
  const status = String(t?.status ?? '');
  const isDraft = status === 'DRAFT';
  const workflow = (t?.workflow ?? []) as WorkflowStep[];
  const gatePass = (t?.gatePass ?? null) as GatePassInfo | null;
  const driverTrackUrl = t?.driverTrackUrl as string | undefined;
  const lastLocationAt = t?.lastLocationAt as string | undefined;

  const ewayStatus = ewayQ.data as {
    enabled?: boolean;
    configured?: boolean;
    mockMode?: boolean;
    sandbox?: boolean;
    message?: string;
  } | undefined;
  const ewayFeatureOn = Boolean(ewayStatus?.enabled && ewayStatus?.configured);

  const generateEwayM = useMutation({
    mutationFn: () => manufacturingApi.ewayBillGenerateForTransfer(id),
    onSuccess: (data) => {
      const no = String(data.ewayBillNo ?? '');
      if (no) {
        setDispatchForm((f) => ({ ...f, ewayBillNo: no }));
        toast.success(data.mockMode ? `Mock e-way bill: ${no}` : `E-way bill generated: ${no}`);
      }
      qc.invalidateQueries({ queryKey: ['mfg-stock-transfer', id] });
    },
    onError: (e: Error) => toast.error(e.message || 'E-way generation failed'),
  });

  const enableEwayM = useMutation({
    mutationFn: () => manufacturingApi.ewayBillUpdateSettings({ enabled: true, sandbox: true }),
    onSuccess: () => {
      toast.success('E-way bill enabled (sandbox mode)');
      qc.invalidateQueries({ queryKey: ['mfg-eway-bill'] });
    },
    onError: (e: Error) => toast.error(e.message || 'Could not enable e-way bill'),
  });

  const actionM = useMutation({
    mutationFn: async ({ action, body }: { action: string; body?: Record<string, unknown> }) => {
      if (action === 'approve') return manufacturingApi.approveStockTransfer(id);
      if (action === 'dispatch') return manufacturingApi.dispatchStockTransfer(id, body);
      if (action === 'receive') return manufacturingApi.receiveStockTransfer(id);
      if (action === 'cancel') return manufacturingApi.cancelStockTransfer(id);
    },
    onSuccess: () => {
      toast.success('Transfer updated');
      qc.invalidateQueries({ queryKey: ['mfg-stock-transfer', id] });
      qc.invalidateQueries({ queryKey: ['mfg-stock-transfers'] });
      setDispatchOpen(false);
    },
    onError: (e: Error) => toast.error(e.message || 'Action failed'),
  });

  const openPrint = () => {
    const label = t?.documentType === 'STOCK_TRANSFER_INVOICE' ? 'Tax Invoice' : 'Challan';
    const win = openPrintPreviewWindow(`${label} — ${t?.transferNo}`);
    if (!win) return toast.error('Allow pop-ups to print');
    fetchAndShowPrintPreview(win, () => manufacturingApi.printStockTransfer(id), String(t?.transferNo));
  };

  const copyTrackLink = async () => {
    if (!driverTrackUrl) return;
    try {
      await navigator.clipboard.writeText(driverTrackUrl);
      toast.success('Driver track link copied');
    } catch {
      toast.error('Could not copy link');
    }
  };

  if (q.isLoading) return <MfgLoadingPanel label="Loading transfer…" />;
  if (!t) return <p className="p-6 text-stone-500">Transfer not found.</p>;

  if (isDraft) {
    return <StockTransferForm transferId={id} />;
  }

  const lines = (t.lines as Array<Record<string, unknown>>) ?? [];
  const fromWh = t.fromWarehouse as { name?: string } | null;
  const toWh = t.toWarehouse as { name?: string } | null;
  const transitWh = t.transitWarehouse as { name?: string; code?: string } | null;
  const ewayRequired = Boolean(t.ewayBillRequired);

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/manufacturing/stock-transfers" className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
            <ArrowLeft size={18} />
          </Link>
          <MfgPageHeader
            eyebrow="Stock transfer"
            title={String(t.transferNo)}
            subtitle={`${fromWh?.name ?? '—'} → ${toWh?.name ?? '—'}`}
          />
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <MfgStatusChip status={status} />
          <MfgBtn variant="secondary" onClick={openPrint}><Printer size={16} className="mr-1" />Print</MfgBtn>
          {status === 'APPROVED' || status === 'DRAFT' ? (
            <MfgBtn onClick={() => {
              setDispatchForm({
                vehicleNo: String(t.vehicleNo ?? ''),
                transporterName: String(t.transporterName ?? ''),
                driverName: String(t.driverName ?? ''),
                driverMobile: String(t.driverMobile ?? ''),
                lrNo: String(t.lrNo ?? ''),
                ewayBillNo: String(t.ewayBillNo ?? ''),
              });
              setDispatchOpen(true);
            }}>
              <Truck size={16} className="mr-1" />Dispatch
            </MfgBtn>
          ) : null}
          {status === 'DRAFT' ? (
            <MfgBtn variant="secondary" onClick={() => actionM.mutate({ action: 'approve' })}>Approve</MfgBtn>
          ) : null}
          {status === 'IN_TRANSIT' ? (
            <MfgBtn onClick={() => actionM.mutate({ action: 'receive' })}>Receive goods</MfgBtn>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <MfgCard className="p-4 space-y-3 lg:col-span-2">
          <p className="font-semibold text-emerald-900">Status & approval trail</p>
          <ol className="space-y-2">
            {workflow.length ? workflow.map((w) => (
              <li key={`${w.step}-${w.at}`} className="flex items-start gap-2 text-sm">
                <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-stone-800">{w.step}</p>
                  <p className="text-xs text-stone-500">
                    {new Date(w.at).toLocaleString('en-IN')}
                    {w.byName ? ` · ${w.byName}` : ''}
                  </p>
                </div>
              </li>
            )) : (
              <li className="flex items-center gap-2 text-sm text-stone-500">
                <Circle size={14} /> No workflow events yet
              </li>
            )}
          </ol>
        </MfgCard>

        <MfgCard className="p-4 space-y-1 text-sm">
          <p className="font-semibold">Totals</p>
          <p>Taxable: {fmtInr(Number(t.taxableTotal))}</p>
          {Number(t.igstTotal) > 0 ? <p>IGST: {fmtInr(Number(t.igstTotal))}</p> : null}
          {Number(t.cgstTotal) > 0 ? <p>CGST: {fmtInr(Number(t.cgstTotal))}</p> : null}
          {Number(t.sgstTotal) > 0 ? <p>SGST: {fmtInr(Number(t.sgstTotal))}</p> : null}
          <p className="font-bold text-emerald-900 text-lg pt-1">{fmtInr(Number(t.grandTotal))}</p>
        </MfgCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <MfgCard className="p-4 space-y-2">
          <p className="font-semibold text-emerald-900">{DOC_LABEL[String(t.documentType)] ?? t.documentType}</p>
          <div className="grid sm:grid-cols-2 gap-2 text-sm text-stone-600">
            <p>Date: {String(t.transferDate).slice(0, 10)}</p>
            <p>POS: {String(t.placeOfSupply ?? '—')}</p>
            <p>Vehicle: {String(t.vehicleNo ?? '—')}</p>
            <p>Driver: {String(t.driverName ?? '—')}</p>
            {transitWh ? <p className="sm:col-span-2">Transit hub: {transitWh.name} ({transitWh.code})</p> : null}
          </div>
        </MfgCard>

        <MfgCard className="p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-emerald-900 flex items-center gap-1.5">
              <QrCode size={16} /> Gate pass
            </p>
            {gatePass ? <MfgStatusChip status={gatePass.status} /> : null}
          </div>
          {gatePass ? (
            <div className="text-sm text-stone-600 space-y-1">
              <p>Pass no: <span className="font-mono font-medium">{gatePass.passNo}</span></p>
              <p>Vehicle: {gatePass.vehicleNo ?? '—'} · Driver: {gatePass.driverName ?? '—'}</p>
              {gatePass.exitAt ? (
                <p className="text-emerald-700">Gate exit: {new Date(gatePass.exitAt).toLocaleString('en-IN')}</p>
              ) : (
                <p className="text-amber-700">Pending gate scan for vehicle exit</p>
              )}
              {gatePass.scanUrl ? (
                <Link href={gatePass.scanUrl} className="text-emerald-800 underline text-xs">
                  Open gate scan preview
                </Link>
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-stone-500">Gate pass is generated when transfer is dispatched.</p>
          )}
        </MfgCard>
      </div>

      {(status === 'IN_TRANSIT' || driverTrackUrl) ? (
        <MfgCard className="p-4 space-y-2 bg-sky-50/40 border-sky-100">
          <p className="font-semibold text-sky-900 flex items-center gap-1.5">
            <MapPin size={16} /> Live transport tracking
          </p>
          {lastLocationAt ? (
            <p className="text-sm text-stone-600">
              Last GPS update: {new Date(lastLocationAt).toLocaleString('en-IN')}
            </p>
          ) : (
            <p className="text-sm text-stone-500">Driver has not shared location yet.</p>
          )}
          {driverTrackUrl ? (
            <div className="flex flex-wrap gap-2 pt-1">
              <MfgBtn size="sm" variant="secondary" onClick={copyTrackLink}>
                <Copy size={14} className="mr-1" /> Copy driver link
              </MfgBtn>
              <a href={driverTrackUrl} target="_blank" rel="noreferrer">
                <MfgBtn size="sm" variant="secondary">Open driver page</MfgBtn>
              </a>
            </div>
          ) : null}
          <p className="text-2xs text-stone-500">
            Driver opens link on mobile → allows location → live pings while in transit. No ERP login needed.
          </p>
        </MfgCard>
      ) : null}

      <MfgCard className="overflow-hidden p-0">
        <MfgResponsiveTable>
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">HSN</th>
                <th className="px-4 py-3 text-right">Qty</th>
                <th className="px-4 py-3 text-right">Taxable</th>
                <th className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={String(l.tenantProductVariantId)} className="border-b border-stone-100">
                  <td className="px-4 py-3">
                    <p className="font-medium">{String(l.productName)}</p>
                    <p className="text-2xs text-stone-500">{String(l.variantName)}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{String(l.hsnCode ?? '—')}</td>
                  <td className="px-4 py-3 text-right">{Number(l.quantity)} {String(l.uom ?? '')}</td>
                  <td className="px-4 py-3 text-right">{fmtInr(Number(l.taxableValue))}</td>
                  <td className="px-4 py-3 text-right font-medium">{fmtInr(Number(l.lineTotal))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </MfgResponsiveTable>
      </MfgCard>

      <MfgSheet open={dispatchOpen} onClose={() => setDispatchOpen(false)} title="Dispatch transfer">
        <div className="space-y-4 p-4">
          {ewayRequired && !dispatchForm.ewayBillNo ? (
            <MfgCard className="bg-amber-50 border-amber-200 p-3 text-sm text-amber-900 flex gap-2">
              <AlertTriangle size={18} className="shrink-0" />
              <div className="space-y-2 flex-1">
                <p>E-way bill required (value ≥ ₹50,000)</p>
                {ewayFeatureOn ? (
                  <MfgBtn
                    variant="secondary"
                    className="text-xs"
                    disabled={generateEwayM.isPending}
                    onClick={() => generateEwayM.mutate()}
                  >
                    {generateEwayM.isPending ? 'Generating…' : 'Generate via PeriOne (sandbox)'}
                  </MfgBtn>
                ) : (
                  <p className="text-2xs text-amber-800">
                    {ewayStatus?.message ?? 'Enable e-way bill in settings or enter number manually.'}
                    {ewayStatus?.configured && !ewayStatus?.enabled ? (
                      <button
                        type="button"
                        className="ml-2 underline font-medium"
                        onClick={() => enableEwayM.mutate()}
                      >
                        Enable sandbox
                      </button>
                    ) : null}
                  </p>
                )}
              </div>
            </MfgCard>
          ) : null}
          <label className="block text-sm"><span className="text-stone-600">Vehicle no. *</span>
            <MfgInput className="mt-1" value={dispatchForm.vehicleNo} onChange={(e) => setDispatchForm((f) => ({ ...f, vehicleNo: e.target.value }))} />
          </label>
          <label className="block text-sm"><span className="text-stone-600">Transporter</span>
            <MfgInput className="mt-1" value={dispatchForm.transporterName} onChange={(e) => setDispatchForm((f) => ({ ...f, transporterName: e.target.value }))} />
          </label>
          <label className="block text-sm"><span className="text-stone-600">Driver name</span>
            <MfgInput className="mt-1" value={dispatchForm.driverName} onChange={(e) => setDispatchForm((f) => ({ ...f, driverName: e.target.value }))} />
          </label>
          <label className="block text-sm"><span className="text-stone-600">Driver mobile</span>
            <MfgInput className="mt-1 font-mono" value={dispatchForm.driverMobile} onChange={(e) => setDispatchForm((f) => ({ ...f, driverMobile: e.target.value }))} placeholder="10-digit mobile" />
          </label>
          <label className="block text-sm"><span className="text-stone-600">LR no.</span>
            <MfgInput className="mt-1" value={dispatchForm.lrNo} onChange={(e) => setDispatchForm((f) => ({ ...f, lrNo: e.target.value }))} />
          </label>
          <label className="block text-sm"><span className="text-stone-600">E-way bill{ewayRequired ? ' *' : ''}</span>
            <MfgInput className="mt-1 font-mono" value={dispatchForm.ewayBillNo} onChange={(e) => setDispatchForm((f) => ({ ...f, ewayBillNo: e.target.value }))} />
          </label>
          <p className="text-2xs text-stone-500">
            On dispatch: stock moves out, gate pass is created, and a driver tracking link is generated.
          </p>
          <MfgBtn
            onClick={() => actionM.mutate({
              action: 'dispatch',
              body: {
                vehicleNo: dispatchForm.vehicleNo.trim(),
                transporterName: dispatchForm.transporterName.trim() || undefined,
                driverName: dispatchForm.driverName.trim() || undefined,
                driverMobile: dispatchForm.driverMobile.trim() || undefined,
                lrNo: dispatchForm.lrNo.trim() || undefined,
                ewayBillNo: dispatchForm.ewayBillNo.trim() || undefined,
                generateEwayBill:
                  ewayFeatureOn && ewayRequired && !dispatchForm.ewayBillNo.trim(),
              },
            })}
            disabled={!dispatchForm.vehicleNo.trim() || (ewayRequired && !dispatchForm.ewayBillNo.trim() && !ewayFeatureOn) || actionM.isPending}
          >
            Confirm dispatch
          </MfgBtn>
        </div>
      </MfgSheet>
    </div>
  );
}
