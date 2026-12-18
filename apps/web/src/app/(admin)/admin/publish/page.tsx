'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { adminApi } from '@/lib/api/admin';
import { formatInr } from '@/lib/utils';
import { ApiError } from '@/lib/api/client';

export default function AdminPublishPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [stock, setStock] = useState(20);

  const { data: erp, isLoading } = useQuery({
    queryKey: ['erp-products', search],
    queryFn: () => adminApi.erpProducts(search || undefined),
  });
  const { data: cats } = useQuery({
    queryKey: ['admin-categories'],
    queryFn: adminApi.categories,
  });

  const publish = useMutation({
    mutationFn: (body: {
      tenantProductId: string;
      tenantProductVariantId: string;
      categoryId: string;
      price?: number;
      stock: number;
    }) => adminApi.publishFromErp(body),
    onSuccess: () => {
      toast.success('Published to store');
      qc.invalidateQueries({ queryKey: ['erp-products'] });
      qc.invalidateQueries({ queryKey: ['admin-products'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Publish failed'),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl text-forest">Publish from ERP</h1>
        <p className="text-sm text-muted">Push tenant catalog items to the storefront</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search ERP products…"
          className="rounded-xl border border-forest/15 bg-white px-3 py-2 text-sm"
        />
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="rounded-xl border border-forest/15 bg-white px-3 py-2 text-sm"
        >
          <option value="">Store category…</option>
          {(cats?.categories ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <input
          type="number"
          value={stock}
          onChange={(e) => setStock(Number(e.target.value))}
          className="w-28 rounded-xl border border-forest/15 bg-white px-3 py-2 text-sm"
          placeholder="Stock"
        />
      </div>

      <div className="space-y-4">
        {isLoading && <p className="text-muted">Loading ERP catalog…</p>}
        {(erp?.products ?? []).map((p) => (
          <div key={p.id} className="rounded-2xl border border-forest/10 bg-white/60 p-4">
            <p className="font-medium">
              {p.name} <span className="text-xs text-muted">({p.code})</span>
            </p>
            <ul className="mt-3 space-y-2">
              {p.variants.map((v) => (
                <li
                  key={v.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-sand/80 px-3 py-2 text-sm"
                >
                  <div>
                    <p>{v.variantName}</p>
                    <p className="text-xs text-muted">
                      MRP {v.mrp != null ? formatInr(v.mrp) : '—'} · Sell{' '}
                      {v.sellingPrice != null ? formatInr(v.sellingPrice) : '—'}
                      {v.published ? ' · already published' : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!categoryId || publish.isPending}
                    onClick={() => {
                      if (!categoryId) {
                        toast.error('Select a store category first');
                        return;
                      }
                      publish.mutate({
                        tenantProductId: p.id,
                        tenantProductVariantId: v.id,
                        categoryId,
                        price: v.sellingPrice ?? v.mrp ?? undefined,
                        stock,
                      });
                    }}
                    className="rounded-full bg-forest px-4 py-1.5 text-xs font-semibold text-sand disabled:opacity-40"
                  >
                    {v.published ? 'Update' : 'Publish'}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {!isLoading && !erp?.products?.length && (
          <p className="py-10 text-center text-muted">No ERP products found for this tenant.</p>
        )}
      </div>
    </div>
  );
}
