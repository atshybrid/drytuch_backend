'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { platformApi } from '@/lib/api/platform';
import { ApiError } from '@/lib/api/client';

export default function CatalogPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'pending' | 'all'>('pending');
  const [search, setSearch] = useState('');

  const pendingQ = useQuery({
    queryKey: ['sa-pending-products'],
    queryFn: () => platformApi.pendingGlobalProducts(),
  });
  const allQ = useQuery({
    queryKey: ['sa-global-products', search],
    queryFn: () => platformApi.globalProducts({ search: search || undefined }),
    enabled: tab === 'all',
  });

  const approve = useMutation({
    mutationFn: (id: string) => platformApi.approveGlobalProduct(id),
    onSuccess: () => {
      toast.success('Approved');
      qc.invalidateQueries({ queryKey: ['sa-pending-products'] });
      qc.invalidateQueries({ queryKey: ['sa-global-products'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const reject = useMutation({
    mutationFn: (id: string) =>
      platformApi.rejectGlobalProduct(id, 'Rejected by SuperAdmin'),
    onSuccess: () => {
      toast.success('Rejected');
      qc.invalidateQueries({ queryKey: ['sa-pending-products'] });
      qc.invalidateQueries({ queryKey: ['sa-global-products'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const rows =
    tab === 'pending' ? pendingQ.data?.data ?? [] : allQ.data?.data ?? [];
  const loading = tab === 'pending' ? pendingQ.isLoading : allQ.isLoading;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Global catalog</h1>
        <p className="mt-1 text-sm text-slate-500">
          Cross-industry product master — approve submissions and browse catalog.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab('pending')}
          className={`rounded-xl px-4 py-2 text-sm font-medium ${
            tab === 'pending'
              ? 'bg-slate-900 text-white'
              : 'border border-slate-200 bg-white text-slate-700'
          }`}
        >
          Pending ({pendingQ.data?.data?.length ?? 0})
        </button>
        <button
          type="button"
          onClick={() => setTab('all')}
          className={`rounded-xl px-4 py-2 text-sm font-medium ${
            tab === 'all'
              ? 'bg-slate-900 text-white'
              : 'border border-slate-200 bg-white text-slate-700'
          }`}
        >
          All products
        </button>
        {tab === 'all' ? (
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search…"
            className="ml-auto w-full max-w-xs rounded-xl border border-slate-200 px-3 py-2 text-sm sm:w-auto"
          />
        ) : null}
      </div>

      {loading ? (
        <p className="text-slate-500">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="text-slate-500">No products in this list.</p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <ul className="divide-y divide-slate-100">
            {rows.map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-900">{p.name}</p>
                  <p className="text-sm text-slate-500">
                    {p.industry?.name ?? '—'}
                    {p.brand?.name ? ` · ${p.brand.name}` : ''}
                    {p.code ? ` · ${p.code}` : ''}
                  </p>
                </div>
                {tab === 'pending' ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={approve.isPending}
                      onClick={() => approve.mutate(p.id)}
                      className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={reject.isPending}
                      onClick={() => reject.mutate(p.id)}
                      className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>
                ) : (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-2xs font-semibold uppercase text-slate-600">
                    {p.approvedAt ? 'Approved' : p.status ?? '—'}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
