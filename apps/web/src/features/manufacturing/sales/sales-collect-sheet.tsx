'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { MobileBottomSheet } from '@/components/mobile/MobileBottomSheet';
import { MfgField, MfgInput, MfgSelect } from '@/components/manufacturing/manufacturing-ui';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { mfgCanApprovePayments } from '@/lib/mfg-permissions';
import { formatInr } from '@/lib/utils';
import { UpiPaymentProofThumb } from '@/components/manufacturing/retail-upi-payment-ui';
import type { SettlementPreview, SupplyBill } from './sales-bill-utils';

type CollectForm = {
  payTargets: SupplyBill[];
  payAmount: string;
  payMode: string;
  payRef: string;
  payNotes: string;
  proofUrl: string;
  proofName: string;
  uploading: boolean;
};

const emptyCollectForm = (): CollectForm => ({
  payTargets: [],
  payAmount: '',
  payMode: 'CASH',
  payRef: '',
  payNotes: '',
  proofUrl: '',
  proofName: '',
  uploading: false,
});

export function useSalesCollect() {
  const qc = useQueryClient();
  const canApprove = mfgCanApprovePayments();
  const [form, setForm] = useState<CollectForm>(emptyCollectForm);

  const patch = (p: Partial<CollectForm>) => setForm((f) => ({ ...f, ...p }));

  const reset = () => setForm(emptyCollectForm());

  const openForBills = async (bills: SupplyBill[]) => {
    if (!bills.length) return;
    const first = bills[0];
    let totalDue = bills.reduce((s, b) => s + b.balanceDue, 0);
    if (bills.length === 1) {
      try {
        const preview = (await manufacturingApi.settlementPreview(first.id)) as SettlementPreview;
        if (preview.mode === 'discount' && preview.netCollect != null && preview.netCollect < first.balanceDue) {
          totalDue = preview.netCollect;
        } else if (preview.mode === 'interest' && preview.totalDue != null) {
          totalDue = preview.totalDue;
        }
      } catch {
        /* use full balance */
      }
    }
    patch({
      payTargets: bills,
      payAmount: String(totalDue),
      payMode:
        first.paymentMode === 'CREDIT'
          ? 'BANK'
          : first.paymentMode === 'CASH'
            ? 'CASH'
            : first.paymentMode || 'CASH',
      payRef: '',
      payNotes: '',
      proofUrl: '',
      proofName: '',
    });
  };

  const collectPay = useMutation({
    mutationFn: async () => {
      const { payTargets, payAmount, payMode, payRef, payNotes, proofUrl, proofName } = form;
      const isBulkPay = payTargets.length > 1;
      const payload = {
        paymentMode: payMode,
        transactionRef: payRef.trim() || undefined,
        documentUrl: proofUrl || undefined,
        documentName: proofName || undefined,
        notes: payNotes.trim() || 'Collection against supply bill',
      };

      if (isBulkPay) {
        for (const b of payTargets) {
          let amount = b.balanceDue;
          try {
            const preview = (await manufacturingApi.settlementPreview(b.id)) as SettlementPreview;
            if (preview.mode === 'discount' && preview.netCollect != null && preview.netCollect < b.balanceDue) {
              amount = preview.netCollect;
            } else if (preview.mode === 'interest' && preview.totalDue != null) {
              amount = preview.totalDue;
            }
          } catch {
            /* full balance */
          }
          await manufacturingApi.recordBillPayment(b.id, {
            ...payload,
            amount,
            notes: `${payload.notes} · ${b.billNo}`,
          });
        }
        return { bulk: true, count: payTargets.length };
      }

      return manufacturingApi.recordBillPayment(payTargets[0]!.id, {
        ...payload,
        amount: Number(payAmount),
      });
    },
    onSuccess: (data) => {
      const bulk = (data as { bulk?: boolean }).bulk;
      const pendingApproval = (data as { pendingApproval?: boolean }).pendingApproval;
      if (bulk) {
        toast.success(`Collected ${form.payTargets.length} invoice(s)`);
      } else if (pendingApproval) {
        toast.success('Submitted for accounts approval', { duration: 6000 });
      } else {
        toast.success('Payment recorded');
      }
      reset();
      qc.invalidateQueries({ queryKey: ['mfg-sales-dash'] });
      qc.invalidateQueries({ queryKey: ['mfg-supply-bills'] });
      qc.invalidateQueries({ queryKey: ['mfg-pending-payments'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Payment failed'),
  });

  const onProofPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    patch({ uploading: true });
    try {
      const { url, fileName } = await manufacturingApi.uploadPaymentProof(file);
      patch({ proofUrl: url, proofName: fileName });
      toast.success('Proof uploaded');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Upload failed');
    } finally {
      patch({ uploading: false });
      e.target.value = '';
    }
  };

  return {
    form,
    patch,
    reset,
    openForBills,
    collectPay,
    onProofPick,
    canApprove,
    isOpen: form.payTargets.length > 0,
  };
}

export function SalesCollectSheet({
  form,
  onChange,
  onClose,
  onSubmit,
  submitting,
  onProofPick,
}: {
  form: CollectForm;
  onChange: (patch: Partial<CollectForm>) => void;
  onClose: () => void;
  onSubmit: () => void;
  submitting: boolean;
  onProofPick: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  const canApprove = mfgCanApprovePayments();
  const payTargets = form.payTargets;
  const payBill = payTargets[0] ?? null;
  const isBulkPay = payTargets.length > 1;

  const settlementQ = useQuery({
    queryKey: ['mfg-settlement-preview', payBill?.id],
    queryFn: () => manufacturingApi.settlementPreview(payBill!.id) as Promise<SettlementPreview>,
    enabled: Boolean(payBill && !isBulkPay),
  });
  const settlement = settlementQ.data;
  const hasCashDiscount =
    settlement?.mode === 'discount' &&
    settlement.netCollect != null &&
    settlement.netCollect < (payBill?.balanceDue ?? 0);
  const hasLateInterest =
    settlement?.mode === 'interest' &&
    (settlement.interestAmount ?? 0) > 0 &&
    settlement.totalDue != null;

  const payBalance = isBulkPay
    ? payTargets.reduce((s, b) => s + b.balanceDue, 0)
    : payBill?.balanceDue ?? 0;
  const payAmtNum = Number(form.payAmount) || 0;
  const refRequired = form.payMode === 'UPI' || form.payMode === 'BANK';
  const canSubmitPay =
    payTargets.length > 0 &&
    (isBulkPay || (form.payAmount && payAmtNum > 0 && payAmtNum <= payBalance)) &&
    (!refRequired || form.payRef.trim().length >= 4);
  const afterPay = Math.max(0, payBalance - payAmtNum);
  const netCollectAmount = hasCashDiscount
    ? settlement!.netCollect!
    : hasLateInterest
      ? settlement!.totalDue!
      : payBalance;
  const isFullSettlement =
    !isBulkPay &&
    payAmtNum > 0 &&
    (Math.abs(payAmtNum - netCollectAmount) <= 0.02 || payAmtNum >= payBalance - 0.009);
  const isPartialPayment =
    !isBulkPay && payAmtNum > 0 && payAmtNum < netCollectAmount - 0.02 && payAmtNum < payBalance - 0.009;

  const submitLabel = useMemo(() => {
    if (isBulkPay) return `Collect ${payTargets.length} invoices`;
    if (isFullSettlement) return canApprove ? 'Post full settlement' : 'Submit full payment';
    if (isPartialPayment) return canApprove ? `Post partial · ${formatInr(afterPay)} left` : 'Submit partial payment';
    return canApprove ? 'Post payment' : 'Submit for approval';
  }, [isBulkPay, isFullSettlement, isPartialPayment, canApprove, payTargets.length, afterPay]);

  return (
    <MobileBottomSheet
      open={payTargets.length > 0}
      onClose={onClose}
      title={
        isBulkPay
          ? `Collect ${payTargets.length} invoices`
          : canApprove
            ? 'Record payment'
            : 'Submit payment'
      }
      footer={
        <button
          type="button"
          className="flex w-full min-h-11 items-center justify-center rounded-xl bg-emerald-800 text-sm font-bold text-white disabled:opacity-50"
          disabled={!canSubmitPay || form.uploading || submitting}
          onClick={onSubmit}
        >
          {submitting ? 'Processing…' : submitLabel}
        </button>
      }
    >
      <div className="space-y-3 pb-2">
        {payBill ? (
          <p className="text-sm text-stone-600">
            {isBulkPay
              ? `${payBill.customerName ?? 'Customer'} — ${formatInr(payBalance)} total`
              : `${payBill.billNo} · ${formatInr(payBill.balanceDue)} due`}
          </p>
        ) : null}

        {isBulkPay ? (
          <div className="rounded-xl border border-stone-200 divide-y divide-stone-100 text-xs max-h-36 overflow-y-auto">
            {payTargets.map((b) => (
              <div key={b.id} className="flex justify-between gap-2 px-3 py-2">
                <span className="font-mono font-semibold text-emerald-900">{b.billNo}</span>
                <span className="tabular-nums font-medium">{formatInr(b.balanceDue)}</span>
              </div>
            ))}
          </div>
        ) : null}

        {payBill && !isBulkPay ? (
          <div className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-3 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-stone-500">Balance due</span>
              <span className="font-bold tabular-nums text-emerald-900">{formatInr(payBill.balanceDue)}</span>
            </div>
            {hasCashDiscount ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 space-y-1">
                <p className="font-semibold text-amber-950">
                  Early payment {settlement?.discountPercent}% · {settlement?.slabName}
                </p>
                <div className="flex justify-between font-semibold text-amber-950 pt-1 border-t border-amber-200/80">
                  <span>Net collect</span>
                  <span className="tabular-nums">{formatInr(settlement?.netCollect ?? 0)}</span>
                </div>
              </div>
            ) : null}
            {hasLateInterest ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 space-y-1">
                <p className="font-semibold text-red-950">Late payment interest</p>
                <div className="flex justify-between font-semibold text-red-950 pt-1 border-t border-red-200/80">
                  <span>Total collect</span>
                  <span className="tabular-nums">{formatInr(settlement?.totalDue ?? 0)}</span>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        <MfgField label={isBulkPay ? 'Total (₹)' : 'Amount (₹)'}>
          <MfgInput
            type="number"
            min={0}
            max={payBalance}
            step="0.01"
            value={isBulkPay ? String(payBalance) : form.payAmount}
            onChange={(e) => onChange({ payAmount: e.target.value })}
            disabled={isBulkPay}
            className="text-base font-semibold tabular-nums"
          />
        </MfgField>

        {!isBulkPay ? (
          <div className="flex flex-wrap gap-1.5">
            {(hasCashDiscount || hasLateInterest) ? (
              <button
                type="button"
                onClick={() => onChange({ payAmount: String(netCollectAmount) })}
                className="rounded-lg border border-amber-200 px-2.5 py-1.5 text-xs font-medium text-amber-900"
              >
                {hasLateInterest ? `With interest ${formatInr(netCollectAmount)}` : `With discount ${formatInr(netCollectAmount)}`}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => onChange({ payAmount: String(payBalance) })}
              className="rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-600"
            >
              Full {formatInr(payBalance)}
            </button>
          </div>
        ) : null}

        <MfgField label="Payment mode">
          <MfgSelect value={form.payMode} onChange={(e) => onChange({ payMode: e.target.value })}>
            <option value="CASH">Cash</option>
            <option value="UPI">UPI</option>
            <option value="BANK">Bank / NEFT</option>
          </MfgSelect>
        </MfgField>

        <MfgField label={refRequired ? 'UTR / reference (required)' : 'Reference (optional)'}>
          <MfgInput
            value={form.payRef}
            onChange={(e) => onChange({ payRef: e.target.value })}
            placeholder={refRequired ? 'e.g. 412345678901' : 'Cheque no.'}
          />
        </MfgField>

        <MfgField label="Proof (manual UPI)">
          {form.payMode === 'UPI' ? (
            <p className="text-2xs text-stone-500 mb-2">
              Attach screenshot for manual UPI — saved as <strong>Manual · photo attached</strong> in the approval queue.
            </p>
          ) : null}
          {form.proofUrl ? (
            <div className="space-y-2">
              <UpiPaymentProofThumb
                documentUrl={form.proofUrl}
                documentName={form.proofName}
              />
              <button
                type="button"
                className="text-xs text-red-600 underline"
                onClick={() => onChange({ proofUrl: '', proofName: '' })}
              >
                Remove proof
              </button>
            </div>
          ) : (
            <label className="inline-flex cursor-pointer items-center rounded-xl border border-stone-200 px-3 py-2 text-sm">
              {form.uploading ? 'Uploading…' : 'Upload screenshot / PDF'}
              <input type="file" accept=".pdf,image/*" className="hidden" onChange={onProofPick} disabled={form.uploading} />
            </label>
          )}
        </MfgField>

        <MfgField label="Notes">
          <MfgInput
            value={form.payNotes}
            onChange={(e) => onChange({ payNotes: e.target.value })}
            placeholder="Collection remarks"
          />
        </MfgField>
      </div>
    </MobileBottomSheet>
  );
}
