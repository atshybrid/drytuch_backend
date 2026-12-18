'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Loader2, Lock, Mail, Smartphone, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { platformApi } from '@/lib/api/platform';
import { ApiError } from '@/lib/api/client';
import {
  clearAllProductSessions,
  persistPortalSession,
  routeAfterLogin,
} from '@/lib/portal-routing';
import { cn } from '@/lib/utils';

type Mode = 'email' | 'mobile';

type PlatformSignInCardProps = {
  className?: string;
  defaultMode?: Mode;
  id?: string;
};

export function PlatformSignInCard({
  className,
  defaultMode = 'mobile',
  id,
}: PlatformSignInCardProps) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(defaultMode);
  const [mobile, setMobile] = useState('');
  const [mpin, setMpin] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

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

  return (
    <div
      id={id}
      className={cn(
        'relative scroll-mt-24 overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/80 p-6 shadow-[0_0_0_1px_rgba(255,255,255,0.03),0_32px_64px_-24px_rgba(0,0,0,0.8)] backdrop-blur-xl sm:p-8',
        className,
      )}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-white/25 to-transparent" aria-hidden />

      <div className="flex items-center gap-3">
        <motion.div
          whileHover={{ rotate: 8, scale: 1.05 }}
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-linear-to-br from-emerald-500 to-emerald-700 text-lg font-bold text-white shadow-lg shadow-emerald-500/25"
        >
          G
        </motion.div>
        <div>
          <p className="font-display text-lg font-semibold text-white">Quick desk access</p>
          <p className="text-xs text-zinc-500">
            <strong className="font-medium text-zinc-400">Portal login:</strong> mobile + MPIN — we
            detect tenant &amp; industry (cafe, store, mfg…).{' '}
            <strong className="font-medium text-zinc-400">Owner:</strong> email + password → Super
            Admin or tenant admin.
          </p>
        </div>
      </div>

      <div className="relative mt-6 grid grid-cols-2 gap-1 rounded-2xl bg-zinc-950/80 p-1 ring-1 ring-white/5">
        {(['mobile', 'email'] as const).map((m) => (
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
                layoutId="platform-signin-pill"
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
              transition={{ duration: 0.25 }}
              className="space-y-4"
            >
              <Field label="Email" icon={Mail}>
                <input
                  required
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@business.com"
                  className="w-full bg-transparent py-3 text-sm text-white outline-hidden placeholder:text-zinc-600"
                />
              </Field>
              <Field label="Password" icon={Lock}>
                <input
                  required
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={8}
                  placeholder="••••••••"
                  className="w-full bg-transparent py-3 text-sm text-white outline-hidden placeholder:text-zinc-600"
                />
              </Field>
            </motion.div>
          ) : (
            <motion.div
              key="mobile-fields"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.25 }}
              className="space-y-4"
            >
              <Field label="Mobile number" icon={Smartphone}>
                <input
                  required
                  inputMode="numeric"
                  autoComplete="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="10-digit mobile"
                  className="w-full bg-transparent py-3 text-sm text-white outline-hidden placeholder:text-zinc-600"
                />
              </Field>
              <Field label="MPIN" icon={Lock}>
                <input
                  required
                  type="password"
                  inputMode="numeric"
                  autoComplete="current-password"
                  value={mpin}
                  onChange={(e) => setMpin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="4–6 digit MPIN"
                  className="w-full bg-transparent py-3 text-sm text-white outline-hidden placeholder:text-zinc-600"
                />
              </Field>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.button
          type="submit"
          disabled={loading}
          whileHover={{ scale: loading ? 1 : 1.01 }}
          whileTap={{ scale: loading ? 1 : 0.98 }}
          className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-linear-to-r from-emerald-600 to-emerald-500 py-3.5 text-sm font-semibold text-white shadow-lg shadow-emerald-500/25 disabled:opacity-60"
        >
          <span className="pointer-events-none absolute inset-0 -translate-x-full bg-linear-to-r from-transparent via-white/20 to-transparent transition duration-700 group-hover:translate-x-full" />
          {loading ? (
            <>
              <Loader2 size={18} className="animate-spin" />
              Opening desk…
            </>
          ) : (
            <>
              <Sparkles size={16} />
              Go to my dashboard
              <ArrowRight size={16} className="transition group-hover:translate-x-0.5" />
            </>
          )}
        </motion.button>
      </form>

      <p className="mt-4 text-[11px] leading-relaxed text-zinc-500 border-t border-white/5 pt-3">
        <span className="text-zinc-400">Manufacturing (Vedic Hivery):</span> mobile{' '}
        <span className="font-mono text-zinc-400">9876543210</span> · MPIN{' '}
        <span className="font-mono text-zinc-400">3210</span>
        <br />
        <span className="text-zinc-400">Store (Drytuch):</span> mobile{' '}
        <span className="font-mono text-zinc-400">8282868389</span> · MPIN{' '}
        <span className="font-mono text-zinc-400">1947</span>
      </p>
    </div>
  );
}

function Field({
  label,
  icon: Icon,
  children,
}: {
  label: string;
  icon: typeof Mail;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-zinc-500">{label}</span>
      <div className="flex items-center gap-2 rounded-xl border border-white/8 bg-zinc-950/60 px-3 transition-all focus-within:border-emerald-500/50 focus-within:ring-2 focus-within:ring-emerald-500/20">
        <Icon size={16} className="shrink-0 text-zinc-600" />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </label>
  );
}
