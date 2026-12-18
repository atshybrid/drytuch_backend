'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { MobileForm } from '@/components/mobile/forms/MobileForm';
import { MobileFormActions } from '@/components/mobile/forms/MobileFormActions';
import { MobileFormBottomBar } from '@/components/mobile/forms/MobileFormBottomBar';
import { MobileFormField } from '@/components/mobile/forms/MobileFormField';
import { MobileFormSection } from '@/components/mobile/forms/MobileFormSection';
import { MobileFormStepper } from '@/components/mobile/forms/MobileFormStepper';
import { formInputClass } from '@/lib/forms/input-classes';
import { useUnsavedChangesGuard } from '@/lib/forms/use-unsaved-changes-guard';
import { mfgCan } from '@/lib/mfg-permissions';
import { formatInr } from '@/lib/utils';
import { HONEY_MOBILE_STEPS, PACK_MOBILE_STEPS, type HoneyCanDraft, type PackReceiveLine } from './receiving.types';
import {
  buildHoneyCanDrafts,
  calcNet,
  canAutoNet,
  computeReceivedByVariant,
  effectiveNetKg,
  isHoneyPo,
} from './receiving.utils';
import { validateHoneyCans, validatePackLines, validateReceiveDate } from './receiving-form-schema';
import { useCreateHoneyGrn } from './queries/use-create-honey-grn';
import { useCreatePackGrn } from './queries/use-create-pack-grn';
import { usePostGrn } from './queries/use-post-grn';
import { usePurchaseOrderForReceiving } from './queries/use-receiving-pos';

const M = '/m/manufacturing/receiving';

export function ReceivingMobileFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const poId = searchParams.get('po') ?? '';
  const { po, grns, isLoading } = usePurchaseOrderForReceiving(poId);
  const honey = isHoneyPo(po);
  const steps = honey ? HONEY_MOBILE_STEPS : PACK_MOBILE_STEPS;

  const [step, setStep] = useState(poId ? 1 : 0);
  const [stepError, setStepError] = useState<string | null>(null);
  const [receivedDate, setReceivedDate] = useState(new Date().toISOString().slice(0, 10));
  const [honeyCans, setHoneyCans] = useState<HoneyCanDraft[]>([]);
  const [packLines, setPackLines] = useState<PackReceiveLine[]>([]);
  const [currentCanIdx, setCurrentCanIdx] = useState(0);
  const [isDirty, setIsDirty] = useState(false);
  const [createdGrnId, setCreatedGrnId] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const createHoney = useCreateHoneyGrn();
  const createPack = useCreatePackGrn();
  const postGrn = usePostGrn();

  useUnsavedChangesGuard(isDirty);

  const expectedCanCount = useMemo(() => {
    if (!po?.lines?.length || !honey) return 0;
    return po.lines.reduce((sum, l) => {
      const est = l.estKgPerCan ?? 25;
      return sum + (l.cansOrdered ?? Math.max(1, Math.round(l.quantityOrdered / est)));
    }, 0);
  }, [po, honey]);

  const barcodePreviewQ = useQuery({
    queryKey: ['mfg-barcode-preview', expectedCanCount],
    queryFn: () => manufacturingApi.previewHoneyBarcodes(expectedCanCount || 1),
    enabled: honey && expectedCanCount > 0,
  });

  useEffect(() => {
    if (!po?.lines?.length) return;
    const received = computeReceivedByVariant(po.id, grns);
    if (honey) {
      setHoneyCans(buildHoneyCanDrafts(po.lines, (barcodePreviewQ.data?.barcodes ?? []) as string[]));
      return;
    }
    setPackLines(
      po.lines.map((l) => {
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
  }, [po, honey, grns, barcodePreviewQ.data]);

  const currentCan = honeyCans[currentCanIdx] ?? null;

  const updateHoneyCan = (key: string, patch: Partial<HoneyCanDraft>) => {
    setIsDirty(true);
    setHoneyCans((prev) =>
      prev.map((c) => {
        if (c.key !== key) return c;
        const row = { ...c, ...patch };
        if (patch.grossWeightKg !== undefined || patch.tareWeightKg !== undefined) {
          row.netWeightKg = calcNet(row.grossWeightKg, row.tareWeightKg);
        }
        row.weighed = effectiveNetKg(row) > 0;
        return row;
      }),
    );
  };

  const updatePackLine = (idx: number, receiveNow: string) => {
    setIsDirty(true);
    setPackLines((prev) =>
      prev.map((l, i) => (i === idx ? { ...l, receiveNow, acceptedQty: receiveNow } : l)),
    );
  };

  const goNext = () => {
    setStepError(null);
    if (step === 0 && !po) {
      setStepError('Select a purchase order from the list');
      return;
    }
    if (honey && step === 2) {
      const err = validateHoneyCans(honeyCans);
      if (err) { setStepError(err); return; }
    }
    if (!honey && step === 2) {
      const err = validatePackLines(packLines);
      if (err) { setStepError(err); return; }
    }
    setStep((s) => Math.min(s + 1, steps.length - 1));
  };

  const submit = async () => {
    setStepError(null);
    if (!po) return;
    const dateErr = validateReceiveDate(receivedDate);
    if (dateErr) { setStepError(dateErr); return; }

    if (honey) {
      if (!mfgCan('manufacture.grn') && !mfgCan('manufacture.po')) {
        setStepError('Permission denied');
        return;
      }
      const err = validateHoneyCans(honeyCans);
      if (err) { setStepError(err); return; }
      await createHoney.mutateAsync({ po, receivedDate, cans: honeyCans });
      setIsDirty(false);
      setDone(true);
      return;
    }

    if (!mfgCan('manufacture.manage')) {
      setStepError('Permission denied for packaging GRN');
      return;
    }
    const err = validatePackLines(packLines);
    if (err) { setStepError(err); return; }
    const res = await createPack.mutateAsync({ po, receivedDate, lines: packLines });
    const id = (res as { grn?: { id: string } })?.grn?.id;
    if (id) setCreatedGrnId(id);
    setIsDirty(false);
    setStep(steps.length - 1);
  };

  const handlePost = async () => {
    if (!createdGrnId) return;
    await postGrn.mutateAsync(createdGrnId);
    setDone(true);
  };

  if (isLoading) {
    return <p className="text-sm text-stone-500">Loading PO…</p>;
  }

  if (!po && poId) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        PO not found or not eligible for receiving.
        <Link href={M} className="mt-2 block font-semibold text-emerald-800">Back to list</Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
        <h2 className="text-lg font-bold text-emerald-900">GRN saved</h2>
        <p className="text-sm text-emerald-800">
          Material is in quarantine. Stock increases after QC pass — not at GRN save.
        </p>
        <Link href="/manufacturing/quality" className="flex min-h-11 items-center justify-center rounded-xl bg-emerald-800 text-sm font-bold text-white">
          Go to QC
        </Link>
        <Link href={M} className="block text-center text-sm font-semibold text-stone-700">Back to receiving list</Link>
      </div>
    );
  }

  const isLast = step === steps.length - 1;

  return (
    <div className="pb-28">
      <MobileFormStepper steps={steps.map((s) => ({ id: s.id, label: s.label }))} current={step} />

      <MobileForm onSubmit={() => (isLast ? submit() : goNext())} className="mt-4 space-y-6">
        {stepError ? (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{stepError}</p>
        ) : null}

        {step === 0 && !poId ? (
          <MobileFormSection title="Select PO">
            <p className="text-sm text-stone-600">Go back to the receiving list and tap a PO to start.</p>
            <Link href={M} className="flex min-h-11 items-center justify-center rounded-xl border border-stone-200 text-sm font-semibold">Browse POs</Link>
          </MobileFormSection>
        ) : null}

        {(step === 0 && po) || step === 1 ? (
          <MobileFormSection title="PO review">
            {po ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-2 text-sm">
                <p><span className="text-stone-500">PO:</span> <strong>{po.poNo}</strong></p>
                <p><span className="text-stone-500">Supplier:</span> {po.supplierName ?? '—'}</p>
                <p><span className="text-stone-500">Type:</span> {honey ? 'Honey' : 'Packaging'}</p>
                <MobileFormField label="GRN date" id="receivedDate">
                  <input id="receivedDate" type="date" className={formInputClass()} value={receivedDate}
                    onChange={(e) => { setIsDirty(true); setReceivedDate(e.target.value); }} />
                </MobileFormField>
              </div>
            ) : null}
          </MobileFormSection>
        ) : null}

        {step === 2 && honey && currentCan ? (
          <MobileFormSection title={`Weigh can ${currentCanIdx + 1} of ${honeyCans.length}`}>
            <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
              <p className="font-semibold">{currentCan.productName}</p>
              <p className="text-xs text-stone-500">Expected {currentCan.poEstKg} kg/can</p>
              <MobileFormField label="Gross kg" id="gross">
                <input className={formInputClass()} type="number" step="0.01" value={currentCan.grossWeightKg}
                  onChange={(e) => updateHoneyCan(currentCan.key, { grossWeightKg: e.target.value })} />
              </MobileFormField>
              <MobileFormField label="Tare kg" id="tare">
                <input className={formInputClass()} type="number" step="0.01" value={currentCan.tareWeightKg}
                  onChange={(e) => updateHoneyCan(currentCan.key, { tareWeightKg: e.target.value })} />
              </MobileFormField>
              <MobileFormField label="Net kg" id="net">
                <input
                  className={formInputClass(canAutoNet(currentCan.grossWeightKg, currentCan.tareWeightKg))}
                  type="number"
                  readOnly={canAutoNet(currentCan.grossWeightKg, currentCan.tareWeightKg)}
                  value={canAutoNet(currentCan.grossWeightKg, currentCan.tareWeightKg) ? calcNet(currentCan.grossWeightKg, currentCan.tareWeightKg) : currentCan.netWeightKg}
                  onChange={(e) => updateHoneyCan(currentCan.key, { netWeightKg: e.target.value })}
                />
              </MobileFormField>
              <MobileFormField label="Rate/kg" id="rate">
                <input className={formInputClass()} type="number" value={currentCan.ratePerKg}
                  onChange={(e) => updateHoneyCan(currentCan.key, { ratePerKg: e.target.value })} />
              </MobileFormField>
              {effectiveNetKg(currentCan) > 0 ? (
                <p className="text-sm font-semibold text-emerald-900">
                  {formatInr(effectiveNetKg(currentCan) * Number(currentCan.ratePerKg))}
                </p>
              ) : null}
              <div className="flex gap-2">
                <button type="button" disabled={currentCanIdx === 0} onClick={() => setCurrentCanIdx((i) => i - 1)}
                  className="min-h-11 flex-1 rounded-xl border border-stone-200 text-sm font-semibold">Prev</button>
                <button type="button" disabled={currentCanIdx >= honeyCans.length - 1} onClick={() => setCurrentCanIdx((i) => i + 1)}
                  className="min-h-11 flex-1 rounded-xl border border-stone-200 text-sm font-semibold">Next</button>
              </div>
            </div>
          </MobileFormSection>
        ) : null}

        {step === 2 && !honey ? (
          <MobileFormSection title="Receive items">
            <div className="space-y-3">
              {packLines.map((line, idx) => {
                const remaining = Math.max(0, line.orderedQty - line.previouslyReceived);
                return (
                  <div key={line.tenantProductVariantId} className="rounded-2xl border border-stone-200 bg-white p-4">
                    <p className="font-semibold">{line.productName}</p>
                    <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
                      <div><dt className="text-stone-500">Ordered</dt><dd className="font-medium">{line.orderedQty}</dd></div>
                      <div><dt className="text-stone-500">Received</dt><dd className="font-medium">{line.previouslyReceived}</dd></div>
                      <div><dt className="text-stone-500">Remaining</dt><dd className="font-semibold text-amber-800">{remaining}</dd></div>
                      <div><dt className="text-stone-500">Rate</dt><dd>{formatInr(Number(line.rate))}</dd></div>
                    </dl>
                    <MobileFormField label="Receive now" id={`recv-${idx}`}>
                      <input className={formInputClass()} type="number" min="0" value={line.receiveNow}
                        onChange={(e) => updatePackLine(idx, e.target.value)} />
                    </MobileFormField>
                  </div>
                );
              })}
            </div>
          </MobileFormSection>
        ) : null}

        {step === 3 && honey ? (
          <MobileFormSection title="Review & submit">
            <div className="rounded-2xl border border-stone-200 bg-white p-4 text-sm space-y-1">
              <p>{honeyCans.length} cans · {honeyCans.reduce((s, c) => s + effectiveNetKg(c), 0).toFixed(2)} kg net</p>
              <p className="font-bold text-emerald-900">
                {formatInr(honeyCans.reduce((s, c) => s + effectiveNetKg(c) * Number(c.ratePerKg), 0))}
              </p>
              <p className="text-xs text-stone-500">Quarantine until QC. Stock posts on QC pass.</p>
            </div>
          </MobileFormSection>
        ) : null}

        {step === 3 && !honey ? (
          <MobileFormSection title="Review">
            <div className="rounded-2xl border border-stone-200 bg-white p-4 text-sm">
              {packLines.filter((l) => Number(l.receiveNow) > 0).map((l) => (
                <p key={l.tenantProductVariantId}>{l.productName}: {l.receiveNow} @ {formatInr(Number(l.rate))}</p>
              ))}
            </div>
          </MobileFormSection>
        ) : null}

        {step === 4 && !honey && createdGrnId ? (
          <MobileFormSection title="Post quarantine">
            <p className="text-sm text-stone-600">GRN saved as DRAFT. Post to create quarantine lots.</p>
            <button type="button" onClick={handlePost} disabled={postGrn.isPending}
              className="min-h-11 w-full rounded-xl bg-emerald-800 text-sm font-bold text-white">
              {postGrn.isPending ? 'Posting…' : 'Post to quarantine'}
            </button>
          </MobileFormSection>
        ) : null}

        <MobileFormBottomBar>
          <div className="grid grid-cols-2 gap-2">
            {step > (poId ? 1 : 0) ? (
              <button type="button" onClick={() => setStep((s) => s - 1)} className="min-h-11 rounded-xl border border-stone-200 text-sm font-semibold">Back</button>
            ) : <div />}
            {isLast && !createdGrnId ? (
              <MobileFormActions submitLabel="Save GRN" isSubmitting={createHoney.isPending || createPack.isPending} />
            ) : isLast && createdGrnId && !honey ? (
              <button type="button" onClick={handlePost} className="min-h-11 rounded-xl bg-emerald-800 text-sm font-bold text-white">Post</button>
            ) : (
              <button type="submit" className="min-h-11 rounded-xl bg-emerald-800 text-sm font-semibold text-white">Next</button>
            )}
          </div>
        </MobileFormBottomBar>
      </MobileForm>
    </div>
  );
}
