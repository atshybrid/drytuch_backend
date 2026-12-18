'use client';

import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { platformApi } from '@/lib/api/platform';
import { ApiError } from '@/lib/api/client';

export default function PlansPage() {
  const qc = useQueryClient();
  const plansQ = useQuery({
    queryKey: ['sa-plans'],
    queryFn: () => platformApi.plans(),
  });
  const tenantsQ = useQuery({
    queryKey: ['sa-tenants'],
    queryFn: () => platformApi.tenants(),
  });

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    code: '',
    tier: 'STARTER',
    price: 999,
    description: '',
  });
  const [assign, setAssign] = useState({ tenantId: '', planId: '', status: 'TRIAL' });

  const create = useMutation({
    mutationFn: () =>
      platformApi.createPlan({
        name: form.name,
        code: form.code.toUpperCase().replace(/\s+/g, '_'),
        tier: form.tier,
        price: Number(form.price),
        description: form.description || undefined,
        features: [
          { feature: 'max_users', value: form.tier === 'ENTERPRISE' ? 'unlimited' : '10' },
        ],
      }),
    onSuccess: () => {
      toast.success('Plan created');
      setOpen(false);
      setForm({ name: '', code: '', tier: 'STARTER', price: 999, description: '' });
      qc.invalidateQueries({ queryKey: ['sa-plans'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const assignSub = useMutation({
    mutationFn: () =>
      platformApi.createSubscription({
        tenantId: assign.tenantId,
        planId: assign.planId,
        status: assign.status,
        startDate: new Date().toISOString(),
      }),
    onSuccess: () => {
      toast.success('Subscription assigned');
      setAssign({ tenantId: '', planId: '', status: 'TRIAL' });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Plans & billing</h1>
          <p className="mt-1 text-sm text-slate-500">
            Subscription tiers and assign plans to tenants.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white"
        >
          {open ? 'Cancel' : 'New plan'}
        </button>
      </div>

      {open && (
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            create.mutate();
          }}
          className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2"
        >
          <input
            required
            placeholder="Plan name"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            className="rounded-xl border border-slate-200 px-3 py-2.5"
          />
          <input
            required
            placeholder="Code"
            value={form.code}
            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
            className="rounded-xl border border-slate-200 px-3 py-2.5"
          />
          <select
            value={form.tier}
            onChange={(e) => setForm((f) => ({ ...f, tier: e.target.value }))}
            className="rounded-xl border border-slate-200 px-3 py-2.5"
          >
            {['STARTER', 'PROFESSIONAL', 'ENTERPRISE'].map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <input
            type="number"
            required
            placeholder="Price INR"
            value={form.price}
            onChange={(e) => setForm((f) => ({ ...f, price: Number(e.target.value) }))}
            className="rounded-xl border border-slate-200 px-3 py-2.5"
          />
          <input
            placeholder="Description"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            className="rounded-xl border border-slate-200 px-3 py-2.5 sm:col-span-2"
          />
          <button
            type="submit"
            disabled={create.isPending}
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white sm:col-span-2 disabled:opacity-50"
          >
            Create plan
          </button>
        </form>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        {(plansQ.data ?? []).map((p) => (
          <div
            key={p.id}
            className="rounded-2xl border border-slate-200 bg-white p-5"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              {p.tier}
            </p>
            <h2 className="mt-1 text-lg font-semibold text-slate-900">{p.name}</h2>
            <p className="mt-2 text-2xl font-semibold text-slate-900">
              ₹{p.price}
              <span className="text-sm font-normal text-slate-400">/{p.currency || 'INR'}</span>
            </p>
            <p className="mt-2 text-xs text-slate-500">{p.code}</p>
            {p.description ? (
              <p className="mt-2 text-sm text-slate-500">{p.description}</p>
            ) : null}
            {p.features?.length ? (
              <ul className="mt-3 space-y-1 text-xs text-slate-500">
                {p.features.map((f) => (
                  <li key={f.id || f.feature}>
                    {f.feature}: {f.value}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ))}
      </div>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-semibold text-slate-900">Assign subscription</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <select
            value={assign.tenantId}
            onChange={(e) => setAssign((a) => ({ ...a, tenantId: e.target.value }))}
            className="rounded-xl border border-slate-200 px-3 py-2.5"
          >
            <option value="">Tenant</option>
            {(tenantsQ.data?.data ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.businessName}
              </option>
            ))}
          </select>
          <select
            value={assign.planId}
            onChange={(e) => setAssign((a) => ({ ...a, planId: e.target.value }))}
            className="rounded-xl border border-slate-200 px-3 py-2.5"
          >
            <option value="">Plan</option>
            {(plansQ.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select
            value={assign.status}
            onChange={(e) => setAssign((a) => ({ ...a, status: e.target.value }))}
            className="rounded-xl border border-slate-200 px-3 py-2.5"
          >
            {['TRIAL', 'ACTIVE'].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          disabled={assignSub.isPending || !assign.tenantId || !assign.planId}
          onClick={() => assignSub.mutate()}
          className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          Assign plan
        </button>
      </section>
    </div>
  );
}
