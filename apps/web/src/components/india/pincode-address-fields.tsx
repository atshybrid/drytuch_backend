'use client';

import { useCallback, useState, type InputHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { lookupPincodeDirect, lookupPincodeMfg } from '@/lib/india/pincode';
import { stateNameToCode } from '@/lib/india/states';
import { MfgInput } from '@/components/manufacturing/manufacturing-ui';
import { cn } from '@/lib/utils';

export type PincodeAddressValue = {
  pincode: string;
  city: string;
  district: string;
  state: string;
  stateCode: string;
};

type Props = {
  value: PincodeAddressValue;
  onChange: (next: PincodeAddressValue) => void;
  /** manufacturing = API with auth; direct = postalpincode.in */
  mode?: 'manufacturing' | 'direct';
  inputClass?: string;
  labelClass?: string;
  disabled?: boolean;
  showStateCode?: boolean;
};

const defaultDirectInput =
  'mt-1 w-full min-h-10 rounded-xl border border-stone-200 bg-white px-3 text-sm shadow-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20';

function AddressInput({
  mode,
  inputClass,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { mode: 'manufacturing' | 'direct'; inputClass?: string }) {
  if (mode === 'manufacturing') {
    return <MfgInput className={className} {...props} />;
  }
  return <input className={cn(inputClass ?? defaultDirectInput, className)} {...props} />;
}

export function PincodeAddressFields({
  value,
  onChange,
  mode = 'manufacturing',
  inputClass,
  labelClass = 'text-sm font-medium text-stone-700',
  disabled,
  showStateCode = true,
}: Props) {
  const [loading, setLoading] = useState(false);

  const set = useCallback(
    (patch: Partial<PincodeAddressValue>) => onChange({ ...value, ...patch }),
    [onChange, value],
  );

  const lookup = useCallback(
    async (pin: string) => {
      const digits = pin.replace(/\D/g, '');
      if (digits.length !== 6) return;
      setLoading(true);
      try {
        const result =
          mode === 'manufacturing'
            ? await lookupPincodeMfg(digits)
            : await lookupPincodeDirect(digits);
        if (!result) {
          toast.error('Pincode not found');
          return;
        }
        const stateCode = result.stateCode ?? stateNameToCode(result.state) ?? value.stateCode;
        set({
          pincode: result.pincode,
          city: result.city || value.city,
          district: result.district || value.district,
          state: result.state || value.state,
          stateCode: stateCode ?? '',
        });
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Pincode lookup failed');
      } finally {
        setLoading(false);
      }
    },
    [mode, set, value.city, value.district, value.state, value.stateCode],
  );

  const labelWrap = 'block min-w-0 w-full space-y-1.5';

  return (
    <div className="w-full min-w-0 space-y-4">
      <label className={labelWrap}>
        <span className={labelClass}>Pincode *</span>
        <div className="relative">
          <AddressInput
            mode={mode}
            inputClass={inputClass}
            value={value.pincode}
            disabled={disabled || loading}
            inputMode="numeric"
            maxLength={6}
            placeholder="500081"
            onChange={(e) => {
              const pin = e.target.value.replace(/\D/g, '').slice(0, 6);
              set({ pincode: pin });
              if (pin.length === 6) lookup(pin);
            }}
            onBlur={() => {
              if (value.pincode.length === 6) lookup(value.pincode);
            }}
          />
          {loading ? (
            <Loader2
              size={16}
              className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-stone-400"
            />
          ) : null}
        </div>
        <span className="text-xs text-stone-500">Auto-fills city, district &amp; state from India Post</span>
      </label>

      <div className="grid w-full min-w-0 grid-cols-1 gap-3 sm:grid-cols-2" data-mfg-form-grid>
        <label className={labelWrap}>
          <span className={labelClass}>District</span>
          <AddressInput
            mode={mode}
            inputClass={inputClass}
            value={value.district}
            disabled={disabled}
            onChange={(e) => set({ district: e.target.value })}
          />
        </label>
        <label className={labelWrap}>
          <span className={labelClass}>City / Town</span>
          <AddressInput
            mode={mode}
            inputClass={inputClass}
            value={value.city}
            disabled={disabled}
            onChange={(e) => set({ city: e.target.value })}
          />
        </label>
      </div>

      <div
        className={cn(
          'grid w-full min-w-0 gap-3',
          showStateCode ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1',
        )}
        data-mfg-form-grid
      >
        <label className={labelWrap}>
          <span className={labelClass}>State</span>
          <AddressInput
            mode={mode}
            inputClass={inputClass}
            className="bg-stone-50"
            value={value.state}
            readOnly
            tabIndex={-1}
          />
        </label>
        {showStateCode ? (
          <label className={labelWrap}>
            <span className={labelClass}>State code</span>
            <AddressInput
              mode={mode}
              inputClass={inputClass}
              className="bg-stone-50 font-mono"
              value={value.stateCode}
              readOnly
              tabIndex={-1}
            />
          </label>
        ) : null}
      </div>
    </div>
  );
}
