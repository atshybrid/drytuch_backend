'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { MfgBtn, MfgField, MfgInput } from '@/components/manufacturing/manufacturing-ui';
import { MfgIntercompanyFlowStrip } from '@/features/manufacturing/intercompany/mfg-intercompany-flow-ui';

type LineRow = {
  variantId: string;
  productName: string;
  dispatchedQty: number;
  qtyHint?: string;
  receivedQty: number;
  damageQty: number;
  damageNote: string;
};

export function ChildIcPoReceiveDialog({
  poId,
  poNo,
  open,
  onClose,
}: {
  poId: string | null;
  poNo?: string;
  open: boolean;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [lines, setLines] = useState<LineRow[]>([]);

  const ctxQ = useQuery({
    queryKey: ['mfg-child-ic-po-receive', poId],
    queryFn: () => manufacturingApi.tradeDepotDeskIcPoReceiveContext(poId!),
    enabled: open && Boolean(poId),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  useEffect(() => {
    const t = ctxQ.data?.transfer;
    if (!t?.lines?.length) {
      setLines([]);
      return;
    }
    setLines(
      t.lines.map((l) => ({
        variantId: l.variantId,
        productName: l.productName,
        dispatchedQty: l.dispatchedQty,
        qtyHint: (l as { qtyHint?: string }).qtyHint,
        receivedQty: l.dispatchedQty,
        damageQty: 0,
        damageNote: '',
      })),
    );
  }, [ctxQ.data]);

  const saveM = useMutation({
    mutationFn: () =>
      manufacturingApi.tradeDepotDeskIcPoReceive(poId!, {
        lines: lines.map((l) => ({
          variantId: l.variantId,
          receivedQty: l.receivedQty,
          damageQty: l.damageQty || undefined,
          damageNote: l.damageNote.trim() || undefined,
        })),
      }),
    onSuccess: async () => {
      toast.success('Depot inward recorded');
      await qc.invalidateQueries({ queryKey: ['mfg-child-purchase-payables'] });
      await qc.invalidateQueries({ queryKey: ['mfg-trade-depot-desk'] });
      await qc.invalidateQueries({ queryKey: ['mfg-child-stock-overview'] });
      await qc.invalidateQueries({ queryKey: ['mfg-trade-depot-stock'] });
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!open || !poId) return null;

  const transfer = ctxQ.data?.transfer as
    | (NonNullable<typeof ctxQ.data>['transfer'] & { canConfirmInward?: boolean })
    | undefined;
  const waitMessage =
    (ctxQ.data as { message?: string })?.message ??
    (ctxQ.data as { gateExitApproved?: boolean })?.gateExitApproved
      ? 'Gate exit is done — delivery to your depot is syncing. Tap Refresh below.'
      : null;
  const canReceive =
    Boolean(transfer?.canConfirmInward ?? ['DISPATCHED', 'IN_TRANSIT'].includes(transfer?.status ?? '')) &&
    lines.length > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-4">
      <div
        className="w-full max-w-lg rounded-2xl bg-white shadow-xl max-h-[90vh] overflow-hidden flex flex-col"
        role="dialog"
        aria-labelledby="ic-po-receive-title"
      >
        <div className="border-b border-stone-100 px-4 py-3">
          <h2 id="ic-po-receive-title" className="text-base font-bold text-stone-900">
            Confirm inward — {poNo ?? poId.slice(0, 8)}
          </h2>
          <p className="text-xs text-stone-600 mt-1">
            Enter pieces received at your depot. Factory already billed you and sent goods after gate exit.
          </p>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
          <MfgIntercompanyFlowStrip
            variant="child-purchase"
            activeStep={transfer ? 4 : 3}
            compact
            className="border-0 shadow-none bg-stone-50"
          />
          {transfer ? (
            <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-100 rounded-lg px-3 py-2">
              Shipment <span className="font-mono font-semibold">{transfer.transferNo}</span> ·{' '}
              {transfer.status.replace(/_/g, ' ')}
              {transfer.fromWarehouse?.name ? ` · from ${transfer.fromWarehouse.name}` : ''}
            </p>
          ) : ctxQ.isError ? (
            <div className="text-xs text-red-950 bg-red-50 border border-red-200 rounded-lg px-3 py-2 space-y-2">
              <p>{(ctxQ.error as Error).message}</p>
              <MfgBtn size="sm" variant="secondary" onClick={() => void ctxQ.refetch()}>
                Retry
              </MfgBtn>
            </div>
          ) : ctxQ.isLoading ? null : (
            <div className="text-xs text-amber-950 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 space-y-2">
              <p>
                {waitMessage ??
                  'Waiting for factory bill and gate exit. You do not use Stock transfers — plant handles delivery automatically.'}
              </p>
              <MfgBtn size="sm" variant="secondary" onClick={() => void ctxQ.refetch()}>
                Refresh status
              </MfgBtn>
            </div>
          )}
          {ctxQ.isLoading ? (
            <p className="text-sm text-stone-600">Loading shipment lines…</p>
          ) : !transfer ? null : lines.length === 0 ? (
            <p className="text-sm text-stone-600">Nothing to receive on this transfer.</p>
          ) : (
            lines.map((line) => (
              <div key={line.variantId} className="rounded-xl border border-stone-200 p-3 space-y-2">
                <p className="text-sm font-semibold text-stone-900">{line.productName}</p>
                <p className="text-xs text-stone-500">
                  Dispatched {line.dispatchedQty} pcs
                  {line.qtyHint ? ` · invoice ${line.qtyHint}` : ''}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <MfgField label="Received qty (pcs)">
                    <MfgInput
                      type="number"
                      min={0}
                      max={line.dispatchedQty}
                      value={line.receivedQty}
                      onChange={(e) => {
                        const v = Math.min(line.dispatchedQty, Math.max(0, Number(e.target.value) || 0));
                        setLines((prev) =>
                          prev.map((r) =>
                            r.variantId === line.variantId
                              ? { ...r, receivedQty: v, damageQty: Math.min(r.damageQty, v) }
                              : r,
                          ),
                        );
                      }}
                    />
                  </MfgField>
                  <MfgField label="Damage qty">
                    <MfgInput
                      type="number"
                      min={0}
                      max={line.receivedQty}
                      value={line.damageQty}
                      onChange={(e) => {
                        const v = Math.min(line.receivedQty, Math.max(0, Number(e.target.value) || 0));
                        setLines((prev) =>
                          prev.map((r) => (r.variantId === line.variantId ? { ...r, damageQty: v } : r)),
                        );
                      }}
                    />
                  </MfgField>
                </div>
                {line.damageQty > 0 ? (
                  <MfgField label="Damage note">
                    <MfgInput
                      value={line.damageNote}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((r) =>
                            r.variantId === line.variantId ? { ...r, damageNote: e.target.value } : r,
                          ),
                        )
                      }
                    />
                  </MfgField>
                ) : null}
              </div>
            ))
          )}
        </div>

        <div className="border-t border-stone-100 px-4 py-3 flex gap-2 justify-end">
          <MfgBtn variant="ghost" onClick={onClose}>Cancel</MfgBtn>
          <MfgBtn
            disabled={!canReceive || saveM.isPending}
            onClick={() => saveM.mutate()}
          >
            {saveM.isPending ? 'Saving…' : 'Confirm inward'}
          </MfgBtn>
        </div>
      </div>
    </div>
  );
}
