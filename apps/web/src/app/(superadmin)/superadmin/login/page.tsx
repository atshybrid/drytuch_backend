'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  clearPlatformToken,
  platformApi,
  setPlatformTokens,
} from '@/lib/api/platform';
import { ApiError } from '@/lib/api/client';

type Mode = 'email' | 'mobile';

export default function SuperAdminLoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('email');
  const [email, setEmail] = useState('admin@gumasta.com');
  const [password, setPassword] = useState('SuperAdmin@123');
  const [mobile, setMobile] = useState('');
  const [mpin, setMpin] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res =
        mode === 'email'
          ? await platformApi.loginEmail(email.trim(), password)
          : await platformApi.loginMobile(mobile.trim(), mpin.trim());

      if (res.user.userType !== 'PLATFORM') {
        clearPlatformToken();
        toast.error(
          'This is Super Admin only. Tenant / store owners should sign in at the main login.',
        );
        router.replace('/login');
        return;
      }

      setPlatformTokens(res.accessToken, res.refreshToken);
      toast.success(`Welcome ${res.user.firstName ?? 'SuperAdmin'}`);
      router.replace('/superadmin');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-900 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl">
        <p className="text-2xl font-semibold text-slate-900">Gumasta</p>
        <h1 className="mt-1 text-lg text-slate-500">SuperAdmin login</h1>
        <p className="mt-2 text-xs text-slate-400">
          Platform operators only. Store / salon tenants use{' '}
          <Link href="/login" className="font-semibold text-slate-700 underline">
            /login
          </Link>
          .
        </p>

        <div className="mt-6 flex gap-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setMode('email')}
            className={`flex-1 rounded-lg py-2 text-sm font-medium ${
              mode === 'email' ? 'bg-white text-slate-900 shadow' : 'text-slate-500'
            }`}
          >
            Email
          </button>
          <button
            type="button"
            onClick={() => setMode('mobile')}
            className={`flex-1 rounded-lg py-2 text-sm font-medium ${
              mode === 'mobile' ? 'bg-white text-slate-900 shadow' : 'text-slate-500'
            }`}
          >
            Mobile + MPIN
          </button>
        </div>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          {mode === 'email' ? (
            <>
              <label className="block text-sm">
                <span className="mb-1.5 block text-slate-500">Email</span>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-hidden ring-slate-300 focus:ring-2"
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block text-slate-500">Password</span>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-hidden ring-slate-300 focus:ring-2"
                />
              </label>
            </>
          ) : (
            <>
              <label className="block text-sm">
                <span className="mb-1.5 block text-slate-500">Mobile</span>
                <input
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  pattern="[6-9][0-9]{9}"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-hidden ring-slate-300 focus:ring-2"
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block text-slate-500">MPIN</span>
                <input
                  required
                  type="password"
                  value={mpin}
                  onChange={(e) => setMpin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  pattern="[0-9]{4,6}"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-hidden ring-slate-300 focus:ring-2"
                />
              </label>
            </>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}
