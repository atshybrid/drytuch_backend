'use client';

import { useCallback, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, QrCode, X } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import { GatePassScanner } from '@/components/manufacturing/gate-pass-scanner';
import { useChildTradeDeskPreviewId } from '@/features/manufacturing/trade-depot/use-trade-depot-desk';
import { isMfgLegalEntityScopeLocked } from '@/lib/mfg-permissions';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';

type ChildGatePassRow = {
  id: string;
  passNo: string;
  status: string;
  itemsSummary?: string | null;
  vehicleNo?: string | null;
  driverName?: string | null;
  createdAt?: string;
  stockTransfer?: { transferNo?: string; status?: string } | null;
};

type GatePreview = {
  id: string;
  passNo: string;
  status: string;
  alreadyApproved?: boolean;
  itemsSummary?: string | null;
  vehicleNo?: string | null;
  driverName?: string | null;
  stockTransfer?: { transferNo?: string; status?: string } | null;
};

const GATE_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'PENDING', label: 'Awaiting approval' },
  { id: 'EXIT_APPROVED', label: 'Approved' },
] as const;

function gateStatusLabel(status: string) {
  if (status === 'EXIT_APPROVED') return 'Approved at depot';
  if (status === 'PENDING') return 'Awaiting approval';
  return status.replace(/_/g, ' ');
}

export default function ChildCompanyGatePage() {
  const qc = useQueryClient();
  const previewLegalEntityId = useChildTradeDeskPreviewId();
  const apiLegalEntityId = isMfgLegalEntityScopeLocked() ? undefined : previewLegalEntityId;
  const [logFilter, setLogFilter] = useState<string>('PENDING');
  const [qrToken, setQrToken] = useState('');
  const [preview, setPreview] = useState<GatePreview | null>(null);
  const [notes, setNotes] = useState('');
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const listQ = useQuery({
    queryKey: ['mfg-child-gate-passes', apiLegalEntityId ?? ''],
    queryFn: () =>
      manufacturingApi.tradeDepotDeskGatePasses({
        legalEntityId: apiLegalEntityId,
      }),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['mfg-child-gate-passes'] });
    qc.invalidateQueries({ queryKey: ['mfg-child-factory-purchases'] });
  };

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

  const scanM = useMutation({
    mutationFn: (body: { qrToken: string; notes?: string }) =>
      manufacturingApi.tradeDepotDeskScanGate(body),
    onSuccess: () => {
      toast.success('Gate cleared — vehicle / goods approved at depot');
      setPreview(null);
      setQrToken('');
      setNotes('');
      invalidate();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Scan failed'),
  });

  const approveM = useMutation({
    mutationFn: (args: { passId: string; notes?: string }) =>
      manufacturingApi.tradeDepotDeskApproveGate(args.passId, {
        notes: args.notes?.trim() || undefined,
      }),
    onMutate: ({ passId }) => setApprovingId(passId),
    onSettled: () => setApprovingId(null),
    onSuccess: () => {
      toast.success('Gate pass approved at depot');
      setPreview(null);
      setQrToken('');
      setNotes('');
      invalidate();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Approval failed'),
  });

  const allPasses = ((listQ.data as { passes?: ChildGatePassRow[] })?.passes ?? []) as ChildGatePassRow[];
  const passes =
    logFilter === 'all' ? allPasses : allPasses.filter((p) => p.status === logFilter);
  const pendingCount = allPasses.filter((p) => p.status === 'PENDING').length;

  const onQrScanned = (code: string) => {
    setQrToken(code);
    void loadPreview(code);
  };

  const clearPreview = () => {
    setPreview(null);
    setQrToken('');
    setNotes('');
  };

  const approvePreview = () => {
    if (!preview?.id) return;
    approveM.mutate({ passId: preview.id, notes });
  };

  return (
    <div className="space-y-6 pb-10 max-w-3xl">
      <MfgPageHeader
        title="Child gate pass"
        subtitle="Factory delivery to your depot and depot → outlet dispatch — not the Vedic plant security gate."
        breadcrumb={[
          { label: 'Child desk', href: '/manufacturing/trade/child' },
          { label: 'Gate pass' },
        ]}
      />

      <MfgCard className="p-4 space-y-4">
        <p className="text-sm text-stone-600">
          After the plant posts an internal bill, delivery is dispatched automatically. When the vehicle
          arrives, scan the transfer QR or approve manually from the list below (no factory security gate).
        </p>
        <GatePassScanner onScan={onQrScanned} disabled={scanM.isPending || approveM.isPending} />
        <MfgField label="Or paste QR token / URL">
          <div className="flex gap-2">
            <MfgInput
              className="font-mono text-xs"
              placeholder="Token from gate pass printout…"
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

      {preview ? (
        <MfgCard className="p-4 space-y-4 border-emerald-200">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Gate pass</p>
              <p className="text-xl font-bold font-mono text-emerald-900">{preview.passNo}</p>
              <div className="mt-1 flex flex-wrap gap-2 items-center">
                <MfgStatusChip status={preview.status === 'EXIT_APPROVED' ? 'invoiced' : 'pending'} />
                <span className="text-xs text-stone-500">{gateStatusLabel(preview.status)}</span>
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
          {preview.stockTransfer?.transferNo ? (
            <p className="text-sm text-stone-600">
              Transfer{' '}
              <span className="font-mono font-semibold">{preview.stockTransfer.transferNo}</span>
              {preview.stockTransfer.status ? ` · ${preview.stockTransfer.status}` : ''}
            </p>
          ) : null}
          <p className="text-sm text-stone-700">{preview.itemsSummary ?? '—'}</p>
          {(preview.vehicleNo || preview.driverName) && (
            <p className="text-xs text-stone-500">
              {[preview.vehicleNo, preview.driverName].filter(Boolean).join(' · ')}
            </p>
          )}
          {!preview.alreadyApproved && preview.status === 'PENDING' ? (
            <div className="space-y-3 border-t border-stone-100 pt-4">
              <MfgField label="Depot notes (optional)">
                <MfgInput
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Vehicle OK · seal intact · etc."
                />
              </MfgField>
              <div className="flex flex-col sm:flex-row gap-2">
                <MfgBtn
                  className="flex-1"
                  size="lg"
                  onClick={() =>
                    scanM.mutate({ qrToken: qrToken.trim(), notes: notes.trim() || undefined })
                  }
                  disabled={!qrToken.trim() || scanM.isPending}
                >
                  <QrCode size={18} /> Approve via QR token
                </MfgBtn>
                <MfgBtn
                  className="flex-1"
                  size="lg"
                  variant="secondary"
                  onClick={approvePreview}
                  disabled={approveM.isPending}
                >
                  <CheckCircle2 size={18} /> Manual approve
                </MfgBtn>
              </div>
            </div>
          ) : null}
        </MfgCard>
      ) : null}

      {listQ.isError ? (
        <MfgCard className="p-4 text-sm text-red-800 border-red-200 bg-red-50">
          {listQ.error instanceof ApiError ? listQ.error.message : 'Could not load gate passes'}
        </MfgCard>
      ) : null}

      {listQ.isLoading ? (
        <MfgLoadingPanel label="Loading gate passes…" />
      ) : (
        <MfgCard className="overflow-hidden p-0">
          <div className="border-b border-stone-100 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <QrCode size={18} className="text-emerald-800" />
              <p className="font-semibold text-stone-900">Depot gate passes</p>
              <span className="text-xs text-stone-500">({pendingCount} awaiting)</span>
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
          {passes.length === 0 ? (
            <p className="p-4 text-sm text-stone-500">
              No child gate passes yet. They appear when factory bills your company and the plant→depot
              transfer is dispatched.
            </p>
          ) : (
            <ul className="divide-y divide-stone-100">
              {passes.slice(0, 40).map((p) => (
                <li key={p.id} className="px-4 py-3 text-sm flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-mono font-semibold text-emerald-900">{p.passNo}</p>
                    <p className="text-stone-600 truncate">{p.itemsSummary ?? '—'}</p>
                    {p.stockTransfer?.transferNo ? (
                      <p className="text-xs text-stone-500 font-mono mt-0.5">{p.stockTransfer.transferNo}</p>
                    ) : null}
                    <p className="text-xs uppercase text-stone-400 mt-0.5">{gateStatusLabel(p.status)}</p>
                  </div>
                  {p.status === 'PENDING' ? (
                    <MfgBtn
                      size="sm"
                      variant="secondary"
                      disabled={approvingId === p.id}
                      onClick={() => approveM.mutate({ passId: p.id })}
                    >
                      {approvingId === p.id ? 'Approving…' : 'Manual approve'}
                    </MfgBtn>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          <div className="p-3 border-t border-stone-100">
            <MfgBtn variant="secondary" size="sm" onClick={() => listQ.refetch()}>
              Refresh
            </MfgBtn>
          </div>
        </MfgCard>
      )}
    </div>
  );
}
