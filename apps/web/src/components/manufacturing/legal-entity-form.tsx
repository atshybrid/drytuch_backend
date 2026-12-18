'use client';

import { useMutation } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { toast } from 'sonner';
import { stateCodeFromGstin } from '@/lib/india/states';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { MfgBtn, MfgInput } from '@/components/manufacturing/manufacturing-ui';
import { PincodeAddressFields, type PincodeAddressValue } from '@/components/india/pincode-address-fields';

export type LegalEntityFormValue = {
  businessType: 'registered' | 'unregistered';
  legalName: string;
  gstin: string;
  pan: string;
  address: string;
  pincode: string;
  city: string;
  district: string;
  state: string;
  stateCode: string;
  isPrimary: boolean;
};

export const emptyLegalEntityForm = (): LegalEntityFormValue => ({
  businessType: 'registered',
  legalName: '',
  gstin: '',
  pan: '',
  address: '',
  pincode: '',
  city: '',
  district: '',
  state: '',
  stateCode: '',
  isPrimary: false,
});

type Props = {
  value: LegalEntityFormValue;
  onChange: (next: LegalEntityFormValue) => void;
  onSave: () => void;
  saving?: boolean;
  saveLabel?: string;
};

export function LegalEntityForm({ value, onChange, onSave, saving, saveLabel = 'Save' }: Props) {
  const set = (patch: Partial<LegalEntityFormValue>) => onChange({ ...value, ...patch });

  const gstLookup = useMutation({
    mutationFn: () => manufacturingApi.lookupPartnerGstin(value.gstin.trim()),
    onSuccess: (data) => {
      const d = data as {
        legalName?: string;
        address?: { line1?: string; city?: string; state?: string; district?: string; pincode?: string };
      };
      const gstin = value.gstin.trim().toUpperCase();
      set({
        legalName: d.legalName || value.legalName,
        address: d.address?.line1 || value.address,
        city: d.address?.city || value.city,
        district: d.address?.district || value.district,
        state: d.address?.state || value.state,
        pincode: d.address?.pincode || value.pincode,
        stateCode: stateCodeFromGstin(gstin) ?? value.stateCode,
        gstin,
      });
      toast.success('GSTIN verified — details filled');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'GSTIN lookup failed'),
  });

  const addressValue: PincodeAddressValue = {
    pincode: value.pincode,
    city: value.city,
    district: value.district,
    state: value.state,
    stateCode: value.stateCode,
  };

  const isRegistered = value.businessType === 'registered';
  const canSave =
    value.legalName.trim().length > 0 &&
    value.pincode.length === 6 &&
    (!isRegistered || /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(value.gstin.trim()));

  const saveBlockReason = !canSave
    ? !value.legalName.trim()
      ? 'Enter legal name'
      : value.pincode.length !== 6
        ? 'Enter a valid 6-digit pincode'
        : isRegistered && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(value.gstin.trim())
          ? 'Enter a valid 15-character GSTIN (Verify is optional)'
          : null
    : null;

  return (
    <div className="w-full min-w-0 space-y-4">
      <div>
        <p className="text-sm font-medium text-stone-800 mb-2">Business type</p>
        <div className="grid w-full min-w-0 grid-cols-1 gap-2 sm:grid-cols-2" data-mfg-form-grid>
          {(
            [
              { id: 'registered' as const, label: 'GST registered', hint: 'GSTIN required' },
              { id: 'unregistered' as const, label: 'Unregistered', hint: 'No GSTIN' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() =>
                set({
                  businessType: opt.id,
                  ...(opt.id === 'unregistered' ? { gstin: '', pan: '' } : {}),
                })
              }
              className={`rounded-xl border px-3 py-2.5 text-left text-sm transition ${
                value.businessType === opt.id
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                  : 'border-stone-200 hover:bg-stone-50'
              }`}
            >
              <span className="font-semibold block">{opt.label}</span>
              <span className="text-2xs text-stone-500">{opt.hint}</span>
            </button>
          ))}
        </div>
      </div>

      <label className="block text-sm">
        <span className="text-stone-600">Legal name *</span>
        <MfgInput
          className="mt-1"
          value={value.legalName}
          onChange={(e) => set({ legalName: e.target.value })}
        />
      </label>

      {isRegistered ? (
        <>
          <label className="block text-sm">
            <span className="text-stone-600">GSTIN *</span>
            <div className="flex gap-2 mt-1">
              <MfgInput
                className="font-mono flex-1"
                value={value.gstin}
                onChange={(e) => {
                  const gstin = e.target.value.toUpperCase();
                  set({
                    gstin,
                    stateCode: stateCodeFromGstin(gstin) ?? value.stateCode,
                  });
                }}
                placeholder="37AXCPM1673M1Z5"
                maxLength={15}
              />
              <MfgBtn
                type="button"
                variant="secondary"
                size="sm"
                disabled={value.gstin.trim().length < 15 || gstLookup.isPending}
                onClick={() => gstLookup.mutate()}
              >
                <Search size={14} className="mr-1" />
                Verify
              </MfgBtn>
            </div>
          </label>
          <label className="block text-sm">
            <span className="text-stone-600">PAN</span>
            <MfgInput
              className="mt-1 font-mono"
              value={value.pan}
              onChange={(e) => set({ pan: e.target.value.toUpperCase() })}
              maxLength={10}
            />
          </label>
        </>
      ) : (
        <p className="text-xs text-stone-500 rounded-lg bg-stone-50 border border-stone-100 px-3 py-2">
          Unregistered entity — supply bills without GST. Pincode is used for state &amp; district.
        </p>
      )}

      <label className="block text-sm">
        <span className="text-stone-600">Registered address</span>
        <MfgInput
          className="mt-1"
          value={value.address}
          onChange={(e) => set({ address: e.target.value })}
          placeholder="Door no, street, area"
        />
      </label>

      <PincodeAddressFields
        mode="manufacturing"
        value={addressValue}
        onChange={(addr) => set(addr)}
      />

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={value.isPrimary}
          onChange={(e) => set({ isPrimary: e.target.checked })}
        />
        Primary legal entity (default for invoices)
      </label>

      {saveBlockReason ? (
        <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          {saveBlockReason} — then Save will enable.
        </p>
      ) : null}
      <MfgBtn
        className="w-full"
        size="lg"
        onClick={onSave}
        disabled={saving || !canSave}
      >
        {saving ? 'Saving…' : saveLabel}
      </MfgBtn>
    </div>
  );
}

export function legalEntityFormToApiBody(form: LegalEntityFormValue) {
  const isGstRegistered = form.businessType === 'registered';
  return {
    legalName: form.legalName.trim(),
    isGstRegistered,
    gstin: isGstRegistered ? form.gstin.trim() : undefined,
    pan: isGstRegistered ? form.pan.trim() || undefined : undefined,
    address: form.address.trim() || undefined,
    pincode: form.pincode.trim(),
    city: form.city.trim() || undefined,
    district: form.district.trim() || undefined,
    state: form.state.trim() || undefined,
    stateCode: form.stateCode.trim() || undefined,
    isPrimary: form.isPrimary,
  };
}

export function legalEntityRowToForm(row: {
  legalName: string;
  gstin: string | null;
  pan: string | null;
  address?: string | null;
  pincode?: string | null;
  city: string | null;
  district?: string | null;
  state: string | null;
  stateCode: string | null;
  isGstRegistered?: boolean;
  isPrimary: boolean;
}): LegalEntityFormValue {
  const registered = row.isGstRegistered ?? Boolean(row.gstin);
  return {
    businessType: registered ? 'registered' : 'unregistered',
    legalName: row.legalName,
    gstin: row.gstin ?? '',
    pan: row.pan ?? '',
    address: row.address ?? '',
    pincode: row.pincode ?? '',
    city: row.city ?? '',
    district: row.district ?? '',
    state: row.state ?? '',
    stateCode: row.stateCode ?? '',
    isPrimary: row.isPrimary,
  };
}
