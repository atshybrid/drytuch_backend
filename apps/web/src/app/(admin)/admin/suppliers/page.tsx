'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { adminApi } from '@/lib/api/admin';
import { ApiError } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import { ChevronRight, Store } from 'lucide-react';
import {
  AdminEditorSheet,
  AdminListHeader,
  FieldLabel,
  inputCls,
} from '@/components/admin/admin-editor-sheet';

type SupplierRow = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  pickupLocationId: string | null;
  loginMobile: string;
  notifyWhatsApp: boolean;
  notes: string | null;
  active: boolean;
  productCount: number;
  hasLogin: boolean;
  pickupLocation: {
    id: string;
    name: string;
    city: string;
    pincode: string;
  } | null;
};

const emptyForm = {
  name: '',
  phone: '',
  email: '',
  pickupLocationId: '',
  loginMobile: '',
  loginPin: '',
  notifyWhatsApp: true,
  notes: '',
  active: true,
};

export default function AdminSuppliersPage() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<SupplierRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [open, setOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-suppliers'],
    queryFn: adminApi.suppliers,
  });

  const { data: locData } = useQuery({
    queryKey: ['admin-delhivery-locations'],
    queryFn: adminApi.delhiveryLocations,
  });

  const save = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        pickupLocationId: form.pickupLocationId || null,
        loginMobile: form.loginMobile.trim() || undefined,
        notifyWhatsApp: form.notifyWhatsApp,
        notes: form.notes.trim() || undefined,
        active: form.active,
      };
      if (form.loginPin.trim()) body.loginPin = form.loginPin.trim();
      if (editing) return adminApi.updateSupplier(editing.id, body);
      if (!form.loginPin.trim()) {
        throw new ApiError(400, 'Set a 4–6 digit PIN for supplier login');
      }
      body.loginPin = form.loginPin.trim();
      return adminApi.createSupplier(body);
    },
    onSuccess: () => {
      toast.success(editing ? 'Supplier updated' : 'Supplier added');
      qc.invalidateQueries({ queryKey: ['admin-suppliers'] });
      close();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => adminApi.deleteSupplier(id),
    onSuccess: () => {
      toast.success('Supplier removed');
      qc.invalidateQueries({ queryKey: ['admin-suppliers'] });
      close();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Delete failed'),
  });

  function close() {
    setOpen(false);
    setEditing(null);
    setForm(emptyForm);
  }

  function startEdit(row: SupplierRow) {
    setOpen(true);
    setEditing(row);
    setForm({
      name: row.name,
      phone: row.phone,
      email: row.email ?? '',
      pickupLocationId: row.pickupLocationId ?? '',
      loginMobile: row.loginMobile,
      loginPin: '',
      notifyWhatsApp: row.notifyWhatsApp,
      notes: row.notes ?? '',
      active: row.active,
    });
  }

  const suppliers = data?.suppliers ?? [];
  const locations = locData?.locations ?? [];

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <AdminListHeader
        title="Suppliers"
        subtitle="Vendors who pack and ship some of your products for you"
        addLabel="Add supplier"
        onAdd={() => {
          setEditing(null);
          setForm(emptyForm);
          setOpen(true);
        }}
      />

      <ul className="adm-group mb-24 min-[981px]:mb-0">
        {isLoading ? (
          <li className="px-4 py-8 text-center text-sm text-muted">Loading suppliers…</li>
        ) : null}
        {!isLoading && suppliers.length === 0 ? (
          <li className="px-4 py-10 text-center text-sm text-muted">
            No suppliers yet. Add one if another shop ships some products for you.
          </li>
        ) : null}
        {suppliers.map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => startEdit(s)} className="adm-row w-full text-left">
              <span className="adm-row-icon">
                <Store size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate font-semibold">{s.name}</span>
                  {!s.active ? (
                    <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[0.68rem] font-semibold text-slate-600">
                      Paused
                    </span>
                  ) : null}
                </span>
                <span className="block truncate text-[0.76rem] text-[var(--nc-ink-soft)]">
                  {s.productCount} product{s.productCount === 1 ? '' : 's'} · {s.phone}
                </span>
                <span className="block truncate text-[0.72rem] text-[var(--nc-ink-soft)]">
                  {s.pickupLocation
                    ? `Picks up from ${s.pickupLocation.name}`
                    : 'No pickup address yet'}
                  {s.hasLogin ? ' · can log in' : ''}
                </span>
              </span>
              <ChevronRight size={16} className="shrink-0 text-[var(--nc-ink-soft)]" />
            </button>
          </li>
        ))}
      </ul>

      <AdminEditorSheet
        open={open}
        title={editing ? editing.name : 'New supplier'}
        onClose={close}
        onSubmit={() => save.mutate()}
        saving={save.isPending}
      >
        <FieldLabel label="Name">
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className={inputCls}
          />
        </FieldLabel>
        <FieldLabel label="WhatsApp number" hint="New orders for their products go here">
          <input
            required
            type="tel"
            inputMode="tel"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className={inputCls}
          />
        </FieldLabel>
        <FieldLabel label="Email (optional)">
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className={inputCls}
          />
        </FieldLabel>
        <FieldLabel label="Pickup address" hint="Where Delhivery collects their parcels">
          <select
            value={form.pickupLocationId}
            onChange={(e) => setForm({ ...form, pickupLocationId: e.target.value })}
            className={inputCls}
          >
            <option value="">Not set</option>
            {locations.map((loc) => (
              <option key={String(loc.id)} value={String(loc.id)}>
                {String(loc.name)} · {String(loc.city ?? '')} {String(loc.pincode ?? '')}
              </option>
            ))}
          </select>
        </FieldLabel>

        <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--nc-panel)] px-3 py-3 text-sm">
          <span>
            <span className="block font-medium">WhatsApp them for each paid order</span>
          </span>
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={form.notifyWhatsApp}
            onChange={(e) => setForm({ ...form, notifyWhatsApp: e.target.checked })}
          />
        </label>

        <div className="space-y-3 rounded-xl border border-[var(--nc-line)] bg-[var(--nc-panel)] p-3">
          <p className="text-sm font-semibold">Their login</p>
          <p className="text-xs text-muted">
            They sign in at <span className="font-mono">/supplier/login</span> to see their orders.
          </p>
          <FieldLabel label="Login mobile" hint="Leave blank to use the WhatsApp number">
            <input
              type="tel"
              inputMode="tel"
              value={form.loginMobile}
              onChange={(e) => setForm({ ...form, loginMobile: e.target.value })}
              className={inputCls}
            />
          </FieldLabel>
          <FieldLabel
            label={editing ? 'New PIN (leave blank to keep the old one)' : 'PIN (4–6 digits)'}
          >
            <input
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              value={form.loginPin}
              onChange={(e) => setForm({ ...form, loginPin: e.target.value })}
              className={inputCls}
            />
          </FieldLabel>
        </div>

        <FieldLabel label="Notes">
          <textarea
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            rows={2}
            className={inputCls}
          />
        </FieldLabel>

        <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--nc-panel)] px-3 py-3 text-sm">
          <span>
            <span className="block font-medium">Supplier is active</span>
            <span className="text-xs text-muted">Turn off to pause without removing</span>
          </span>
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={form.active}
            onChange={(e) => setForm({ ...form, active: e.target.checked })}
          />
        </label>

        {editing ? (
          <button
            type="button"
            disabled={remove.isPending}
            onClick={() => {
              if (confirm(`Remove ${editing.name}? Their products become your own stock.`))
                remove.mutate(editing.id);
            }}
            className={cn(
              'w-full rounded-full border border-danger/30 py-2.5 text-sm font-semibold text-danger',
            )}
          >
            {remove.isPending ? 'Removing…' : 'Remove supplier'}
          </button>
        ) : null}
      </AdminEditorSheet>
    </div>
  );
}
