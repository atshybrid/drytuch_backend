'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Building2,
  Coffee,
  Factory,
  Loader2,
  Lock,
  Smartphone,
  Sparkles,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { getTenantDisplayName, resolveUploadMediaUrl, type TenantProduct } from '@/lib/api/config';
import { mfgLoginBackgroundImageStyle } from '@/lib/mfg-login-background';
import { cafeApi, setCafeSession } from '@/lib/api/cafe';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { salonApi, setSalonTokens } from '@/lib/api/salon';
import { setWorkspaceTokens, setWorkspaceSession, workspaceApi } from '@/lib/api/workspace';
import { setManufacturingTokens } from '@/lib/api/manufacturing';
import { getMfgPermissions, getMfgRoleCodesFromToken, syncMfgPermissionsFromToken } from '@/lib/mfg-permissions';
import { isMobileViewport, manufacturingPostLoginPath, setMfgMpinMustChange } from '@/lib/mfg-auth';
import { clearAllProductSessions, routeCafeDesk } from '@/lib/portal-routing';

type ProductMeta = {
  icon: LucideIcon;
  accent: string;
  gradient: string;
  subtitle: string;
  submitLabel: string;
  homeHref: string;
};

const PRODUCT_META: Record<Exclude<TenantProduct, 'admin'>, ProductMeta> = {
  salon: {
    icon: Sparkles,
    accent: '#9333ea',
    gradient: '#ec4899',
    subtitle: 'Salon desk · mobile & MPIN',
    submitLabel: 'Sign in to salon',
    homeHref: '/',
  },
  workspace: {
    icon: Building2,
    accent: '#0F766E',
    gradient: '#14b8a6',
    subtitle: 'Property admin · mobile & MPIN',
    submitLabel: 'Sign in to workspace',
    homeHref: '/',
  },
  cafe: {
    icon: Coffee,
    accent: '#d97706',
    gradient: '#f59e0b',
    subtitle: 'Cafe desk · mobile & MPIN',
    submitLabel: 'Sign in to cafe',
    homeHref: '/',
  },
  manufacturing: {
    icon: Factory,
    accent: '#B45309',
    gradient: '#D97706',
    subtitle: 'Production desk · mobile & MPIN',
    submitLabel: 'Sign in to manufacturing',
    homeHref: '/',
  },
  growth: {
    icon: TrendingUp,
    accent: '#2563eb',
    gradient: '#3b82f6',
    subtitle: 'Growth desk · mobile & MPIN',
    submitLabel: 'Sign in to growth',
    homeHref: '/',
  },
};

export function TenantProductLogin({
  product,
  propertyName,
  accent,
  logoUrl,
  tagline,
  loginBackgroundUrl,
  loginBackgroundFade,
  variant = 'dark',
}: {
  product: Exclude<TenantProduct, 'admin'>;
  propertyName?: string;
  accent?: string;
  logoUrl?: string | null;
  tagline?: string | null;
  loginBackgroundUrl?: string | null;
  loginBackgroundFade?: number | null;
  variant?: 'dark' | 'erp-light';
}) {
  const router = useRouter();
  const meta = PRODUCT_META[product];
  const Icon = meta.icon;
  const brandName = propertyName ?? getTenantDisplayName();
  const brandAccent = accent ?? meta.accent;
  const subtitle = tagline?.trim() || meta.subtitle;
  const logoSrc = logoUrl ? resolveUploadMediaUrl(logoUrl) : null;
  const bgSrc = loginBackgroundUrl ? resolveUploadMediaUrl(loginBackgroundUrl) : null;
  const light = variant === 'erp-light';

  const [mobile, setMobile] = useState('');
  const [mpin, setMpin] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const m = mobile.replace(/\D/g, '').slice(-10);
    if (m.length !== 10) {
      toast.error('Enter a valid 10-digit mobile number');
      return;
    }
    if (mpin.length < 4) {
      toast.error('MPIN must be 4 to 6 digits');
      return;
    }
    setLoading(true);
    try {
      clearAllProductSessions();
      if (product === 'salon') {
        const res = await salonApi.login(m, mpin);
        const access = res.accessToken ?? res.token;
        if (!access || !res.refreshToken) throw new Error('Invalid login response');
        setSalonTokens(access, res.refreshToken);
        toast.success(`Welcome${res.user.firstName ? `, ${res.user.firstName}` : ''}`);
        router.push('/salon');
        return;
      }

      if (product === 'workspace') {
        const res = await workspaceApi.login(m, mpin);
        const access = res.accessToken ?? res.token;
        if (!access || !res.refreshToken) throw new Error('Invalid login response');
        setWorkspaceTokens(access, res.refreshToken);
        setWorkspaceSession({
          roles: (res.user as { roles?: Array<{ code: string }> }).roles?.map((r) => ({
            code: r.code,
          })),
        });
        toast.success(`Welcome${res.user.firstName ? `, ${res.user.firstName}` : ''}`);
        const roles =
          (res.user as { roles?: Array<{ code: string }> }).roles?.map((r) => r.code) ?? [];
        router.push(
          roles.includes('ACCOUNTANT') && !roles.includes('TENANT_ADMIN')
            ? '/workspace/accounting'
            : '/workspace',
        );
        return;
      }

      if (product === 'manufacturing') {
        const res = await manufacturingApi.login(m, mpin);
        if (!res.accessToken || !res.refreshToken) throw new Error('Invalid login response');
        setManufacturingTokens(res.accessToken, res.refreshToken);
        syncMfgPermissionsFromToken(res.accessToken);
        const mfgUser = res.user as {
          permissions?: string[];
          roles?: Array<{ code: string }>;
          mpinMustChange?: boolean;
        };
        setMfgMpinMustChange(Boolean(mfgUser?.mpinMustChange) && isMobileViewport());
        toast.success(`Welcome${res.user?.firstName ? `, ${res.user.firstName}` : ''}`);
        const roleCodes = mfgUser?.roles?.map((r) => r.code) ?? getMfgRoleCodesFromToken(res.accessToken);
        const mfgPerms = mfgUser?.permissions?.length ? mfgUser.permissions : getMfgPermissions();
        router.replace(manufacturingPostLoginPath(mfgPerms, res.accessToken, roleCodes));
        return;
      }

      const res = await cafeApi.login(m, mpin);
      const access = res.tokens.accessToken;
      const refresh = res.tokens.refreshToken;
      if (!access || !refresh) throw new Error('Invalid login response');
      setCafeSession(access, refresh, {
        permissions: res.user.permissions,
        roles: res.user.roles?.map((r) => ({ code: r.code })),
      });
      const roles = res.user.roles?.map((r) => r.code) ?? [];
      toast.success(`Welcome${res.user.firstName ? `, ${res.user.firstName}` : ''}`);
      router.push(routeCafeDesk(roles));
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
          ? 'relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10'
          : 'relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#06080f] px-4 py-10'
      }
      style={
        bgSrc
          ? {
              ...mfgLoginBackgroundImageStyle(bgSrc, loginBackgroundFade),
              backgroundAttachment: 'fixed',
            }
          : light
            ? { backgroundColor: '#ffffff' }
            : undefined
      }
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-50"
        style={
          bgSrc
            ? undefined
            : {
                background: light
                  ? `radial-gradient(ellipse 80% 55% at 50% -10%, ${brandAccent}22, transparent 65%)`
                  : `radial-gradient(ellipse 70% 50% at 50% 0%, ${brandAccent}44, transparent 60%)`,
              }
        }
      />
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className={
          light
            ? 'relative w-full max-w-md rounded-3xl border border-stone-200/90 bg-white p-8 shadow-xl shadow-stone-900/5'
            : 'relative w-full max-w-md rounded-3xl border border-white/10 bg-white/[0.04] p-8 shadow-2xl backdrop-blur-xl'
        }
      >
        <div className="mb-8 text-center">
          {logoSrc ? (
            <img
              src={logoSrc}
              alt=""
              className="mx-auto h-20 w-auto max-w-[280px] object-contain"
            />
          ) : (
            <>
              <div
                className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl"
                style={{ background: `linear-gradient(135deg, ${brandAccent}, ${meta.gradient})` }}
              >
                <Icon size={28} className="text-white" />
              </div>
              <h1 className={`text-xl font-bold ${light ? 'text-stone-900' : 'text-white'}`}>{brandName}</h1>
              <p className={`mt-1 text-sm ${light ? 'text-stone-600' : 'text-zinc-400'}`}>{subtitle}</p>
            </>
          )}
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <label className="block">
            <span
              className={`mb-1.5 flex items-center gap-1.5 text-xs font-medium ${light ? 'text-stone-600' : 'text-zinc-400'}`}
            >
              <Smartphone size={14} /> Mobile number
            </span>
            <input
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              maxLength={10}
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="10-digit mobile"
              className={
                light
                  ? 'w-full rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-stone-900 outline-hidden focus:ring-2 focus:ring-emerald-600/30'
                  : 'w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-hidden focus:ring-2'
              }
            />
          </label>
          <label className="block">
            <span
              className={`mb-1.5 flex items-center gap-1.5 text-xs font-medium ${light ? 'text-stone-600' : 'text-zinc-400'}`}
            >
              <Lock size={14} /> MPIN
            </span>
            <input
              type="password"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={mpin}
              onChange={(e) => setMpin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••"
              className={
                light
                  ? 'w-full rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-stone-900 outline-hidden focus:ring-2 focus:ring-emerald-600/30'
                  : 'w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-hidden focus:ring-2'
              }
            />
          </label>
          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-semibold text-white disabled:opacity-60"
            style={{ background: `linear-gradient(135deg, ${brandAccent}, ${meta.gradient})` }}
          >
            {loading ? <Loader2 size={18} className="animate-spin" /> : meta.submitLabel}
          </button>
        </form>

        <p className={`mt-6 text-center text-xs ${light ? 'text-stone-500' : 'text-zinc-500'}`}>
          <Link
            href={meta.homeHref}
            className={`underline-offset-2 hover:underline ${light ? 'text-stone-600' : 'text-zinc-400'}`}
          >
            ← Back to home
          </Link>
        </p>
      </motion.div>
    </div>
  );
}
