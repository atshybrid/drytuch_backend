'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Mail, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { platformApi } from '@/lib/api/platform';
import { ApiError } from '@/lib/api/client';
import { persistPortalSession, routeAfterLogin } from '@/lib/portal-routing';
import { cn } from '@/lib/utils';

type Mode = 'mobile' | 'email';

type PortalSignInProps = {
  className?: string;
  defaultMode?: Mode;
  compact?: boolean;
};

export function PortalSignIn({ className, defaultMode = 'mobile', compact }: PortalSignInProps) {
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
      className={cn(
        'rounded-[1.75rem] border border-white/60 bg-white/95 p-6 shadow-[0_24px_64px_-24px_rgba(42,28,18,0.35)] backdrop-blur-xl sm:p-8',
        className,
      )}
    >
      <p className="text-caption font-semibold uppercase tracking-[0.2em] text-[#b08d3c]">
        Sign in
      </p>
      <h2 className={cn('mt-1 font-display font-semibold text-[#2a1c12]', compact ? 'text-xl' : 'text-2xl sm:text-3xl')}>
        Open your desk
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-[#6b5a4a]">
        Mobile + MPIN for staff · Email for owners. We route you to cafe, salon, store, or workspace.
      </p>

      <div className="mt-5 grid grid-cols-2 gap-1 rounded-full bg-[#efe6d8] p-1">
        <button
          type="button"
          onClick={() => setMode('mobile')}
          className={cn(
            'inline-flex items-center justify-center gap-1.5 rounded-full py-2.5 text-sm font-semibold transition',
            mode === 'mobile' ? 'bg-[#2a1c12] text-[#f4efe6] shadow-sm' : 'text-[#2a1c12]/70',
          )}
        >
          <Smartphone size={15} />
          Mobile
        </button>
        <button
          type="button"
          onClick={() => setMode('email')}
          className={cn(
            'inline-flex items-center justify-center gap-1.5 rounded-full py-2.5 text-sm font-semibold transition',
            mode === 'email' ? 'bg-[#2a1c12] text-[#f4efe6] shadow-sm' : 'text-[#2a1c12]/70',
          )}
        >
          <Mail size={15} />
          Email
        </button>
      </div>

      <form onSubmit={onSubmit} className="mt-5 space-y-3.5">
        {mode === 'mobile' ? (
          <>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6b5a4a]">
                Mobile
              </span>
              <input
                required
                inputMode="numeric"
                autoComplete="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="10-digit mobile"
                className="w-full rounded-2xl border border-[#2a1c12]/10 bg-[#faf8f5] px-4 py-3 text-[#2a1c12] outline-hidden ring-[#b08d3c]/30 focus:border-[#b08d3c]/50 focus:ring-2"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6b5a4a]">
                MPIN
              </span>
              <input
                required
                type="password"
                inputMode="numeric"
                autoComplete="current-password"
                value={mpin}
                onChange={(e) => setMpin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="4–6 digit MPIN"
                className="w-full rounded-2xl border border-[#2a1c12]/10 bg-[#faf8f5] px-4 py-3 text-[#2a1c12] outline-hidden ring-[#b08d3c]/30 focus:border-[#b08d3c]/50 focus:ring-2"
              />
            </label>
          </>
        ) : (
          <>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6b5a4a]">
                Email
              </span>
              <input
                required
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@business.com"
                className="w-full rounded-2xl border border-[#2a1c12]/10 bg-[#faf8f5] px-4 py-3 text-[#2a1c12] outline-hidden ring-[#b08d3c]/30 focus:border-[#b08d3c]/50 focus:ring-2"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6b5a4a]">
                Password
              </span>
              <input
                required
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                placeholder="Your password"
                className="w-full rounded-2xl border border-[#2a1c12]/10 bg-[#faf8f5] px-4 py-3 text-[#2a1c12] outline-hidden ring-[#b08d3c]/30 focus:border-[#b08d3c]/50 focus:ring-2"
              />
            </label>
          </>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-1 flex w-full items-center justify-center gap-2 rounded-full bg-[#2a1c12] py-3.5 text-sm font-semibold text-[#f4efe6] shadow-lg transition hover:bg-[#1a120c] disabled:opacity-50"
        >
          <KeyRound size={16} />
          {loading ? 'Signing in…' : 'Sign in & open dashboard'}
        </button>
      </form>
    </div>
  );
}
