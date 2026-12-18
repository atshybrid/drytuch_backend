'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Ticket } from 'lucide-react';
import { adminApi } from '@/lib/api/admin';
import { ApiError } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import {
  AdminEditorSheet,
  AdminListHeader,
  FieldLabel,
  inputCls,
} from '@/components/admin/admin-editor-sheet';

type Coupon = {
  id: string;
  code: string;
  type: 'PERCENT' | 'FIXED';
  value: number;
  minOrderAmount: number | null;
  maxDiscount: number | null;
  usageLimit: number | null;
  usedCount: number;
  endsAt: string | null;
  active: boolean;
};

type CouponForm = {
  code: string;
  type: 'PERCENT' | 'FIXED';
  value: string;
  minOrderAmount: string;
  maxDiscount: string;
  usageLimit: string;
  endsAt: string;
  active: boolean;
};

const empty: CouponForm = {
  code: '',
  type: 'PERCENT',
  value: '10',
  minOrderAmount: '',
  maxDiscount: '',
  usageLimit: '',
  endsAt: '',
  active: true,
};

const num = (v: unknown) => (v == null || v === '' ? null : Number(v));
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

function toCoupon(c: Record<string, unknown>): Coupon {
  return {
    id: String(c.id),
    code: String(c.code),
    type: c.type === 'FIXED' ? 'FIXED' : 'PERCENT',
    value: Number(c.value) || 0,
    minOrderAmount: num(c.minOrderAmount),
    maxDiscount: num(c.maxDiscount),
    usageLimit: num(c.usageLimit),
    usedCount: Number(c.usedCount) || 0,
    endsAt: c.endsAt ? String(c.endsAt) : null,
    active: c.active !== false,
  };
}

/** "10% off on orders above ₹299 (up to ₹200)" — what the customer gets, in words. */
function describe(c: {
  type: string;
  value: number;
  minOrderAmount: number | null;
  maxDiscount: number | null;
}) {
  const off = c.type === 'FIXED' ? `${inr(c.value)} off` : `${c.value}% off`;
  const min = c.minOrderAmount ? ` on orders above ${inr(c.minOrderAmount)}` : ' on any order';
  const cap = c.type === 'PERCENT' && c.maxDiscount ? ` (up to ${inr(c.maxDiscount)})` : '';
  return off + min + cap;
}

function status(c: Coupon): { label: string; cls: string } {
  if (!c.active) return { label: 'Paused', cls: 'bg-slate-100 text-slate-600' };
  if (c.endsAt && new Date(c.endsAt) < new Date())
    return { label: 'Expired', cls: 'bg-slate-100 text-slate-600' };
  if (c.usageLimit && c.usedCount >= c.usageLimit)
    return { label: 'Used up', cls: 'bg-amber-100 text-amber-900' };
  return { label: 'Live', cls: 'bg-emerald-100 text-emerald-900' };
}

export default function AdminCouponsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<CouponForm>(empty);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-coupons'],
    queryFn: adminApi.coupons,
  });
  const coupons = (data?.coupons ?? []).map(toCoupon);
  const live = coupons.filter((c) => status(c).label === 'Live').length;

  const save = useMutation({
    mutationFn: () => {
      const body = {
        code: form.code.trim().toUpperCase(),
        type: form.type,
        value: Number(form.value),
        minOrderAmount: num(form.minOrderAmount),
        maxDiscount: form.type === 'PERCENT' ? num(form.maxDiscount) : null,
        usageLimit: num(form.usageLimit),
        endsAt: form.endsAt ? new Date(`${form.endsAt}T23:59:59`).toISOString() : null,
        active: form.active,
      };
      return editId ? adminApi.updateCoupon(editId, body) : adminApi.createCoupon(body);
    },
    onSuccess: () => {
      toast.success(editId ? 'Coupon saved' : 'Coupon created');
      qc.invalidateQueries({ queryKey: ['admin-coupons'] });
      close();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not save coupon'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => adminApi.deleteCoupon(id),
    onSuccess: () => {
      toast.success('Coupon deleted');
      qc.invalidateQueries({ queryKey: ['admin-coupons'] });
      close();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not delete coupon'),
  });

  function close() {
    setOpen(false);
    setEditId(null);
    setForm(empty);
  }

  function startEdit(c: Coupon) {
    setEditId(c.id);
    setForm({
      code: c.code,
      type: c.type,
      value: String(c.value),
      minOrderAmount: c.minOrderAmount != null ? String(c.minOrderAmount) : '',
      maxDiscount: c.maxDiscount != null ? String(c.maxDiscount) : '',
      usageLimit: c.usageLimit != null ? String(c.usageLimit) : '',
      endsAt: c.endsAt ? c.endsAt.slice(0, 10) : '',
      active: c.active,
    });
    setOpen(true);
  }

  function onSubmit() {
    if (!form.code.trim()) return toast.error('Enter a coupon code');
    const v = Number(form.value);
    if (!(v > 0)) return toast.error('Enter the discount amount');
    if (form.type === 'PERCENT' && v > 90)
      return toast.error('Percent discount must be 90 or less');
    save.mutate();
  }

  const preview = describe({
    type: form.type,
    value: Number(form.value) || 0,
    minOrderAmount: num(form.minOrderAmount),
    maxDiscount: num(form.maxDiscount),
  });

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <AdminListHeader
        title="Coupons"
        subtitle={
          coupons.length
            ? `${live} live · customers type the code at checkout`
            : 'Discount codes for checkout'
        }
        addLabel="New coupon"
        onAdd={() => {
          setEditId(null);
          setForm(empty);
          setOpen(true);
        }}
      />

      <ul className="adm-group mb-24 min-[981px]:mb-0">
        {isLoading ? (
          <li className="px-4 py-8 text-center text-sm text-muted">Loading coupons…</li>
        ) : null}
        {!isLoading && coupons.length === 0 ? (
          <li className="px-4 py-10 text-center text-sm text-muted">
            No coupons yet. Create one like WELCOME10 to give first-time buyers a discount.
          </li>
        ) : null}
        {coupons.map((c) => {
          const st = status(c);
          return (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => startEdit(c)}
                className="adm-row w-full text-left"
              >
                <span className="adm-row-icon">
                  <Ticket size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-bold tracking-wide">{c.code}</span>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2 py-0.5 text-[0.68rem] font-semibold',
                        st.cls,
                      )}
                    >
                      {st.label}
                    </span>
                  </span>
                  <span className="block truncate text-[0.78rem] text-[var(--nc-ink-soft)]">
                    {describe(c)}
                  </span>
                  <span className="block text-[0.72rem] text-[var(--nc-ink-soft)]">
                    Used {c.usedCount}
                    {c.usageLimit ? ` of ${c.usageLimit}` : ''} time{c.usedCount === 1 ? '' : 's'}
                    {c.endsAt
                      ? ` · ends ${new Date(c.endsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`
                      : ''}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <AdminEditorSheet
        open={open}
        title={editId ? 'Edit coupon' : 'New coupon'}
        onClose={close}
        onSubmit={onSubmit}
        saving={save.isPending}
      >
        <div className="rounded-xl bg-[var(--nc-ink)] px-4 py-3 text-[var(--nc-paper)]">
          <p className="text-[0.7rem] opacity-70">Customers get</p>
          <p className="font-semibold">{preview}</p>
        </div>

        <FieldLabel label="Code" hint="Letters and numbers, e.g. WELCOME10">
          <input
            required
            value={form.code}
            onChange={(e) =>
              setForm({ ...form, code: e.target.value.toUpperCase().replace(/\s/g, '') })
            }
            className={cn(inputCls, 'font-bold tracking-wide')}
            maxLength={50}
            autoCapitalize="characters"
          />
        </FieldLabel>

        <div>
          <span className="mb-1 block text-sm font-medium">Discount type</span>
          <div
            className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--nc-paper)] p-1"
            role="radiogroup"
          >
            {(
              [
                ['PERCENT', '% off'],
                ['FIXED', '₹ off'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={form.type === id}
                onClick={() => setForm({ ...form, type: id })}
                className={cn(
                  'rounded-lg py-2 text-sm font-semibold',
                  form.type === id ? 'bg-[var(--nc-panel)] shadow-sm' : 'text-[var(--nc-ink-soft)]',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <FieldLabel label={form.type === 'PERCENT' ? 'Percent off' : 'Amount off (₹)'}>
            <input
              type="number"
              inputMode="decimal"
              min={1}
              value={form.value}
              onChange={(e) => setForm({ ...form, value: e.target.value })}
              className={inputCls}
            />
          </FieldLabel>
          <FieldLabel label="Minimum order (₹)">
            <input
              type="number"
              inputMode="decimal"
              min={0}
              placeholder="None"
              value={form.minOrderAmount}
              onChange={(e) => setForm({ ...form, minOrderAmount: e.target.value })}
              className={inputCls}
            />
          </FieldLabel>
          {form.type === 'PERCENT' ? (
            <FieldLabel label="Max discount (₹)">
              <input
                type="number"
                inputMode="decimal"
                min={0}
                placeholder="No limit"
                value={form.maxDiscount}
                onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })}
                className={inputCls}
              />
            </FieldLabel>
          ) : null}
          <FieldLabel label="Times it can be used">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              placeholder="No limit"
              value={form.usageLimit}
              onChange={(e) => setForm({ ...form, usageLimit: e.target.value })}
              className={inputCls}
            />
          </FieldLabel>
          <FieldLabel label="Last day">
            <input
              type="date"
              value={form.endsAt}
              onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
              className={inputCls}
            />
          </FieldLabel>
        </div>

        <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--nc-panel)] px-3 py-3 text-sm">
          <span>
            <span className="block font-medium">Coupon is on</span>
            <span className="text-xs text-muted">Turn off to pause it without deleting</span>
          </span>
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={form.active}
            onChange={(e) => setForm({ ...form, active: e.target.checked })}
          />
        </label>

        {editId ? (
          <button
            type="button"
            disabled={remove.isPending}
            onClick={() =>
              confirm(`Delete coupon ${form.code}? This cannot be undone.`) && remove.mutate(editId)
            }
            className="w-full rounded-full border border-danger/30 py-2.5 text-sm font-semibold text-danger"
          >
            {remove.isPending ? 'Deleting…' : 'Delete coupon'}
          </button>
        ) : null}
      </AdminEditorSheet>
    </div>
  );
}
