'use client';

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { adminApi, setAdminTokens } from '@/lib/api/admin';
import { getStoreSlug, setAdminStoreContext } from '@/lib/api/config';
import { ApiError } from '@/lib/api/client';
import { ADMIN_THEME } from '@/lib/admin-theme';
import { THEME_BRAND_PRESETS, themeIdForStore, type StoreThemeId } from '@/lib/store-theme';
import { cn } from '@/lib/utils';

type Mode = 'mobile' | 'email';
type Step = 'mobile' | 'mpin';

const MPIN_LEN = 4;

function brandTitle(themeId: StoreThemeId) {
  if (themeId === 'generic') return 'Store';
  return THEME_BRAND_PRESETS[themeId].label.split(' / ')[0] ?? 'Store';
}

function brandMonogram(themeId: StoreThemeId) {
  if (themeId === 'farm-mill') return 'AM';
  if (themeId === 'home-decor') return 'NC';
  if (themeId === 'dried-foods') return 'DT';
  if (themeId === 'hexbee') return 'HB';
  return 'ST';
}

function formatMobileDisplay(digits: string) {
  const d = digits.replace(/\D/g, '').slice(0, 10);
  if (d.length <= 5) return d;
  return `${d.slice(0, 5)} ${d.slice(5)}`;
}

export function AdminMobileLogin() {
  const router = useRouter();
  const params = useSearchParams();
  const initial: Mode = params.get('mode') === 'email' ? 'email' : 'mobile';
  const [themeId, setThemeId] = useState<StoreThemeId>(() =>
    typeof window !== 'undefined' ? themeIdForStore(null) : 'generic',
  );
  const [mode, setMode] = useState<Mode>(initial);
  const [step, setStep] = useState<Step>('mobile');
  const [mobile, setMobile] = useState('');
  const [mpin, setMpin] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const mpinInputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const id = themeIdForStore(null);
    setThemeId(id);
    document.documentElement.setAttribute('data-admin-theme', id);
    const t = ADMIN_THEME[id];
    document.documentElement.style.setProperty('--adm-accent', t.accent);
    document.documentElement.style.setProperty('--adm-ink', t.ink);
    return () => document.documentElement.removeAttribute('data-admin-theme');
  }, []);

  useEffect(() => {
    if (step === 'mpin') mpinInputRef.current?.focus();
  }, [step]);

  const tokens = ADMIN_THEME[themeId];
  const brand = brandTitle(themeId);
  const mobileDigits = mobile.replace(/\D/g, '').slice(0, 10);

  const completeLogin = useCallback(
    async (body: { mobile?: string; mpin?: string; email?: string; password?: string }) => {
      setLoading(true);
      try {
        const res =
          body.mobile != null && body.mpin != null
            ? await adminApi.login(body.mobile, body.mpin)
            : await adminApi.loginEmail(body.email!, body.password!);
        if (!res?.token || !res?.refreshToken) {
          throw new ApiError(500, 'Login succeeded but tokens missing');
        }
        setAdminTokens(res.token, res.refreshToken);
        setAdminStoreContext({
          storeSlug: res.user?.storeSlug ?? getStoreSlug(),
          storeName: res.user?.storeName ?? brand,
        });
        toast.success('Welcome back');
        router.replace('/admin');
      } catch (err) {
        toast.error(
          err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Login failed',
        );
      } finally {
        setLoading(false);
      }
    },
    [brand, router],
  );

  async function onSubmitMobile(e: FormEvent) {
    e.preventDefault();
    if (mobileDigits.length !== 10) {
      toast.error('Enter a valid 10-digit mobile number');
      return;
    }
    setStep('mpin');
    setMpin('');
  }

  async function onSubmitMpin(e: FormEvent) {
    e.preventDefault();
    if (mpin.length < MPIN_LEN) {
      toast.error(`Enter your ${MPIN_LEN}-digit MPIN`);
      return;
    }
    await completeLogin({ mobile: mobileDigits, mpin });
  }

  async function onSubmitEmail(e: FormEvent) {
    e.preventDefault();
    await completeLogin({ email: email.trim(), password });
  }

  function onMpinChange(val: string) {
    const next = val.replace(/\D/g, '').slice(0, MPIN_LEN);
    setMpin(next);
    if (next.length === MPIN_LEN) {
      setTimeout(() => void completeLogin({ mobile: mobileDigits, mpin: next }), 120);
    }
  }

  const tagline =
    themeId === 'home-decor'
      ? 'Handmade home décor — orders, COD prepay & Delhivery in one place.'
      : themeId === 'farm-mill'
        ? 'Organic store command — orders, COD, Delhivery & catalog.'
        : themeId === 'hexbee'
          ? 'Honey, ghee & oils — orders, catalog & COD from one panel.'
          : 'Store orders, products & team — same flow as the mobile app.';

  return (
    <div
      className="adm-login-root flex min-h-dvh flex-col lg:flex-row"
      style={{ ['--adm-accent' as string]: tokens.accent, ['--adm-ink' as string]: tokens.ink }}
    >
      <section
        className="relative flex flex-col justify-between px-6 py-10 sm:px-10 lg:w-[44%] lg:px-12 lg:py-14"
        style={{
          background: `linear-gradient(165deg, ${tokens.sidebarBg} 0%, #0d0c0a 100%)`,
        }}
      >
        <div className="pt-[max(0.5rem,env(safe-area-inset-top))]">
          <div
            className="mb-8 flex h-14 w-14 items-center justify-center rounded-2xl text-xl font-extrabold shadow-lg"
            style={{ background: tokens.accent, color: tokens.ink }}
          >
            {brandMonogram(themeId)}
          </div>
          <p className="text-sm font-medium uppercase tracking-[0.2em] text-white/45">Store admin</p>
          <h1
            className="mt-3 max-w-md text-3xl font-bold leading-tight text-white sm:text-4xl"
            style={{ fontFamily: 'var(--font-archivo)' }}
          >
            {brand}
          </h1>
          <p className="mt-4 max-w-sm text-base leading-relaxed text-white/65">{tagline}</p>
        </div>
        <p className="text-xs text-white/40">
          Secured with MPIN · Same credentials as the Gumasta mobile store desk
        </p>
      </section>

      <section className="flex flex-1 flex-col justify-center bg-[#FAF9F6] px-5 py-8 sm:px-8 lg:px-14">
        <div className="mx-auto w-full max-w-[420px]">
          <div className="mb-6 grid grid-cols-2 gap-1 rounded-full bg-[#E7E2D8] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('mobile');
                setStep('mobile');
              }}
              className={cn(
                'rounded-full py-2.5 text-sm font-semibold transition',
                mode === 'mobile' ? 'bg-white text-[#181614] shadow-sm' : 'text-[#6B6459]',
              )}
            >
              Mobile + MPIN
            </button>
            <button
              type="button"
              onClick={() => setMode('email')}
              className={cn(
                'rounded-full py-2.5 text-sm font-semibold transition',
                mode === 'email' ? 'bg-white text-[#181614] shadow-sm' : 'text-[#6B6459]',
              )}
            >
              Email
            </button>
          </div>

          {mode === 'mobile' ? (
            step === 'mobile' ? (
              <form onSubmit={onSubmitMobile} className="space-y-5">
                <div>
                  <h2 className="text-xl font-bold text-[#181614]" style={{ fontFamily: 'var(--font-archivo)' }}>
                    Sign in
                  </h2>
                  <p className="mt-1 text-sm text-[#6B6459]">Use the mobile number registered for this store.</p>
                </div>
                <label className="block">
                  <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-[#6B6459]">
                    Mobile number
                  </span>
                  <div className="flex overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-sm focus-within:border-[var(--adm-accent)] focus-within:ring-2 focus-within:ring-[var(--adm-accent)]/20">
                    <span className="flex items-center border-r border-[#E7E2D8] bg-[#F5F2EB] px-4 text-sm font-semibold text-[#6B6459]">
                      +91
                    </span>
                    <input
                      ref={mobileInputRef}
                      required
                      inputMode="numeric"
                      autoComplete="tel-national"
                      value={mobileDigits}
                      onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="10-digit mobile"
                      className="min-w-0 flex-1 px-4 py-4 text-lg tracking-wide outline-none"
                    />
                  </div>
                </label>
                <button
                  type="submit"
                  disabled={mobileDigits.length !== 10}
                  className="w-full rounded-2xl py-4 text-sm font-bold transition disabled:opacity-45"
                  style={{ background: tokens.accent, color: tokens.ink }}
                >
                  Continue
                </button>
              </form>
            ) : (
              <form onSubmit={onSubmitMpin} className="space-y-5">
                <button
                  type="button"
                  className="text-sm font-semibold text-[var(--adm-accent-deep,#8F5D15)]"
                  onClick={() => setStep('mobile')}
                >
                  ← Change number
                </button>
                <div>
                  <h2 className="text-xl font-bold text-[#181614]" style={{ fontFamily: 'var(--font-archivo)' }}>
                    Enter MPIN
                  </h2>
                  <p className="mt-1 text-sm text-[#6B6459]">
                    4-digit code for{' '}
                    <span className="font-semibold text-[#181614]">+91 {formatMobileDisplay(mobileDigits)}</span>
                  </p>
                </div>
                <div className="relative">
                  <input
                    ref={mpinInputRef}
                    type="password"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={MPIN_LEN}
                    value={mpin}
                    onChange={(e) => onMpinChange(e.target.value)}
                    className="absolute inset-0 h-14 w-full cursor-text opacity-[0.02]"
                    aria-label="MPIN"
                  />
                  <div className="flex justify-center gap-3" aria-hidden>
                    {Array.from({ length: MPIN_LEN }).map((_, i) => {
                      const filled = i < mpin.length;
                      const active = i === mpin.length;
                      return (
                        <div
                          key={i}
                          className={cn(
                            'flex h-14 w-14 items-center justify-center rounded-2xl border-2 bg-white text-xl font-bold transition',
                            filled ? 'border-[var(--adm-accent)] text-[#181614]' : 'border-[#E7E2D8]',
                            active && 'border-[var(--adm-accent)] ring-2 ring-[var(--adm-accent)]/25',
                          )}
                        >
                          {filled ? '•' : ''}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading || mpin.length < MPIN_LEN}
                  className="w-full rounded-2xl py-4 text-sm font-bold transition disabled:opacity-45"
                  style={{ background: tokens.accent, color: tokens.ink }}
                >
                  {loading ? 'Signing in…' : 'Sign in'}
                </button>
              </form>
            )
          ) : (
            <form onSubmit={onSubmitEmail} className="space-y-4">
              <div>
                <h2 className="text-xl font-bold text-[#181614]" style={{ fontFamily: 'var(--font-archivo)' }}>
                  Email sign in
                </h2>
                <p className="mt-1 text-sm text-[#6B6459]">For owners who prefer password login.</p>
              </div>
              <label className="block">
                <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-[#6B6459]">Email</span>
                <input
                  required
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-2xl border border-[#E7E2D8] bg-white px-4 py-3.5 outline-none focus:border-[var(--adm-accent)]"
                />
              </label>
              <label className="block">
                <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-[#6B6459]">
                  Password
                </span>
                <input
                  required
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={8}
                  className="w-full rounded-2xl border border-[#E7E2D8] bg-white px-4 py-3.5 outline-none focus:border-[var(--adm-accent)]"
                />
              </label>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-2xl py-4 text-sm font-bold disabled:opacity-50"
                style={{ background: tokens.accent, color: tokens.ink }}
              >
                {loading ? 'Signing in…' : 'Sign in'}
              </button>
            </form>
          )}

          <p className="mt-6 text-center text-xs text-[#6B6459]">
            Wrong store on localhost? Set <code className="rounded bg-[#E7E2D8] px-1">NEXT_PUBLIC_STORE_SLUG</code> in{' '}
            <code className="rounded bg-[#E7E2D8] px-1">apps/web/.env</code> ·{' '}
            <Link href="/login" className="font-semibold underline" style={{ color: tokens.accentDeep }}>
              All logins
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
