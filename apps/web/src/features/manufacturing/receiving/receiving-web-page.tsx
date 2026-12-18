'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { WebForm } from '@/components/web/forms/WebForm';
import { WebFormActions } from '@/components/web/forms/WebFormActions';
import { WebFormField } from '@/components/web/forms/WebFormField';
import { WebFormPage } from '@/components/web/forms/WebFormPage';
import { WebFormSection } from '@/components/web/forms/WebFormSection';
import { WebSearchSelect } from '@/components/web/forms/WebSearchSelect';
import { formInputClass } from '@/lib/forms/input-classes';
import { confirmDiscardChanges, useUnsavedChangesGuard } from '@/lib/forms/use-unsaved-changes-guard';
import { mfgCan, mfgCanHoneyReceive } from '@/lib/mfg-permissions';
import { formatInr } from '@/lib/utils';
import { GrnLineItemsEditor } from './grn-line-items-editor';
import { ReceivingSummaryPanel } from './receiving-summary-panel';
import { validateHoneyCans, validatePackLines, validateReceiveDate } from './receiving-form-schema';
import type { HoneyCanDraft, PackReceiveLine } from './receiving.types';
import {
  buildHoneyCanDrafts,
  calcNet,
  canAutoNet,
  computeReceivedByVariant,
  effectiveNetKg,
  isHoneyPo,
} from './receiving.utils';
import { useCreateHoneyGrn } from './queries/use-create-honey-grn';
import { useCreatePackGrn } from './queries/use-create-pack-grn';
import { usePostGrn } from './queries/use-post-grn';
import { usePurchaseOrderForReceiving, useReceivingPos } from './queries/use-receiving-pos';

function ReceivingWebPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const poIdParam = searchParams.get('po') ?? '';
  const canReceiveHoney = mfgCanHoneyReceive();
  const canReceivePack = mfgCan('manufacture.manage');
  const canView = canReceiveHoney || canReceivePack || mfgCan('manufacture.read');

  const { receivable, isLoading: posLoading } = useReceivingPos();
  const { po, grns } = usePurchaseOrderForReceiving(poIdParam || undefined);
  const [selectedPoId, setSelectedPoId] = useState(poIdParam);
  const [receivedDate, setReceivedDate] = useState(new Date().toISOString().slice(0, 10));
  const [honeyCans, setHoneyCans] = useState<HoneyCanDraft[]>([]);
  const [packLines, setPackLines] = useState<PackReceiveLine[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [createdGrnId, setCreatedGrnId] = useState<string | null>(null);

  const activePo = po ?? receivable.find((o) => o.id === selectedPoId) ?? null;
  const honey = isHoneyPo(activePo);

  const expectedCanCount = useMemo(() => {
    if (!activePo?.lines?.length || !honey) return 0;
    return activePo.lines.reduce((sum, l) => {
      const est = l.estKgPerCan ?? 25;
      const n = l.cansOrdered ?? Math.max(1, Math.round(l.quantityOrdered / est));
      return sum + n;
    }, 0);
  }, [activePo, honey]);

  const barcodePreviewQ = useQuery({
    queryKey: ['mfg-barcode-preview', expectedCanCount],
    queryFn: () => manufacturingApi.previewHoneyBarcodes(expectedCanCount || 1),
    enabled: honey && expectedCanCount > 0,
  });

  const createHoney = useCreateHoneyGrn();
  const createPack = useCreatePackGrn();
  const postGrn = usePostGrn();

  useUnsavedChangesGuard(isDirty);

  useEffect(() => {
    if (poIdParam) setSelectedPoId(poIdParam);
  }, [poIdParam]);

  useEffect(() => {
    if (!activePo?.lines?.length) return;
    const received = computeReceivedByVariant(activePo.id, grns);
    if (honey) {
      const barcodes = (barcodePreviewQ.data?.barcodes ?? []) as string[];
      setHoneyCans(buildHoneyCanDrafts(activePo.lines, barcodes));
      setPackLines([]);
      return;
    }
    setPackLines(
      activePo.lines.map((l) => {
        const prev = received[l.tenantProductVariantId] ?? 0;
        const remaining = Math.max(0, l.quantityOrdered - prev);
        return {
          tenantProductVariantId: l.tenantProductVariantId,
          productName: l.productName,
          orderedQty: l.quantityOrdered,
          previouslyReceived: prev,
          receiveNow: remaining > 0 ? String(remaining) : '',
          declaredQty: '',
          acceptedQty: '',
          rejectedQty: '0',
          rate: String(l.rate),
          supplierLotNo: '',
        };
      }),
    );
    setHoneyCans([]);
  }, [activePo, honey, barcodePreviewQ.data, grns]);

  const honeyTotals = useMemo(() => {
    let amount = 0;
    let kg = 0;
    for (const c of honeyCans) {
      const net = effectiveNetKg(c);
      kg += net;
      amount += net * Number(c.ratePerKg || 0);
    }
    return { amount, kg, count: honeyCans.length };
  }, [honeyCans]);

  const packTotal = useMemo(
    () =>
      packLines.reduce(
        (sum, l) => sum + Number(l.receiveNow || 0) * Number(l.rate || 0),
        0,
      ),
    [packLines],
  );

  const packActiveCount = packLines.filter((l) => Number(l.receiveNow) > 0).length;

  const updateHoneyCan = (key: string, patch: Partial<HoneyCanDraft>) => {
    setIsDirty(true);
    setHoneyCans((prev) =>
      prev.map((c) => {
        if (c.key !== key) return c;
        const row = { ...c, ...patch };
        if (patch.grossWeightKg !== undefined || patch.tareWeightKg !== undefined) {
          row.netWeightKg = calcNet(row.grossWeightKg, row.tareWeightKg);
        }
        if (patch.grossWeightKg !== undefined || patch.tareWeightKg !== undefined || patch.netWeightKg !== undefined) {
          row.weighed = effectiveNetKg(row) > 0;
        }
        return row;
      }),
    );
  };

  const handleSubmit = async () => {
    setFormError(null);
    const dateErr = validateReceiveDate(receivedDate);
    if (dateErr) {
      setFormError(dateErr);
      return;
    }
    if (!activePo) {
      setFormError('Select a purchase order');
      return;
    }

    if (honey) {
      if (!canReceiveHoney) {
        setFormError('You do not have permission to receive honey GRNs');
        return;
      }
      const err = validateHoneyCans(honeyCans);
      if (err) {
        setFormError(err);
        return;
      }
      await createHoney.mutateAsync({ po: activePo, receivedDate, cans: honeyCans });
      setIsDirty(false);
      router.push('/manufacturing/quality');
      return;
    }

    if (!canReceivePack) {
      setFormError('You do not have permission to create packaging GRNs');
      return;
    }
    const err = validatePackLines(packLines);
    if (err) {
      setFormError(err);
      return;
    }
    const res = await createPack.mutateAsync({ po: activePo, receivedDate, lines: packLines });
    const grn = (res as { grn?: { id: string } })?.grn;
    if (grn?.id) setCreatedGrnId(grn.id);
    setIsDirty(false);
  };

  const handlePost = async () => {
    if (!createdGrnId) return;
    await postGrn.mutateAsync(createdGrnId);
    setCreatedGrnId(null);
    router.push('/manufacturing/receiving');
  };

  const handleCancel = () => {
    if (!confirmDiscardChanges(isDirty)) return;
    router.push('/manufacturing/receiving');
  };

  const poOptions = receivable.map((o) => ({
    value: o.id,
    label: o.poNo,
    description: `${o.supplierName ?? 'Supplier'} · ${o.poCategory === 'HONEY_PROCUREMENT' ? 'Honey' : 'Packaging'}`,
  }));

  if (!canView) {
    return (
      <WebFormPage title="Receive GRN" subtitle="Inbound inventory">
        <p className="text-sm text-stone-600">You do not have permission to view receiving.</p>
      </WebFormPage>
    );
  }

  return (
    <WebFormPage
      eyebrow="Receiving"
      title="Receive against PO"
      subtitle="Weighment → GRN → quarantine → QC (stock posts after QC pass)"
      breadcrumb={[
        { label: 'Dashboard', href: '/manufacturing' },
        { label: 'Receiving', href: '/manufacturing/receiving' },
        { label: 'Receive' },
      ]}
    >
      <div className="grid gap-6 xl:grid-cols-[1fr_18rem]">
        <WebForm onSubmit={handleSubmit} className="space-y-5">
          {formError ? (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {formError}
            </p>
          ) : null}

          {createdGrnId ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-3">
              <p className="font-semibold text-emerald-900">Packaging GRN saved as DRAFT</p>
              <p className="text-sm text-emerald-800">Post to quarantine before QC. Inventory posts after QC pass.</p>
              <button
                type="button"
                onClick={handlePost}
                disabled={postGrn.isPending}
                className="min-h-10 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white"
              >
                {postGrn.isPending ? 'Posting…' : 'Post to quarantine'}
              </button>
            </div>
          ) : null}

          <WebFormSection title="Header" description="Purchase order and receipt date">
            <WebFormField label="Purchase order" required id="poId">
              <WebSearchSelect
                id="poId"
                value={selectedPoId}
                onChange={(v) => {
                  setIsDirty(true);
                  setSelectedPoId(v);
                  router.replace(`?po=${v}`);
                }}
                options={poOptions}
                placeholder="Select approved PO…"
                searchPlaceholder="Search PO number or supplier…"
                loading={posLoading}
              />
            </WebFormField>
            <WebFormField label="GRN date" required id="receivedDate">
              <input
                id="receivedDate"
                type="date"
                className={formInputClass()}
                value={receivedDate}
                onChange={(e) => { setIsDirty(true); setReceivedDate(e.target.value); }}
              />
            </WebFormField>
            {activePo ? (
              <p className="text-sm text-stone-600">
                Supplier: <strong>{activePo.supplierName ?? '—'}</strong>
                {' · '}
                {honey ? 'Honey (per-can weighment)' : 'Packaging (line quantities)'}
              </p>
            ) : null}
          </WebFormSection>

          {activePo && honey ? (
            <WebFormSection title="Honey cans" description="Gross / tare / net kg per can — EAN assigned on submit">
              <div className="space-y-3">
                {honeyCans.map((can, idx) => (
                  <div key={can.key} className="rounded-xl border border-stone-200 p-4">
                    <p className="font-semibold">{can.productName} <span className="text-stone-400">· can {idx + 1}</span></p>
                    <p className="text-xs text-stone-500">PO expected {can.poEstKg} kg/can @ ₹{can.poRate}/kg</p>
                    <div className="mt-3 grid gap-3 sm:grid-cols-4">
                      <label className="text-sm">
                        <span className="text-stone-600">Gross kg</span>
                        <input type="number" step="0.01" className={formInputClass()} value={can.grossWeightKg}
                          onChange={(e) => updateHoneyCan(can.key, { grossWeightKg: e.target.value })} />
                      </label>
                      <label className="text-sm">
                        <span className="text-stone-600">Tare kg</span>
                        <input type="number" step="0.01" className={formInputClass()} value={can.tareWeightKg}
                          onChange={(e) => updateHoneyCan(can.key, { tareWeightKg: e.target.value })} />
                      </label>
                      <label className="text-sm">
                        <span className="text-stone-600">Net kg</span>
                        <input
                          type="number"
                          step="0.001"
                          readOnly={canAutoNet(can.grossWeightKg, can.tareWeightKg)}
                          className={formInputClass(canAutoNet(can.grossWeightKg, can.tareWeightKg))}
                          value={canAutoNet(can.grossWeightKg, can.tareWeightKg) ? calcNet(can.grossWeightKg, can.tareWeightKg) : can.netWeightKg}
                          onChange={(e) => updateHoneyCan(can.key, { netWeightKg: e.target.value })}
                        />
                      </label>
                      <label className="text-sm">
                        <span className="text-stone-600">Rate/kg</span>
                        <input type="number" step="0.01" className={formInputClass()} value={can.ratePerKg}
                          onChange={(e) => updateHoneyCan(can.key, { ratePerKg: e.target.value })} />
                      </label>
                    </div>
                    {effectiveNetKg(can) > 0 ? (
                      <p className="mt-2 text-sm font-semibold text-emerald-900">
                        {effectiveNetKg(can)} kg · {formatInr(effectiveNetKg(can) * Number(can.ratePerKg))}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </WebFormSection>
          ) : null}

          {activePo && !honey ? (
            <WebFormSection title="Receipt items">
              <GrnLineItemsEditor
                lines={packLines}
                onChange={(lines) => { setIsDirty(true); setPackLines(lines); }}
                error={formError && formError.includes('line') ? formError : undefined}
              />
            </WebFormSection>
          ) : null}

          {!createdGrnId ? (
            <WebFormActions
              onCancel={handleCancel}
              submitLabel={createHoney.isPending || createPack.isPending ? 'Saving…' : 'Save GRN'}
              isSubmitting={createHoney.isPending || createPack.isPending}
              disabled={!activePo || (honey && !canReceiveHoney) || (!honey && !canReceivePack)}
            />
          ) : null}

        </WebForm>

        {activePo ? (
          <ReceivingSummaryPanel
            po={activePo}
            totalReceiving={honey ? honeyTotals.amount : packTotal}
            lineCount={honey ? honeyTotals.count : packActiveCount}
          />
        ) : null}
      </div>
    </WebFormPage>
  );
}

export function ReceivingWebPage() {
  return (
    <Suspense fallback={<div className="text-sm text-stone-500">Loading receiving…</div>}>
      <ReceivingWebPageInner />
    </Suspense>
  );
}
