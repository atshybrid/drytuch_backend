'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { supplierApi, setSupplierToken } from '@/lib/api/supplier';
import { ApiError } from '@/lib/api/client';

export default function SupplierLoginPage() {
  const router = useRouter();
  const [mobile, setMobile] = useState('');
  const [mpin, setMpin] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await supplierApi.login(mobile.trim(), mpin.trim());
      setSupplierToken(res.token);
      toast.success(`Welcome, ${res.supplier.name}`);
      router.replace('/supplier/orders');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-forest-deep px-4">
      <div className="w-full max-w-md rounded-3xl bg-sand p-8 shadow-2xl">
        <p className="text-xs font-semibold uppercase tracking-caps text-leaf">
          Dropship partner
        </p>
        <h1 className="mt-1 font-display text-3xl text-forest">Supplier login</h1>
        <p className="mt-1 text-sm text-muted">
          Mobile + PIN from the store admin. View paid orders to pack & handover.
        </p>
        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <label className="block text-sm">
            <span className="mb-1 block text-muted">Mobile</span>
            <input
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              className="w-full rounded-xl border border-forest/15 bg-white px-3 py-2.5"
              inputMode="numeric"
              required
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted">PIN</span>
            <input
              type="password"
              value={mpin}
              onChange={(e) => setMpin(e.target.value)}
              className="w-full rounded-xl border border-forest/15 bg-white px-3 py-2.5"
              inputMode="numeric"
              required
            />
          </label>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-forest py-3 text-sm font-semibold text-sand"
          >
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}
