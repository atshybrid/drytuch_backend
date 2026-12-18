'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Coffee,
  Loader2,
  Lock,
  Mail,
  Shield,
  Smartphone,
  Sparkles,
  Store,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { platformApi } from '@/lib/api/platform';
import { ApiError } from '@/lib/api/client';
import {
  INDUSTRY_PRODUCTS,
  clearAllProductSessions,
  persistPortalSession,
  routeAfterLogin,
} from '@/lib/portal-routing';
import { cn } from '@/lib/utils';

type Mode = 'email' | 'mobile';

const ease = [0.22, 1, 0.36, 1] as const;

const FEATURES = [
  { icon: Store, label: 'Store & GST billing', color: 'from-emerald-500/20 to-emerald-500/5' },
  { icon: Coffee, label: 'Office cafe counter', color: 'from-amber-500/20 to-amber-500/5' },
  { icon: Users, label: 'Salon & workspace', color: 'from-violet-500/20 to-violet-500/5' },
  { icon: Shield, label: 'Role-based access', color: 'from-sky-500/20 to-sky-500/5' },
];

function FloatingOrb({
  className,
  delay = 0,
  duration = 18,
}: {
  className?: string;
  delay?: number;
  duration?: number;
}) {
  return (
    <motion.div
      className={cn('absolute rounded-full blur-3xl', className)}
      animate={{
        x: [0, 28, -18, 0],
        y: [0, -22, 14, 0],
        scale: [1, 1.08, 0.96, 1],
      }}
      transition={{ duration, delay, repeat: Infinity, ease: 'easeInOut' }}
      aria-hidden
    />
  );
}

export function AdvancedLogin() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('email');
  const [mobile, setMobile] = useState('');
  const [mpin, setMpin] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [featureIdx, setFeatureIdx] = useState(0);
  const [focused, setFocused] = useState<string | null>(null);

  useEffect(() => {
    const t = setInterval(() => setFeatureIdx((i) => (i + 1) % FEATURES.length), 3200);
    return () => clearInterval(t);
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res =
        mode === 'mobile'
          ? await platformApi.loginMobile(mobile.trim(), mpin.trim())
          : await platformApi.loginEmail(email.trim(), password);

      clearAllProductSessions();
      const dest = routeAfterLogin(res.user);
      persistPortalSession(res.accessToken, res.refreshToken, res.user, dest);
      toast.success(
        `Welcome${res.user.firstName ? `, ${res.user.firstName}` : ''} · ${dest.label}`,
      );
      router.push(dest.path);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Sign in failed');
    } finally {
      setLoading(false);
    }
  }

  const FeatureIcon = FEATURES[featureIdx].icon;

  return (
    <div className="relative min-h-dvh overflow-hidden bg-[#08080a] text-zinc-100">
      {/* Grid + orbs — no photo background */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
        aria-hidden
      />
      <FloatingOrb className="left-[-8%] top-[-10%] h-[420px] w-[420px] bg-emerald-500/25" delay={0} />
      <FloatingOrb className="right-[-5%] top-[20%] h-[360px] w-[360px] bg-amber-500/20" delay={2} duration={22} />
      <FloatingOrb className="bottom-[-12%] left-[30%] h-[380px] w-[380px] bg-violet-600/20" delay={4} duration={20} />
      <div className="pointer-events-none absolute inset-0 bg-linear-to-b from-transparent via-[#08080a]/40 to-[#08080a]" aria-hidden />

      <div className="relative mx-auto flex min-h-dvh max-w-6xl flex-col lg:flex-row">
        {/* Left — brand story */}
        <motion.aside
          initial={{ opacity: 0, x: -24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.7, ease }}
          className="flex flex-1 flex-col justify-between px-6 py-8 sm:px-10 lg:py-12"
        >
          <div>
            <Link
              href="/platform"
              className="group inline-flex items-center gap-2 text-sm text-zinc-400 transition hover:text-zinc-100"
            >
              <ArrowLeft size={16} className="transition group-hover:-translate-x-0.5" />
              Back to home
            </Link>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15, duration: 0.6, ease }}
              className="mt-10 lg:mt-16"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-caption font-medium text-zinc-300 backdrop-blur-sm">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                Gumasta · AI Powered ERP
              </div>

              <h1 className="mt-6 font-display text-4xl leading-[1.1] tracking-tight sm:text-5xl lg:text-[3.25rem]">
                Sign in to your
                <br />
                <span className="bg-linear-to-r from-emerald-300 via-amber-200 to-violet-300 bg-clip-text text-transparent">
                  business desk
                </span>
              </h1>
              <p className="mt-4 max-w-md text-base leading-relaxed text-zinc-400">
                One secure entry for store, salon, cafe, workspace, and platform teams. We detect
                your role and route you instantly.
              </p>
            </motion.div>
          </div>

          {/* Animated feature pill */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.6, ease }}
            className="mt-10 hidden lg:block"
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={featureIdx}
                initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -10, filter: 'blur(4px)' }}
                transition={{ duration: 0.45, ease }}
                className={cn(
                  'flex max-w-sm items-center gap-4 rounded-2xl border border-white/10 bg-linear-to-br p-5 backdrop-blur-md',
                  FEATURES[featureIdx].color,
                )}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                  <FeatureIcon size={22} className="text-white" />
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                    Built for
                  </p>
                  <p className="text-lg font-semibold text-white">{FEATURES[featureIdx].label}</p>
                </div>
              </motion.div>
            </AnimatePresence>

            <div className="mt-8 flex flex-wrap gap-2">
              {INDUSTRY_PRODUCTS.slice(0, 5).map((p, i) => (
                <motion.span
                  key={p.code}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.4 + i * 0.06, ease }}
                  className="rounded-full border border-white/8 bg-white/5 px-3 py-1 text-2xs text-zinc-400"
                >
                  {p.emoji} {p.name}
                </motion.span>
              ))}
            </div>
          </motion.div>

          <p className="mt-8 hidden text-xs text-zinc-600 lg:block">
            © {new Date().getFullYear()} Amoghnya Technologies
          </p>
        </motion.aside>

        {/* Right — login card */}
        <div className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.65, delay: 0.1, ease }}
            className="w-full max-w-[420px]"
          >
            <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/80 p-6 shadow-[0_0_0_1px_rgba(255,255,255,0.03),0_32px_64px_-24px_rgba(0,0,0,0.8)] backdrop-blur-xl sm:p-8">
              {/* Top shine */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-white/25 to-transparent" aria-hidden />

              <div className="flex items-center gap-3">
                <motion.div
                  whileHover={{ rotate: 8, scale: 1.05 }}
                  className="flex h-11 w-11 items-center justify-center rounded-xl bg-linear-to-br from-emerald-500 to-emerald-700 text-lg font-bold text-white shadow-lg shadow-emerald-500/25"
                >
                  G
                </motion.div>
                <div>
                  <p className="font-display text-lg font-semibold text-white">Welcome back</p>
                  <p className="text-xs text-zinc-500">Choose how you sign in</p>
                </div>
              </div>

              {/* Mode toggle with sliding pill */}
              <div className="relative mt-6 grid grid-cols-2 gap-1 rounded-2xl bg-zinc-950/80 p-1 ring-1 ring-white/5">
                {(['email', 'mobile'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={cn(
                      'relative z-10 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition-colors',
                      mode === m ? 'text-white' : 'text-zinc-500 hover:text-zinc-300',
                    )}
                  >
                    {mode === m && (
                      <motion.span
                        layoutId="login-mode-pill"
                        className="absolute inset-0 rounded-xl bg-zinc-800 shadow-inner ring-1 ring-white/10"
                        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      {m === 'email' ? <Mail size={15} /> : <Smartphone size={15} />}
                      {m === 'email' ? 'Email' : 'Mobile'}
                    </span>
                  </button>
                ))}
              </div>

              <form onSubmit={onSubmit} className="mt-6 space-y-4">
                <AnimatePresence mode="wait">
                  {mode === 'email' ? (
                    <motion.div
                      key="email-fields"
                      initial={{ opacity: 0, x: 12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -12 }}
                      transition={{ duration: 0.25, ease }}
                      className="space-y-4"
                    >
                      <label className="block">
                        <span className="mb-1.5 block text-xs font-medium text-zinc-500">Email</span>
                        <div
                          className={cn(
                            'flex items-center gap-2 rounded-xl border bg-zinc-950/60 px-3 transition-all',
                            focused === 'email'
                              ? 'border-emerald-500/50 ring-2 ring-emerald-500/20'
                              : 'border-white/8',
                          )}
                        >
                          <Mail size={16} className="shrink-0 text-zinc-600" />
                          <input
                            required
                            type="email"
                            autoComplete="username"
                            value={email}
                            onFocus={() => setFocused('email')}
                            onBlur={() => setFocused(null)}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@business.com"
                            className="w-full bg-transparent py-3 text-sm text-white outline-hidden placeholder:text-zinc-600"
                          />
                        </div>
                      </label>
                      <label className="block">
                        <span className="mb-1.5 block text-xs font-medium text-zinc-500">
                          Password
                        </span>
                        <div
                          className={cn(
                            'flex items-center gap-2 rounded-xl border bg-zinc-950/60 px-3 transition-all',
                            focused === 'password'
                              ? 'border-emerald-500/50 ring-2 ring-emerald-500/20'
                              : 'border-white/8',
                          )}
                        >
                          <Lock size={16} className="shrink-0 text-zinc-600" />
                          <input
                            required
                            type="password"
                            autoComplete="current-password"
                            value={password}
                            onFocus={() => setFocused('password')}
                            onBlur={() => setFocused(null)}
                            onChange={(e) => setPassword(e.target.value)}
                            minLength={8}
                            placeholder="••••••••"
                            className="w-full bg-transparent py-3 text-sm text-white outline-hidden placeholder:text-zinc-600"
                          />
                        </div>
                      </label>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="mobile-fields"
                      initial={{ opacity: 0, x: 12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -12 }}
                      transition={{ duration: 0.25, ease }}
                      className="space-y-4"
                    >
                      <label className="block">
                        <span className="mb-1.5 block text-xs font-medium text-zinc-500">
                          Mobile number
                        </span>
                        <div
                          className={cn(
                            'flex items-center gap-2 rounded-xl border bg-zinc-950/60 px-3 transition-all',
                            focused === 'mobile'
                              ? 'border-emerald-500/50 ring-2 ring-emerald-500/20'
                              : 'border-white/8',
                          )}
                        >
                          <Smartphone size={16} className="shrink-0 text-zinc-600" />
                          <input
                            required
                            inputMode="numeric"
                            autoComplete="tel"
                            value={mobile}
                            onFocus={() => setFocused('mobile')}
                            onBlur={() => setFocused(null)}
                            onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                            placeholder="10-digit mobile"
                            className="w-full bg-transparent py-3 text-sm text-white outline-hidden placeholder:text-zinc-600"
                          />
                        </div>
                      </label>
                      <label className="block">
                        <span className="mb-1.5 block text-xs font-medium text-zinc-500">MPIN</span>
                        <div
                          className={cn(
                            'flex items-center gap-2 rounded-xl border bg-zinc-950/60 px-3 transition-all',
                            focused === 'mpin'
                              ? 'border-emerald-500/50 ring-2 ring-emerald-500/20'
                              : 'border-white/8',
                          )}
                        >
                          <Lock size={16} className="shrink-0 text-zinc-600" />
                          <input
                            required
                            type="password"
                            inputMode="numeric"
                            autoComplete="current-password"
                            value={mpin}
                            onFocus={() => setFocused('mpin')}
                            onBlur={() => setFocused(null)}
                            onChange={(e) => setMpin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="4–6 digit MPIN"
                            className="w-full bg-transparent py-3 text-sm text-white outline-hidden placeholder:text-zinc-600"
                          />
                        </div>
                      </label>
                    </motion.div>
                  )}
                </AnimatePresence>

                <motion.button
                  type="submit"
                  disabled={loading}
                  whileHover={{ scale: loading ? 1 : 1.01 }}
                  whileTap={{ scale: loading ? 1 : 0.98 }}
                  className="group relative mt-2 flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-linear-to-r from-emerald-600 to-emerald-500 py-3.5 text-sm font-semibold text-white shadow-lg shadow-emerald-500/25 transition disabled:opacity-60"
                >
                  <span className="pointer-events-none absolute inset-0 -translate-x-full bg-linear-to-r from-transparent via-white/20 to-transparent transition group-hover:translate-x-full duration-700" />
                  {loading ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      Signing in…
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} />
                      Continue to dashboard
                      <ArrowRight size={16} className="transition group-hover:translate-x-0.5" />
                    </>
                  )}
                </motion.button>
              </form>

              <p className="mt-6 text-center text-2xs leading-relaxed text-zinc-600">
                Secured session · Auto-routes to your industry desk
              </p>
            </div>

            <p className="mt-6 text-center text-xs text-zinc-600 lg:hidden">
              <Link href="/platform" className="text-zinc-400 underline-offset-2 hover:text-zinc-200 hover:underline">
                Prefer quick MPIN on home page
              </Link>
            </p>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
