'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Factory, Loader2, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { getTenantDisplayName, resolveUploadMediaUrl } from '@/lib/api/config';
import { mfgLoginBackgroundImageStyle } from '@/lib/mfg-login-background';
import { manufacturingApi, setManufacturingTokens } from '@/lib/api/manufacturing';
import { getMfgPermissions, syncMfgPermissionsFromToken } from '@/lib/mfg-permissions';
import { isMobileViewport, manufacturingPostLoginPath, setMfgMpinMustChange } from '@/lib/mfg-auth';
import { clearAllProductSessions } from '@/lib/portal-routing';
import { cn } from '@/lib/utils';

const MPIN_LENGTH = 4;

type Props = {
  propertyName?: string;
  accent?: string;
  logoUrl?: string | null;
  tagline?: string | null;
  loginBackgroundUrl?: string | null;
  loginBackgroundFade?: number | null;
  variant?: 'dark' | 'erp-light';
};

export function ManufacturingMobileLogin({
  propertyName,
  accent = '#047857',
  logoUrl,
  tagline,
  loginBackgroundUrl,
  loginBackgroundFade,
  variant = 'dark',
}: Props) {
  const router = useRouter();
  const brandName = propertyName ?? getTenantDisplayName();
  const logoSrc = logoUrl ? resolveUploadMediaUrl(logoUrl) : null;
  const bgSrc = loginBackgroundUrl ? resolveUploadMediaUrl(loginBackgroundUrl) : null;
  const subtitle =
    tagline?.trim() || 'Factory & branch desk — mobile sign-in with MPIN';
  const light = variant === 'erp-light';
  const [mobile, setMobile] = useState('');
  const [mpin, setMpin] = useState('');
  const [loading, setLoading] = useState(false);
  const mpinRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    document.documentElement.style.setProperty('--mfg-login-accent', accent);
  }, [accent]);

  function onMpinDigit(i: number, val: string) {
    const pasted = val.replace(/\D/g, '');
    if (pasted.length > 1) {
      const next = pasted.slice(0, MPIN_LENGTH);
      setMpin(next);
      mpinRefs.current[Math.min(next.length, MPIN_LENGTH - 1)]?.focus();
      return;
    }
    const d = pasted.slice(-1);
    const chars = mpin.split('');
    while (chars.length < MPIN_LENGTH) chars.push('');
    chars[i] = d;
    const next = chars.join('').replace(/\s/g, '').slice(0, MPIN_LENGTH);
    setMpin(next);
    if (d && i < MPIN_LENGTH - 1) mpinRefs.current[i + 1]?.focus();
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const m = mobile.replace(/\D/g, '').slice(-10);
    if (m.length !== 10) {
      toast.error('Enter a valid 10-digit mobile number');
      return;
    }
    if (mpin.length !== MPIN_LENGTH) {
      toast.error(`Enter ${MPIN_LENGTH}-digit MPIN`);
      return;
    }
    setLoading(true);
    try {
      clearAllProductSessions();
      const res = await manufacturingApi.login(m, mpin);
      if (!res.accessToken || !res.refreshToken) throw new Error('Invalid login response');
      setManufacturingTokens(res.accessToken, res.refreshToken);
      syncMfgPermissionsFromToken(res.accessToken);
      const mfgUser = res.user as {
        permissions?: string[];
        roles?: Array<{ code: string }>;
        mpinMustChange?: boolean;
      };
      const mfgPerms = mfgUser?.permissions?.length ? mfgUser.permissions : getMfgPermissions();
      const mustChange = Boolean(mfgUser?.mpinMustChange);
      setMfgMpinMustChange(mustChange && isMobileViewport());
      toast.success(`Welcome${res.user?.firstName ? `, ${res.user.firstName}` : ''}`);
      const roleCodes = mfgUser?.roles?.map((r) => r.code) ?? [];
      router.replace(manufacturingPostLoginPath(mfgPerms, res.accessToken, roleCodes));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className={
        light
          ? 'flex min-h-dvh flex-col text-stone-900'
          : 'flex min-h-dvh flex-col bg-gradient-to-b from-emerald-950 via-emerald-900 to-stone-950 text-white'
      }
      style={
        light && bgSrc
          ? {
              ...mfgLoginBackgroundImageStyle(bgSrc, loginBackgroundFade),
              backgroundPosition: 'center top',
            }
          : light && !bgSrc
            ? { backgroundColor: '#ffffff' }
            : undefined
      }
    >
      <div
        className={`flex flex-1 flex-col items-center justify-center px-6 pb-[34vh] pt-[max(2rem,env(safe-area-inset-top))] text-center ${light ? 'text-stone-900' : ''}`}
      >
        {logoSrc ? (
          <img src={logoSrc} alt="" className="h-24 w-auto max-w-[280px] object-contain" />
        ) : (
          <>
            <div
              className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl shadow-lg"
              style={{ backgroundColor: accent }}
            >
              <Factory size={30} className="text-white" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">{brandName}</h1>
            <p className={`mt-2 max-w-xs text-sm ${light ? 'text-stone-600' : 'text-emerald-100/70'}`}>{subtitle}</p>
          </>
        )}
      </div>

      <form
        onSubmit={onSubmit}
        className="fixed inset-x-0 bottom-0 z-10 rounded-t-[32px] border border-stone-200/90 bg-white/98 px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-stone-900 shadow-[0_-8px_40px_rgba(15,23,42,0.12)] backdrop-blur-xl"
      >
        <div
          className="mx-auto mb-4 h-1 w-10 rounded-full bg-stone-300"
          aria-hidden
        />

        <h2 className="text-base font-bold text-stone-900">Sign in</h2>

        <label className="mt-4 block">
          <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
            Mobile number
          </span>
          <div className="relative mt-2">
            <Smartphone className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" size={18} />
            <input
              className="w-full min-h-[3rem] rounded-2xl border border-stone-200 bg-stone-50/80 pl-11 pr-3 text-base font-semibold tabular-nums text-stone-900 outline-none focus:border-stone-400 focus:ring-2 focus:ring-stone-200"
              inputMode="numeric"
              autoComplete="tel"
              placeholder="10-digit mobile"
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
            />
          </div>
        </label>

        <div className="mt-4">
          <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
            4-digit MPIN
          </span>
          <div className="mt-2 flex justify-center gap-3">
            {Array.from({ length: MPIN_LENGTH }).map((_, i) => (
              <input
                key={i}
                ref={(el) => {
                  mpinRefs.current[i] = el;
                }}
                type="password"
                inputMode="numeric"
                autoComplete={i === 0 ? 'one-time-code' : 'off'}
                maxLength={MPIN_LENGTH}
                value={mpin[i] ?? ''}
                onChange={(e) => onMpinDigit(i, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Backspace' && !mpin[i] && i > 0) mpinRefs.current[i - 1]?.focus();
                }}
                aria-label={`MPIN digit ${i + 1}`}
                className={cn(
                  'h-14 w-14 rounded-2xl border-2 text-center text-xl font-bold tabular-nums outline-none transition-colors',
                  mpin[i]
                    ? 'border-stone-800 bg-white text-stone-900'
                    : 'border-stone-200 bg-stone-50 text-stone-900',
                )}
              />
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={loading || mobile.replace(/\D/g, '').length !== 10 || mpin.length !== MPIN_LENGTH}
          className="mt-5 flex w-full min-h-[3rem] items-center justify-center gap-2 rounded-2xl text-sm font-bold text-white shadow-md disabled:opacity-45"
          style={{ backgroundColor: accent }}
        >
          {loading ? <Loader2 className="animate-spin" size={18} /> : null}
          Sign in
        </button>
      </form>
    </div>
  );
}
