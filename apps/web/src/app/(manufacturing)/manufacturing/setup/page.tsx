'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { MFG_LOGIN_BRAND_KEY } from '@/lib/api/config';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
} from '@/components/manufacturing/manufacturing-ui';
import { MfgSettingsAssetUpload } from '@/components/manufacturing/mfg-settings-asset-upload';
import { cn } from '@/lib/utils';
import { DEFAULT_MFG_LOGIN_BG_FADE } from '@/lib/mfg-login-background';

type Settings = {
  businessName?: string;
  legalName?: string;
  tagline?: string;
  primaryColor?: string;
  logoUrl?: string;
  invoiceStampUrl?: string;
  invoiceSignatureUrl?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  pan?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  stateCode?: string;
  defaultGstPercent?: number;
  bankName?: string;
  bankAccount?: string;
  bankIfsc?: string;
  invoicePrefix?: string;
  loginBackgroundUrl?: string;
  loginBackgroundFade?: number;
};

function loginBgFromSettings(raw: unknown): string {
  const s = raw as { branchConfig?: unknown } | undefined;
  const bc = s?.branchConfig;
  if (bc && typeof bc === 'object' && typeof (bc as Record<string, unknown>).loginBackgroundUrl === 'string') {
    return String((bc as Record<string, unknown>).loginBackgroundUrl);
  }
  return '';
}

function loginBgFadeFromSettings(raw: unknown): number {
  const s = raw as { branchConfig?: unknown } | undefined;
  const bc = s?.branchConfig;
  if (bc && typeof bc === 'object') {
    const v = (bc as Record<string, unknown>).loginBackgroundFade;
    if (typeof v === 'number' && Number.isFinite(v)) {
      return Math.min(100, Math.max(0, Math.round(v)));
    }
  }
  return DEFAULT_MFG_LOGIN_BG_FADE;
}

export default function ManufacturingSetupPage() {
  const qc = useQueryClient();
  const [moreBranding, setMoreBranding] = useState(false);
  const settingsQ = useQuery({
    queryKey: ['mfg-settings'],
    queryFn: manufacturingApi.settings,
  });

  const [form, setForm] = useState<Settings>({});

  useEffect(() => {
    const s = settingsQ.data?.settings as Settings | undefined;
    if (!s) return;
    setForm({
      businessName: s.businessName,
      legalName: s.legalName,
      tagline: s.tagline,
      primaryColor: s.primaryColor ?? '#2F6B47',
      logoUrl: s.logoUrl ?? '',
      invoiceStampUrl: s.invoiceStampUrl ?? '',
      invoiceSignatureUrl: s.invoiceSignatureUrl ?? '',
      phone: s.phone,
      email: s.email,
      gstin: s.gstin,
      pan: s.pan,
      address: s.address,
      city: s.city,
      state: s.state,
      pincode: s.pincode,
      stateCode: s.stateCode,
      defaultGstPercent: s.defaultGstPercent,
      bankName: s.bankName,
      bankAccount: s.bankAccount,
      bankIfsc: s.bankIfsc,
      invoicePrefix: s.invoicePrefix,
      loginBackgroundUrl: loginBgFromSettings(s),
      loginBackgroundFade: loginBgFadeFromSettings(s),
    });
    if (s.invoiceStampUrl || s.invoiceSignatureUrl) setMoreBranding(true);
  }, [settingsQ.data]);

  const save = useMutation({
    mutationFn: () => manufacturingApi.updateSettings(form),
    onSuccess: () => {
      toast.success('Company profile saved');
      try {
        sessionStorage.removeItem(MFG_LOGIN_BRAND_KEY);
      } catch {
        /* ignore */
      }
      qc.invalidateQueries({ queryKey: ['mfg-settings'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const set = (key: keyof Settings, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  return (
    <div className="space-y-6">
      <MfgPageHeader
        title="Business & GST profile"
        subtitle="Legal entity, branding, tax registration, and invoice defaults"
      />

      <p className="text-sm text-stone-600">
        New company?{' '}
        <Link href="/manufacturing/setup/wizard" className="text-emerald-800 underline font-medium">
          Setup checklist
        </Link>
        {' · '}
        <Link href="/manufacturing/setup/org" className="text-emerald-800 underline font-medium">
          Group structure
        </Link>
        {' · '}
        <Link href="/manufacturing/settings/invoice" className="text-emerald-800 underline font-medium">
          Print templates
        </Link>
      </p>

      <MfgCard className="p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-stone-900">Branding</h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Logo, login background, and colours — save profile to update the sign-in screen (web & mobile).
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <MfgSettingsAssetUpload
              label="Company logo"
              hint="PNG or JPG — on login, only the logo is shown (no duplicate title text)"
              url={form.logoUrl ?? ''}
              onUploaded={(url) => setForm((f) => ({ ...f, logoUrl: url }))}
              onClear={() => setForm((f) => ({ ...f, logoUrl: '' }))}
            />
          </div>
          <div className="sm:col-span-2">
            <MfgSettingsAssetUpload
              label="Login background image"
              hint="Optional wallpaper behind the sign-in card (desktop web + phone)"
              url={form.loginBackgroundUrl ?? ''}
              onUploaded={(url) => setForm((f) => ({ ...f, loginBackgroundUrl: url }))}
              onClear={() => setForm((f) => ({ ...f, loginBackgroundUrl: '' }))}
            />
          </div>
          {(form.loginBackgroundUrl ?? '').trim() ? (
            <div className="sm:col-span-2">
              <MfgField
                label="Background fade"
                hint="Higher = softer wallpaper (logo stays sharp). Lower = stronger photo. Save profile after adjusting."
              >
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={form.loginBackgroundFade ?? DEFAULT_MFG_LOGIN_BG_FADE}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        loginBackgroundFade: Number(e.target.value),
                      }))
                    }
                    className="h-2 flex-1 cursor-pointer accent-emerald-800"
                    aria-label="Login background fade"
                  />
                  <span className="w-12 text-right text-sm font-semibold tabular-nums text-stone-800">
                    {form.loginBackgroundFade ?? DEFAULT_MFG_LOGIN_BG_FADE}%
                  </span>
                </div>
              </MfgField>
            </div>
          ) : null}
          <MfgField
            label="Display name (login title)"
            hint="Used only when no logo is uploaded"
          >
            <MfgInput
              value={form.businessName ?? ''}
              onChange={(e) => set('businessName', e.target.value)}
              placeholder="COF"
            />
          </MfgField>
          <MfgField
            label="Tagline (login subtitle)"
            hint="Used only when no logo is uploaded"
          >
            <MfgInput
              value={form.tagline ?? ''}
              onChange={(e) => set('tagline', e.target.value)}
              placeholder="Factory & production desk"
            />
          </MfgField>
          <MfgField label="Accent colour (login button)" hint="Hex code, e.g. #2F6B47">
            <div className="flex gap-2 items-center">
              <input
                type="color"
                value={(form.primaryColor ?? '#2F6B47').slice(0, 7)}
                onChange={(e) => set('primaryColor', e.target.value)}
                className="h-10 w-14 rounded-lg border border-stone-200 cursor-pointer"
                aria-label="Pick accent colour"
              />
              <MfgInput
                value={form.primaryColor ?? '#2F6B47'}
                onChange={(e) => set('primaryColor', e.target.value)}
                placeholder="#2F6B47"
                className="flex-1"
              />
            </div>
          </MfgField>
        </div>

        <button
          type="button"
          onClick={() => setMoreBranding((v) => !v)}
          className="flex w-full items-center justify-between rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm font-semibold text-stone-800 hover:bg-stone-100"
        >
          More branding — stamp & signature on prints
          <ChevronDown
            size={18}
            className={cn('text-stone-500 transition-transform', moreBranding && 'rotate-180')}
          />
        </button>

        {moreBranding ? (
          <div className="grid gap-4 sm:grid-cols-2 pt-1 border-t border-stone-100">
            <MfgSettingsAssetUpload
              label="Invoice stamp"
              url={form.invoiceStampUrl ?? ''}
              onUploaded={(url) => setForm((f) => ({ ...f, invoiceStampUrl: url }))}
              onClear={() => setForm((f) => ({ ...f, invoiceStampUrl: '' }))}
            />
            <MfgSettingsAssetUpload
              label="Authorized signature"
              url={form.invoiceSignatureUrl ?? ''}
              onUploaded={(url) => setForm((f) => ({ ...f, invoiceSignatureUrl: url }))}
              onClear={() => setForm((f) => ({ ...f, invoiceSignatureUrl: '' }))}
            />
          </div>
        ) : null}
      </MfgCard>

      <MfgCard className="p-4 sm:p-5 space-y-4">
        <h2 className="text-sm font-bold text-stone-900">Legal identity</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <MfgField label="Legal name">
            <MfgInput value={form.legalName ?? ''} onChange={(e) => set('legalName', e.target.value)} />
          </MfgField>
          <MfgField label="Default GST %">
            <MfgInput
              type="number"
              value={String(form.defaultGstPercent ?? 18)}
              onChange={(e) => setForm((f) => ({ ...f, defaultGstPercent: Number(e.target.value) }))}
            />
          </MfgField>
        </div>
      </MfgCard>

      <MfgCard className="p-4 sm:p-5 space-y-4">
        <h2 className="text-sm font-bold text-stone-900">GST & registration</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <MfgField label="GSTIN">
            <MfgInput value={form.gstin ?? ''} onChange={(e) => set('gstin', e.target.value)} />
          </MfgField>
          <MfgField label="PAN">
            <MfgInput value={form.pan ?? ''} onChange={(e) => set('pan', e.target.value)} />
          </MfgField>
          <MfgField label="State code">
            <MfgInput value={form.stateCode ?? ''} onChange={(e) => set('stateCode', e.target.value)} placeholder="36" />
          </MfgField>
          <MfgField label="Invoice prefix">
            <MfgInput value={form.invoicePrefix ?? ''} onChange={(e) => set('invoicePrefix', e.target.value)} />
          </MfgField>
        </div>
        <MfgField label="Address">
          <MfgInput value={form.address ?? ''} onChange={(e) => set('address', e.target.value)} />
        </MfgField>
        <div className="grid gap-4 sm:grid-cols-3">
          <MfgField label="City">
            <MfgInput value={form.city ?? ''} onChange={(e) => set('city', e.target.value)} />
          </MfgField>
          <MfgField label="State">
            <MfgInput value={form.state ?? ''} onChange={(e) => set('state', e.target.value)} />
          </MfgField>
          <MfgField label="Pincode">
            <MfgInput value={form.pincode ?? ''} onChange={(e) => set('pincode', e.target.value)} />
          </MfgField>
        </div>
      </MfgCard>

      <MfgCard className="p-4 sm:p-5 space-y-4">
        <h2 className="text-sm font-bold text-stone-900">Contact & bank</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <MfgField label="Phone">
            <MfgInput value={form.phone ?? ''} onChange={(e) => set('phone', e.target.value)} />
          </MfgField>
          <MfgField label="Email">
            <MfgInput value={form.email ?? ''} onChange={(e) => set('email', e.target.value)} />
          </MfgField>
          <MfgField label="Bank name">
            <MfgInput value={form.bankName ?? ''} onChange={(e) => set('bankName', e.target.value)} />
          </MfgField>
          <MfgField label="Account no.">
            <MfgInput value={form.bankAccount ?? ''} onChange={(e) => set('bankAccount', e.target.value)} />
          </MfgField>
          <MfgField label="IFSC">
            <MfgInput value={form.bankIfsc ?? ''} onChange={(e) => set('bankIfsc', e.target.value)} />
          </MfgField>
        </div>
      </MfgCard>

      <div className="flex justify-end">
        <MfgBtn onClick={() => save.mutate()} disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save profile'}
        </MfgBtn>
      </div>
    </div>
  );
}
