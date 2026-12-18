'use client';

import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ImageIcon,
  Package,
  QrCode,
  Truck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { getApiUrl } from '@/lib/api/config';
import { formatInr, cn } from '@/lib/utils';
import { getMfgPermissions, mfgCanScanGate } from '@/lib/mfg-permissions';
import { GatePassScanner } from '@/components/manufacturing/gate-pass-scanner';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
  MfgResponsiveTable,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';

type GateLine = {
  productName: string;
  quantity: number;
  uom?: string | null;
  rate: number;
  lineTotal: number;
  freeQty?: number;
  isFree?: boolean;
};

type GatePreview = {
  id: string;
  passNo: string;
  vehicleNo?: string | null;
  driverName?: string | null;
  driverMobile?: string | null;
  status: string;
  alreadyApproved?: boolean;
  supplyBill?: GateBillSummary | null;
  stockTransfer?: { transferNo?: string; status?: string; grandTotal?: number } | null;
  itemsSummary?: string | null;
};

type GateBillSummary = {
  id?: string;
  billNo?: string;
  customerName?: string | null;
  grandTotal?: number;
  amountPaid?: number;
  balanceDue?: number;
  billDate?: string;
  dueDate?: string | null;
  status?: string;
  paymentStatus?: string;
  paymentMode?: string;
  pendingPaymentAmount?: number;
  gstInvoiceNo?: string | null;
  lines?: GateLine[];
};

type GatePassRow = {
  id: string;
  passNo: string;
  vehicleNo?: string | null;
  driverName?: string | null;
  driverMobile?: string | null;
  status: string;
  exitAt?: string | null;
  exitScannedAt?: string | null;
  exitPhotoUrl?: string | null;
  exitPhotoName?: string | null;
  notes?: string | null;
  createdAt?: string;
  itemsSummary?: string | null;
  supplyBill?: GateBillSummary | null;
};

const GATE_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'PENDING', label: 'At gate' },
  { id: 'EXIT_APPROVED', label: 'Exited' },
] as const;

function gateStatusLabel(status: string) {
  if (status === 'EXIT_APPROVED') return 'Exit cleared';
  if (status === 'PENDING') return 'Awaiting exit';
  return status.replace(/_/g, ' ');
}

function invoiceStatusLabel(b?: GateBillSummary | null) {
  if (!b) return '—';
  if (b.gstInvoiceNo) return `GST · ${b.gstInvoiceNo}`;
  if (b.paymentStatus === 'PAID') return 'Paid · supply bill';
  if (b.paymentStatus === 'INVOICED') return 'Tax invoiced';
  if (b.paymentStatus === 'PARTIAL_PENDING') return 'Partial · approval pending';
  if (b.paymentStatus === 'PARTIAL') return 'Partial paid';
  if (b.paymentStatus === 'UNPAID') return 'Unpaid / credit';
  return b.status?.replace(/_/g, ' ') ?? '—';
}

function mediaUrl(path?: string | null) {
  if (!path) return '';
  if (path.startsWith('http')) return path;
  return `${getApiUrl()}${path}`;
}

export default function GatePassPage() {
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const canScan = mfgCanScanGate(getMfgPermissions());
  const fileRef = useRef<HTMLInputElement>(null);

  const [qrToken, setQrToken] = useState('');
  const [preview, setPreview] = useState<GatePreview | null>(null);
  const [notes, setNotes] = useState('');
  const [exitPhoto, setExitPhoto] = useState<{ url: string; fileName: string } | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState<string>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const passesQ = useQuery({
    queryKey: ['mfg-gate-passes'],
    queryFn: () => manufacturingApi.gatePasses(),
  });
  const allPasses = (passesQ.data?.passes ?? []) as GatePassRow[];
  const passes =
    logFilter === 'all' ? allPasses : allPasses.filter((p) => p.status === logFilter);
  const pendingCount = allPasses.filter((p) => p.status === 'PENDING').length;
  const exitedCount = allPasses.filter((p) => p.status === 'EXIT_APPROVED').length;

  const loadPreview = useCallback(async (token: string) => {
    const trimmed = token.trim();
    if (!trimmed) return;
    try {
      const data = (await manufacturingApi.previewGatePass(trimmed)) as GatePreview;
      setPreview(data);
      setQrToken(trimmed);
    } catch (e) {
      setPreview(null);
      toast.error(e instanceof ApiError ? e.message : 'Invalid gate pass QR');
    }
  }, []);

  useEffect(() => {
    const fromUrl = searchParams.get('token') || searchParams.get('t');
    if (fromUrl) void loadPreview(fromUrl);
  }, [searchParams, loadPreview]);

  const uploadPhoto = useMutation({
    mutationFn: (file: File) => manufacturingApi.uploadGateExitPhoto(file),
    onSuccess: (data) => {
      setExitPhoto(data);
      toast.success('Exit photo uploaded');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Photo upload failed'),
  });

  const invalidateAfterGateExit = () => {
    qc.invalidateQueries({ queryKey: ['mfg-gate-passes'] });
    qc.invalidateQueries({ queryKey: ['mfg-supply-bills'] });
    qc.invalidateQueries({ queryKey: ['mfg-sales-dash'] });
    qc.invalidateQueries({ queryKey: ['mfg-internal-child-desk'] });
  };

  const scan = useMutation({
    mutationFn: () =>
      manufacturingApi.scanGatePass({
        qrToken: qrToken.trim(),
        notes: notes.trim() || undefined,
        exitPhotoUrl: exitPhoto?.url,
        exitPhotoName: exitPhoto?.fileName,
      }),
    onSuccess: (data) => {
      const msg = (data as { message?: string }).message ?? 'Exit approved';
      toast.success(msg);
      setPreview(null);
      setQrToken('');
      setNotes('');
      setExitPhoto(null);
      setPhotoPreview(null);
      invalidateAfterGateExit();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Scan failed'),
  });

  const [approvingId, setApprovingId] = useState<string | null>(null);

  const approveFromList = useMutation({
    mutationFn: (passId: string) => manufacturingApi.approveGatePassExit(passId),
    onMutate: (passId) => setApprovingId(passId),
    onSettled: () => setApprovingId(null),
    onSuccess: (data) => {
      const msg = (data as { message?: string }).message ?? 'Exit approved';
      toast.success(msg);
      invalidateAfterGateExit();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Approval failed'),
  });

  const onQrScanned = (code: string) => {
    setQrToken(code);
    void loadPreview(code);
  };

  const onPickPhoto = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please choose a photo (JPEG/PNG/WebP)');
      return;
    }
    setPhotoPreview(URL.createObjectURL(file));
    uploadPhoto.mutate(file);
  };

  const clearPreview = () => {
    setPreview(null);
    setQrToken('');
    setNotes('');
    setExitPhoto(null);
    setPhotoPreview(null);
  };

  const lines = preview?.supplyBill?.lines ?? [];

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <MfgPageHeader
        eyebrow="Security"
        title="Gate pass scanner"
        subtitle="Scan QR · verify products · capture exit photo · approve vehicle exit"
        breadcrumb={[{ label: 'Dashboard', href: '/manufacturing' }, { label: 'Gate pass' }]}
      />

      {canScan ? (
        <MfgCard className="space-y-4 border-emerald-200 bg-emerald-50/30">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-700 text-white">
              <QrCode size={24} />
            </div>
            <div>
              <h2 className="font-bold text-emerald-900">Gate exit check</h2>
              <p className="text-xs text-stone-600">Scan QR from supply bill or gate pass printout</p>
            </div>
          </div>

          <GatePassScanner onScan={onQrScanned} disabled={scan.isPending} />

          <MfgField label="Or paste QR token / URL">
            <div className="flex gap-2">
              <MfgInput
                className="font-mono text-xs"
                placeholder="Token or scan URL…"
                value={qrToken}
                onChange={(e) => setQrToken(e.target.value)}
              />
              <MfgBtn
                type="button"
                variant="secondary"
                onClick={() => void loadPreview(qrToken)}
                disabled={!qrToken.trim()}
              >
                Load
              </MfgBtn>
            </div>
          </MfgField>
        </MfgCard>
      ) : null}

      {preview ? (
        <MfgCard className="space-y-4 border-stone-200">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Gate pass</p>
              <p className="text-xl font-bold font-mono text-emerald-900">{preview.passNo}</p>
              <div className="mt-1 flex flex-wrap gap-2 items-center">
                <MfgStatusChip status={preview.status === 'EXIT_APPROVED' ? 'invoiced' : 'pending'} />
                {preview.alreadyApproved ? (
                  <span className="text-xs text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full">
                    Already cleared at gate
                  </span>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              onClick={clearPreview}
              className="rounded-lg p-2 text-stone-400 hover:bg-stone-100"
              aria-label="Clear"
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 text-sm">
            <div className="rounded-xl border border-stone-200 bg-stone-50/60 p-3">
              <p className="text-2xs uppercase text-stone-500 font-semibold">
                {preview.stockTransfer ? 'Stock transfer' : 'Supply bill'}
              </p>
              <p className="font-mono font-bold text-stone-900">
                {preview.stockTransfer?.transferNo ?? preview.supplyBill?.billNo ?? '—'}
              </p>
              <p className="text-stone-600">
                {preview.stockTransfer
                  ? `Inter-godown FG · ${preview.stockTransfer.status ?? ''}`
                  : preview.supplyBill?.customerName ?? '—'}
              </p>
              <p className="font-semibold tabular-nums mt-1">
                {formatInr(preview.stockTransfer?.grandTotal ?? preview.supplyBill?.grandTotal ?? 0)}
              </p>
              {preview.itemsSummary && preview.stockTransfer ? (
                <p className="text-2xs text-stone-500 mt-1">{preview.itemsSummary}</p>
              ) : null}
              <div className="mt-2 flex flex-wrap gap-1.5">
                <MfgStatusChip
                  status={preview.supplyBill?.paymentStatus ?? preview.supplyBill?.status ?? 'pending'}
                />
                {preview.supplyBill?.gstInvoiceNo ? (
                  <span className="text-2xs font-mono bg-violet-100 text-violet-800 px-2 py-0.5 rounded-full">
                    {preview.supplyBill.gstInvoiceNo}
                  </span>
                ) : null}
              </div>
              {preview.supplyBill && (preview.supplyBill.balanceDue ?? 0) > 0 ? (
                <p className="text-2xs text-amber-800 font-semibold mt-1">
                  Balance due {formatInr(preview.supplyBill.balanceDue ?? 0)}
                </p>
              ) : null}
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50/60 p-3">
              <p className="text-2xs uppercase text-stone-500 font-semibold flex items-center gap-1">
                <Truck size={12} /> Vehicle
              </p>
              <p className="font-bold">{preview.vehicleNo ?? '—'}</p>
              <p className="text-stone-600 text-xs mt-1">
                {preview.driverName ?? '—'}
                {preview.driverMobile ? ` · ${preview.driverMobile}` : ''}
              </p>
            </div>
          </div>

          <div>
            <p className="text-sm font-semibold text-stone-900 flex items-center gap-2 mb-2">
              <Package size={16} /> Products on pass
            </p>
            <MfgResponsiveTable>
              <table className="w-full text-sm">
                <thead className="bg-stone-50 text-2xs uppercase text-stone-500">
                  <tr>
                    <th className="py-2 px-3 text-left">Product</th>
                    <th className="py-2 px-3 text-right">Qty</th>
                    <th className="py-2 px-3 text-right">Rate</th>
                    <th className="py-2 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-4 text-center text-stone-500 text-xs">
                        No line items
                      </td>
                    </tr>
                  ) : (
                    lines.map((l, i) => (
                      <tr key={i} className="border-t border-stone-100">
                        <td className="py-2 px-3">
                          {l.productName}
                          {l.isFree ? (
                            <span className="ml-1 text-2xs font-bold text-emerald-700">FREE</span>
                          ) : null}
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums">
                          {l.quantity}
                          {l.uom ? ` ${l.uom}` : ''}
                          {l.freeQty ? (
                            <span className="block text-2xs text-emerald-700">+{l.freeQty} free</span>
                          ) : null}
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums">{formatInr(l.rate)}</td>
                        <td className="py-2 px-3 text-right tabular-nums font-medium">
                          {formatInr(l.lineTotal)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </MfgResponsiveTable>
          </div>

          {!preview.alreadyApproved && canScan ? (
            <div className="space-y-3 border-t border-stone-100 pt-4">
              <MfgField label="Exit photo (vehicle / loaded goods)">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => onPickPhoto(e.target.files?.[0] ?? null)}
                />
                <div className="flex flex-wrap gap-2">
                  <MfgBtn
                    type="button"
                    variant="secondary"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploadPhoto.isPending}
                  >
                    <Camera size={16} />
                    {uploadPhoto.isPending ? 'Uploading…' : 'Take / upload photo'}
                  </MfgBtn>
                  {exitPhoto ? (
                    <span className="text-xs text-emerald-800 flex items-center gap-1 self-center">
                      <ImageIcon size={14} /> {exitPhoto.fileName}
                    </span>
                  ) : (
                    <span className="text-xs text-stone-500 self-center">Optional but recommended</span>
                  )}
                </div>
                {photoPreview ? (
                  <img
                    src={photoPreview}
                    alt="Exit photo preview"
                    className="mt-2 max-h-40 rounded-xl border border-stone-200 object-cover"
                  />
                ) : null}
              </MfgField>

              <MfgField label="Gate notes">
                <MfgInput
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Seal OK · 2 helpers · etc."
                />
              </MfgField>

              <MfgBtn
                className="w-full"
                size="lg"
                onClick={() => scan.mutate()}
                disabled={!qrToken.trim() || scan.isPending}
              >
                <CheckCircle2 size={18} /> Approve gate exit & save record
              </MfgBtn>
            </div>
          ) : null}
        </MfgCard>
      ) : null}

      <MfgCard padding="sm" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold flex items-center gap-2">
              <QrCode size={16} /> Gate pass records
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              {pendingCount} at gate · {exitedCount} exited · tap row for details
              {canScan ? ' · use Approve exit when QR scan is not needed' : ''}
            </p>
          </div>
          <div className="flex gap-1 rounded-lg border border-stone-200 bg-stone-50 p-0.5">
            {GATE_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setLogFilter(f.id)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                  logFilter === f.id ? 'bg-white text-emerald-900 shadow-sm' : 'text-stone-600',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <MfgResponsiveTable>
          <table className="w-full text-sm min-w-[900px]">
            <thead className="bg-stone-50 text-2xs uppercase text-stone-500">
              <tr>
                <th className="py-2.5 pl-2 pr-1 w-8" />
                <th className="py-2.5 pr-3 text-left">Gate pass</th>
                <th className="py-2.5 pr-3 text-left">Supply bill</th>
                <th className="py-2.5 pr-3 text-left">Invoice / payment</th>
                <th className="py-2.5 pr-3 text-left">Gate status</th>
                <th className="py-2.5 pr-3 text-left">Vehicle</th>
                <th className="py-2.5 pr-3 text-left">Exit</th>
                {canScan ? <th className="py-2.5 pr-3 text-left w-[120px]">Action</th> : null}
              </tr>
            </thead>
            <tbody>
              {passesQ.isLoading ? (
                <tr>
                  <td colSpan={canScan ? 8 : 7} className="py-8 text-center text-stone-500 text-xs">Loading…</td>
                </tr>
              ) : passes.length === 0 ? (
                <tr>
                  <td colSpan={canScan ? 8 : 7} className="py-8 text-center text-stone-500 text-xs">
                    No gate passes — plant wholesale, bill to child company, or stock transfer dispatch only (not branch / biller)
                  </td>
                </tr>
              ) : (
                passes.map((p) => {
                  const open = expandedId === p.id;
                  const bill = p.supplyBill;
                  const lines = bill?.lines ?? [];
                  return (
                    <Fragment key={p.id}>
                      <tr
                        className={cn(
                          'border-t border-stone-100 cursor-pointer hover:bg-stone-50/80',
                          open && 'bg-emerald-50/40',
                        )}
                        onClick={() => setExpandedId(open ? null : p.id)}
                      >
                        <td className="py-3 pl-2 pr-1 text-stone-400">
                          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        </td>
                        <td className="py-3 pr-3">
                          <span className="font-mono text-xs font-bold text-emerald-900">{p.passNo}</span>
                          <span className="block text-2xs text-stone-400">
                            {p.createdAt
                              ? new Date(p.createdAt).toLocaleString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : ''}
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          <span className="font-mono text-xs font-bold text-stone-900">
                            {bill?.billNo ?? '—'}
                          </span>
                          <span className="block text-xs text-stone-600 truncate max-w-[160px]">
                            {bill?.customerName ?? '—'}
                          </span>
                          {bill?.grandTotal != null ? (
                            <span className="block text-2xs font-semibold tabular-nums text-stone-800 mt-0.5">
                              {formatInr(bill.grandTotal)}
                            </span>
                          ) : null}
                        </td>
                        <td className="py-3 pr-3">
                          <MfgStatusChip status={bill?.paymentStatus ?? bill?.status ?? 'pending'} />
                          <span className="block text-2xs text-stone-600 mt-1 max-w-[140px]">
                            {invoiceStatusLabel(bill)}
                          </span>
                          {bill && bill.balanceDue != null && bill.balanceDue > 0 ? (
                            <span className="block text-2xs font-semibold text-amber-800 tabular-nums">
                              Due {formatInr(bill.balanceDue)}
                            </span>
                          ) : null}
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={cn(
                              'inline-flex rounded-full px-2.5 py-1 text-2xs font-bold',
                              p.status === 'EXIT_APPROVED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-900',
                            )}
                          >
                            {gateStatusLabel(p.status)}
                          </span>
                        </td>
                        <td className="py-3 pr-3 text-xs">
                          <span className="font-medium">{p.vehicleNo ?? '—'}</span>
                          {p.driverName ? (
                            <span className="block text-2xs text-stone-500">{p.driverName}</span>
                          ) : null}
                        </td>
                        <td className="py-3 pr-3 text-xs whitespace-nowrap">
                          {p.exitAt ? (
                            <span className="text-emerald-800 font-medium">
                              {new Date(p.exitAt).toLocaleString('en-IN')}
                            </span>
                          ) : (
                            <span className="text-amber-700 font-medium">Not exited</span>
                          )}
                          {p.exitPhotoUrl ? (
                            <a
                              href={mediaUrl(p.exitPhotoUrl)}
                              target="_blank"
                              rel="noreferrer"
                              className="block text-2xs text-emerald-700 underline mt-0.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              Exit photo
                            </a>
                          ) : null}
                        </td>
                        {canScan ? (
                          <td className="py-3 pr-3" onClick={(e) => e.stopPropagation()}>
                            {p.status === 'PENDING' ? (
                              <MfgBtn
                                size="sm"
                                className="whitespace-nowrap"
                                disabled={approveFromList.isPending}
                                onClick={() => approveFromList.mutate(p.id)}
                              >
                                {approvingId === p.id ? '…' : (
                                  <>
                                    <CheckCircle2 size={14} /> Approve exit
                                  </>
                                )}
                              </MfgBtn>
                            ) : (
                              <span className="text-2xs text-stone-400">Cleared</span>
                            )}
                          </td>
                        ) : null}
                      </tr>
                      {open ? (
                        <tr className="bg-stone-50/60 border-t border-stone-100">
                          <td colSpan={canScan ? 8 : 7} className="px-4 py-4">
                            <div className="grid gap-4 lg:grid-cols-3">
                              <div className="rounded-xl border border-stone-200 bg-white p-3 space-y-2 text-xs">
                                <p className="font-semibold text-stone-800 uppercase tracking-wide text-2xs">
                                  Invoice summary
                                </p>
                                <dl className="space-y-1.5">
                                  <div className="flex justify-between gap-2">
                                    <dt className="text-stone-500">Bill date</dt>
                                    <dd>{bill?.billDate ?? '—'}</dd>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <dt className="text-stone-500">Payment mode</dt>
                                    <dd>{bill?.paymentMode ?? '—'}</dd>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <dt className="text-stone-500">Paid</dt>
                                    <dd className="tabular-nums font-medium">
                                      {formatInr(bill?.amountPaid ?? 0)}
                                    </dd>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <dt className="text-stone-500">Balance</dt>
                                    <dd className="tabular-nums font-medium">
                                      {formatInr(bill?.balanceDue ?? 0)}
                                    </dd>
                                  </div>
                                  {bill?.gstInvoiceNo ? (
                                    <div className="flex justify-between gap-2">
                                      <dt className="text-stone-500">GST invoice</dt>
                                      <dd className="font-mono font-bold text-emerald-800">
                                        {bill.gstInvoiceNo}
                                      </dd>
                                    </div>
                                  ) : null}
                                  {bill?.dueDate ? (
                                    <div className="flex justify-between gap-2">
                                      <dt className="text-stone-500">Due date</dt>
                                      <dd>{bill.dueDate}</dd>
                                    </div>
                                  ) : null}
                                </dl>
                              </div>

                              <div className="rounded-xl border border-stone-200 bg-white p-3 space-y-2 text-xs">
                                <p className="font-semibold text-stone-800 uppercase tracking-wide text-2xs">
                                  Gate exit record
                                </p>
                                <dl className="space-y-1.5">
                                  <div className="flex justify-between gap-2">
                                    <dt className="text-stone-500">Driver</dt>
                                    <dd>
                                      {p.driverName ?? '—'}
                                      {p.driverMobile ? ` · ${p.driverMobile}` : ''}
                                    </dd>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <dt className="text-stone-500">Scanned at</dt>
                                    <dd>
                                      {p.exitScannedAt
                                        ? new Date(p.exitScannedAt).toLocaleString('en-IN')
                                        : '—'}
                                    </dd>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <dt className="text-stone-500">Notes</dt>
                                    <dd className="text-right max-w-[180px]">{p.notes ?? '—'}</dd>
                                  </div>
                                </dl>
                                {p.exitPhotoUrl ? (
                                  <img
                                    src={mediaUrl(p.exitPhotoUrl)}
                                    alt="Exit photo"
                                    className="mt-2 max-h-32 rounded-lg border border-stone-200 object-cover"
                                  />
                                ) : null}
                                {canScan && p.status === 'PENDING' ? (
                                  <MfgBtn
                                    className="w-full mt-2"
                                    size="sm"
                                    disabled={approveFromList.isPending}
                                    onClick={() => approveFromList.mutate(p.id)}
                                  >
                                    <CheckCircle2 size={16} /> Approve gate exit
                                  </MfgBtn>
                                ) : null}
                              </div>

                              <div className="lg:col-span-1 rounded-xl border border-stone-200 bg-white p-3">
                                <p className="font-semibold text-stone-800 uppercase tracking-wide text-2xs mb-2 flex items-center gap-1">
                                  <Package size={12} /> Products ({lines.length})
                                </p>
                                <div className="max-h-40 overflow-y-auto">
                                  <MfgResponsiveTable className="border-0 shadow-none rounded-lg">
                                  <table className="w-full text-xs">
                                    <thead className="text-2xs text-stone-500">
                                      <tr>
                                        <th className="text-left py-1">Item</th>
                                        <th className="text-right py-1">Qty</th>
                                        <th className="text-right py-1">Amt</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {lines.length === 0 ? (
                                        <tr>
                                          <td colSpan={3} className="py-2 text-stone-400 text-center">
                                            {p.itemsSummary || 'No lines'}
                                          </td>
                                        </tr>
                                      ) : (
                                        lines.map((l, i) => (
                                          <tr key={i} className="border-t border-stone-50">
                                            <td className="py-1.5 pr-2">
                                              {l.productName}
                                              {l.isFree ? (
                                                <span className="text-emerald-700 font-bold ml-1">FREE</span>
                                              ) : null}
                                            </td>
                                            <td className="py-1.5 text-right tabular-nums">
                                              {l.quantity}
                                              {l.uom ? ` ${l.uom}` : ''}
                                            </td>
                                            <td className="py-1.5 text-right tabular-nums">
                                              {formatInr(l.lineTotal)}
                                            </td>
                                          </tr>
                                        ))
                                      )}
                                    </tbody>
                                  </table>
                                  </MfgResponsiveTable>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </MfgResponsiveTable>
      </MfgCard>
    </div>
  );
}
