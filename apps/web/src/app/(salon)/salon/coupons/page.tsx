'use client';

import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { salonApi } from '@/lib/api/salon';
import { SalonCard, SalonPageHeader, SalonTouchButton, SalonTouchInput } from '@/components/salon/salon-ui';

export default function SalonCouponsPage() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['salon-coupons'], queryFn: salonApi.coupons });
  const [form, setForm] = useState({
    code: '',
    name: '',
    type: 'PERCENT' as 'FLAT' | 'PERCENT',
    value: 10,
    minBill: 500,
    maxDiscount: 500,
  });

  const create = useMutation({
    mutationFn: () =>
      salonApi.createCoupon({
        ...form,
        code: form.code.toUpperCase(),
        maxDiscount: form.type === 'PERCENT' ? form.maxDiscount : undefined,
      }),
    onSuccess: () => {
      toast.success('Coupon created');
      qc.invalidateQueries({ queryKey: ['salon-coupons'] });
      setForm({ code: '', name: '', type: 'PERCENT', value: 10, minBill: 500, maxDiscount: 500 });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.code || !form.name) {
      toast.error('Code and name required');
      return;
    }
    create.mutate();
  }

  return (
    <div className="space-y-6">
      <SalonPageHeader
        eyebrow="Promotions"
        title="Coupons & discounts"
        subtitle="Flat or % off — apply at billing checkout"
      />

      <SalonCard>
        <form onSubmit={onSubmit} className="grid gap-3 md:grid-cols-2">
          <label className="text-xs uppercase tracking-wide text-[#5C6B63]">
            Code
            <SalonTouchInput
              className="mt-1 normal-case"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              placeholder="GLOW10"
            />
          </label>
          <label className="text-xs uppercase tracking-wide text-[#5C6B63]">
            Name
            <SalonTouchInput
              className="mt-1 normal-case"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="10% off"
            />
          </label>
          <label className="text-xs uppercase tracking-wide text-[#5C6B63]">
            Type
            <select
              className="salon-touch-input mt-1 w-full normal-case"
              value={form.type}
              onChange={(e) =>
                setForm({ ...form, type: e.target.value as 'FLAT' | 'PERCENT' })
              }
            >
              <option value="PERCENT">Percent</option>
              <option value="FLAT">Flat ₹</option>
            </select>
          </label>
          <label className="text-xs uppercase tracking-wide text-[#5C6B63]">
            Value
            <SalonTouchInput
              type="number"
              className="mt-1 normal-case"
              value={form.value}
              onChange={(e) => setForm({ ...form, value: Number(e.target.value) })}
            />
          </label>
          <label className="text-xs uppercase tracking-wide text-[#5C6B63]">
            Min bill (₹)
            <SalonTouchInput
              type="number"
              className="mt-1 normal-case"
              value={form.minBill}
              onChange={(e) => setForm({ ...form, minBill: Number(e.target.value) })}
            />
          </label>
          {form.type === 'PERCENT' && (
            <label className="text-xs uppercase tracking-wide text-[#5C6B63]">
              Max discount (₹)
              <SalonTouchInput
                type="number"
                className="mt-1 normal-case"
                value={form.maxDiscount}
                onChange={(e) => setForm({ ...form, maxDiscount: Number(e.target.value) })}
              />
            </label>
          )}
          <div className="md:col-span-2">
            <SalonTouchButton type="submit" disabled={create.isPending}>
              {create.isPending ? 'Saving…' : 'Create coupon'}
            </SalonTouchButton>
          </div>
        </form>
      </SalonCard>

      <SalonCard>
        <h2 className="mb-3 font-semibold text-[#1F4D3A]">Active coupons</h2>
        <ul className="divide-y divide-[#1F4D3A]/10">
          {(data?.coupons ?? []).map((c) => (
            <li key={String(c.id)} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
              <div>
                <span className="font-mono font-semibold text-[#1F4D3A]">{String(c.code)}</span>
                <span className="ml-2 text-[#5C6B63]">{String(c.name)}</span>
              </div>
              <div className="text-[#5C6B63]">
                {String(c.type) === 'PERCENT'
                  ? `${Number(c.value)}% off`
                  : `₹${Number(c.value)} off`}
                {' · '}min ₹{Number(c.minBill)}
                {' · '}used {Number(c.usedCount)}
                {c.isActive === false && ' · inactive'}
              </div>
            </li>
          ))}
          {!(data?.coupons ?? []).length && (
            <p className="py-4 text-sm text-[#5C6B63]">No coupons — seed creates GLOW10 for demo.</p>
          )}
        </ul>
      </SalonCard>
    </div>
  );
}
